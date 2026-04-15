import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.99.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const siteId = url.searchParams.get("site_id");
    const targetPath = url.searchParams.get("path") || "";
    const token = url.searchParams.get("token") || req.headers.get("Authorization")?.replace("Bearer ", "");

    if (!siteId) {
      return new Response(JSON.stringify({ error: "site_id required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!token) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    // Use getClaims for fast local JWT validation
    const anonClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: claimsData, error: claimsError } = await anonClient.auth.getClaims(token);
    if (claimsError || !claimsData?.claims?.sub) {
      // Fallback to getUser
      const userClient = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: `Bearer ${token}` } },
      });
      const { data: { user }, error: authError } = await userClient.auth.getUser();
      if (authError || !user) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Get site data using service role
    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const { data: site, error: siteError } = await adminClient
      .from("sites")
      .select("url, credential_cookies, credential_type, is_active")
      .eq("id", siteId)
      .eq("is_active", true)
      .single();

    if (siteError || !site) {
      return new Response(JSON.stringify({ error: "Site not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Build target URL
    let targetUrl = site.url;
    if (targetPath) {
      const base = new URL(site.url);
      targetUrl = new URL(targetPath, base.origin).toString();
    }

    // Build cookie header
    let cookieHeader = "";
    if (site.credential_cookies) {
      try {
        const raw = site.credential_cookies.trim();
        let cookieList: Array<{ name: string; value: string }> = [];

        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            cookieList = parsed;
          } else if (typeof parsed === "object" && parsed !== null) {
            const obj = parsed as Record<string, unknown>;
            if (Array.isArray(obj.cookies)) cookieList = obj.cookies as Array<{ name: string; value: string }>;
            else if (Array.isArray(obj.data)) cookieList = obj.data as Array<{ name: string; value: string }>;
            else if (Array.isArray(obj.cookie)) cookieList = obj.cookie as Array<{ name: string; value: string }>;
            else if (obj.name && obj.value) cookieList = [obj as unknown as { name: string; value: string }];
          }
        } catch {
          // Not JSON — try "name=value; name2=value2" or Netscape tab format
          if (raw.includes('=')) {
            const lines = raw.split(/[\n;]/).map(l => l.trim()).filter(Boolean);
            for (const line of lines) {
              if (line.startsWith('#') || line.startsWith('//')) continue;
              const tabs = line.split('\t');
              if (tabs.length >= 7) {
                cookieList.push({ name: tabs[5], value: tabs[6] });
              } else {
                const eqIdx = line.indexOf('=');
                if (eqIdx > 0) cookieList.push({ name: line.slice(0, eqIdx).trim(), value: line.slice(eqIdx + 1).trim() });
              }
            }
          }
        }

        cookieHeader = cookieList
          .filter(c => c.name && c.value)
          .map(c => `${c.name}=${c.value}`)
          .join("; ");
      } catch {
        cookieHeader = "";
      }
    }

    // Fetch headers
    const fetchHeaders: Record<string, string> = {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
      "Accept-Language": "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7",
      "Accept-Encoding": "identity",
      "Sec-Fetch-Mode": "navigate",
      "Sec-Fetch-Site": "none",
      "Sec-Fetch-Dest": "document",
      "Upgrade-Insecure-Requests": "1",
    };

    if (cookieHeader) {
      fetchHeaders["Cookie"] = cookieHeader;
      console.log(`[site-proxy] Injecting ${cookieHeader.split(";").length} cookies for site ${siteId}`);
    }

    console.log(`[site-proxy] Fetching: ${targetUrl}`);

    const response = await fetch(targetUrl, {
      method: req.method === "POST" ? "POST" : "GET",
      headers: fetchHeaders,
      redirect: "follow",
    });

    console.log(`[site-proxy] Response: ${response.status} ${response.headers.get("Content-Type")}`);

    const contentType = response.headers.get("Content-Type") || "text/html";
    const responseBody = await response.arrayBuffer();

    // Detect Cloudflare/bot protection blocks
    if (response.status === 403 || response.status === 503) {
      const bodyText = new TextDecoder().decode(responseBody);
      if (bodyText.includes("cloudflare") || bodyText.includes("cf-error") || bodyText.includes("captcha") || bodyText.includes("blocked")) {
        console.log(`[site-proxy] Cloudflare/bot protection detected for ${targetUrl}`);
        return new Response(JSON.stringify({ 
          error: "BLOCKED_BY_PROTECTION",
          message: "Site protegido por anti-bot",
          site_url: site.url
        }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    if (contentType.includes("text/html")) {
      let html = new TextDecoder().decode(responseBody);
      const baseUrl = new URL(targetUrl);

      // Inject base tag so relative URLs resolve correctly
      if (!html.includes("<base")) {
        html = html.replace(
          /<head([^>]*)>/i,
          `<head$1><base href="${baseUrl.origin}${baseUrl.pathname.replace(/[^/]*$/, '')}" target="_self">`
        );
      }

      return new Response(html, {
        status: response.status,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "X-Frame-Options": "ALLOWALL",
          "Access-Control-Allow-Origin": "*",
        },
      });
    }

    // Passthrough other content types
    return new Response(responseBody, {
      status: response.status,
      headers: {
        "Content-Type": contentType,
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (error) {
    console.error("[site-proxy] Error:", error);
    return new Response(
      JSON.stringify({ error: "PROXY_ERROR", message: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
