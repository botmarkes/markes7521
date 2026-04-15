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
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    // Use getClaims for fast local JWT validation (no network call, resilient to session revocation)
    const anonClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsError } = await anonClient.auth.getClaims(token);
    if (claimsError || !claimsData?.claims?.sub) {
      // Fallback to getUser if getClaims fails (e.g. older SDK)
      const adminClientForAuth = createClient(supabaseUrl, serviceRoleKey);
      const { data: { user: fallbackUser }, error: fallbackError } = await adminClientForAuth.auth.getUser(token);
      if (fallbackError || !fallbackUser) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      var authUserId = fallbackUser.id;
    } else {
      var authUserId = claimsData.claims.sub as string;
    }

    const user = { id: authUserId };

    const url = new URL(req.url);
    const siteId = url.searchParams.get("site_id");
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const [{ data: roles }, { data: subscriptions }] = await Promise.all([
      adminClient.from("user_roles").select("role").eq("user_id", user.id),
      adminClient
        .from("subscriptions")
        .select("status, expires_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1),
    ]);

    const isAdmin = roles?.some((role) => role.role === "admin") ?? false;
    const latestSubscription = subscriptions?.[0];
    const isExpired = latestSubscription?.expires_at ? new Date(latestSubscription.expires_at).getTime() < Date.now() : false;
    const hasActiveSubscription = latestSubscription?.status === "active" && !isExpired;
    const canReceiveManagedSiteSession = isAdmin || hasActiveSubscription;

    if (siteId) {
      if (!isAdmin && !hasActiveSubscription) {
        return new Response(JSON.stringify({ error: "Forbidden" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const siteSelect = canReceiveManagedSiteSession
        ? "id, name, description, url, icon_url, category_id, credential_type, credential_cookies, credential_email, credential_password, is_active, proxy_enabled, proxy_type, proxy_host, proxy_port, proxy_account, proxy_password"
        : "id, name, description, url, icon_url, category_id, credential_type, is_active";

      const { data: site, error } = await adminClient
        .from("sites")
        .select(siteSelect)
        .eq("id", siteId)
        .eq("is_active", true)
        .single();

      if (error || !site) {
        return new Response(JSON.stringify({ error: "Site not found" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      let cookies: Array<{ name: string; value: string; domain: string; path: string; httpOnly?: boolean; secure?: boolean; expirationDate?: number; sameSite?: string }> = [];
      let localStorage: Record<string, string> = {};
      let sessionStorage: Record<string, string> = {};

      if (canReceiveManagedSiteSession && site.credential_cookies) {
        try {
          const raw = site.credential_cookies.trim();
          let parsed: unknown = null;

          // Try JSON parse first
          try {
            parsed = JSON.parse(raw);
          } catch {
            // Not JSON — try Netscape/text cookie format: "name=value; name2=value2"
            // or one-cookie-per-line format
            if (raw.includes('=')) {
              const lines = raw.split(/[\n;]/).map(l => l.trim()).filter(Boolean);
              const manualCookies: Array<Record<string, unknown>> = [];
              for (const line of lines) {
                // Skip comment lines (Netscape format headers)
                if (line.startsWith('#') || line.startsWith('//')) continue;
                // Tab-separated Netscape format: domain\tflag\tpath\tsecure\texpiry\tname\tvalue
                const tabs = line.split('\t');
                if (tabs.length >= 7) {
                  manualCookies.push({
                    domain: tabs[0], path: tabs[2],
                    secure: tabs[3] === 'TRUE',
                    expirationDate: Number(tabs[4]) || undefined,
                    name: tabs[5], value: tabs[6],
                  });
                } else {
                  const eqIdx = line.indexOf('=');
                  if (eqIdx > 0) {
                    manualCookies.push({ name: line.slice(0, eqIdx).trim(), value: line.slice(eqIdx + 1).trim() });
                  }
                }
              }
              if (manualCookies.length > 0) parsed = manualCookies;
            }
          }

          if (parsed == null) throw new Error('unparseable');

          // Detect cookie array from various JSON formats
          let rawCookies: Array<Record<string, unknown>> = [];

          if (Array.isArray(parsed)) {
            rawCookies = parsed;
          } else if (typeof parsed === "object" && parsed !== null) {
            const obj = parsed as Record<string, unknown>;
            // { cookies: [...] } or { data: [...] }
            if (Array.isArray(obj.cookies)) rawCookies = obj.cookies as Array<Record<string, unknown>>;
            else if (Array.isArray(obj.data)) rawCookies = obj.data as Array<Record<string, unknown>>;
            // J2Team format: { url: "...", cookies: [...] }
            else if (Array.isArray(obj.cookie)) rawCookies = obj.cookie as Array<Record<string, unknown>>;
            // Single cookie object with name+value
            else if (obj.name && obj.value) rawCookies = [obj];

            if (obj.localStorage && typeof obj.localStorage === "object") {
              localStorage = obj.localStorage as Record<string, string>;
            }
            if (obj.sessionStorage && typeof obj.sessionStorage === "object") {
              sessionStorage = obj.sessionStorage as Record<string, string>;
            }
          }

          const ONE_YEAR_SECS = 365 * 24 * 60 * 60;
          const nowSecs = Math.floor(Date.now() / 1000);

          cookies = rawCookies.map((c: Record<string, unknown>) => {
            const isSession = c.session === true;
            let expDate: number | undefined = undefined;

            if (!isSession) {
              if (c.expirationDate) expDate = Number(c.expirationDate);
              else if (c.expires != null) expDate = typeof c.expires === "number" ? Number(c.expires) : Math.floor(new Date(String(c.expires)).getTime() / 1000);
              else if (c.expiry) expDate = Number(c.expiry);
              else if (c.Expires) expDate = typeof c.Expires === "number" ? Number(c.Expires) : Math.floor(new Date(String(c.Expires)).getTime() / 1000);

              // Renew expired cookies automatically
              if (!expDate || isNaN(expDate) || expDate < nowSecs) {
                expDate = nowSecs + ONE_YEAR_SECS;
              }
            }

            const hostOnly = c.hostOnly === true;

            return {
              name: String(c.name || c.Name || ""),
              value: String(c.value || c.Value || ""),
              domain: String(c.domain || c.Domain || ""),
              path: String(c.path || c.Path || "/"),
              httpOnly: c.httpOnly !== undefined ? Boolean(c.httpOnly) : (c.HttpOnly !== undefined ? Boolean(c.HttpOnly) : false),
              secure: c.secure !== undefined ? Boolean(c.secure) : (c.Secure !== undefined ? Boolean(c.Secure) : false),
              sameSite: c.sameSite ? String(c.sameSite) : (c.SameSite ? String(c.SameSite) : "unspecified"),
              ...(expDate ? { expirationDate: expDate } : {}),
              ...(hostOnly ? { hostOnly: true } : {}),
              ...(isSession ? { session: true } : {}),
            };
          }).filter((c: { name: string; value: string }) => c.name && c.value);
        } catch {
          // Silently ignore unparseable cookies
        }
      }

      let proxy = null;
      if (canReceiveManagedSiteSession && site.proxy_enabled && site.proxy_host && site.proxy_port) {
        proxy = {
          type: site.proxy_type || "socks5",
          host: site.proxy_host,
          port: parseInt(site.proxy_port, 10),
          username: site.proxy_account || undefined,
          password: site.proxy_password || undefined,
        };
      }

      let credentials = null;
      if (canReceiveManagedSiteSession && (site.credential_type === "email_password" || site.credential_type === "both") && site.credential_email && site.credential_password) {
        credentials = {
          email: site.credential_email,
          password: site.credential_password,
        };
      }

      return new Response(JSON.stringify({
        site: {
          id: site.id,
          name: site.name,
          description: site.description,
          url: site.url,
          icon_url: site.icon_url,
          category_id: site.category_id,
          credential_type: site.credential_type,
        },
        cookies,
        localStorage: Object.keys(localStorage).length > 0 ? localStorage : null,
        sessionStorage: Object.keys(sessionStorage).length > 0 ? sessionStorage : null,
        credentials,
        proxy,
        browserConfig: {
          userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36',
          secChUa: '"Google Chrome";v="136", "Chromium";v="136", "Not_A Brand";v="24"',
        },
      }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: sites, error } = await adminClient
      .from("sites")
      .select("id, name, description, url, icon_url, category_id, credential_type, is_active, proxy_enabled, extra_urls, sort_order")
      .eq("is_active", true)
      .order("sort_order");

    if (error) {
      return new Response(JSON.stringify({ error: "Failed to fetch sites" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: categories } = await adminClient
      .from("categories")
      .select("id, name, emoji, color")
      .order("sort_order");

    return new Response(JSON.stringify({
      sites: sites || [],
      categories: categories || [],
      browserConfig: {
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36',
        secChUa: '"Google Chrome";v="136", "Chromium";v="136", "Not_A Brand";v="24"',
      },
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (error) {
    console.error("[get-sites] Error:", error);
    return new Response(JSON.stringify({ error: "Internal server error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
