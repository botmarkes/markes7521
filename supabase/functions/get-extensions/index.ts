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
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    // Check if user is admin
    const { data: roles } = await adminClient
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id);
    const isAdmin = roles?.some((r) => r.role === "admin") ?? false;

    // Get optional site_id filter
    const url = new URL(req.url);
    const siteId = url.searchParams.get("site_id");

    // Build query: admin sees all active, clients see only visible_to_clients
    let query = adminClient
      .from("admin_extensions")
      .select("id, name, file_path, is_active, site_ids, visible_to_clients")
      .eq("is_active", true);

    if (!isAdmin) {
      query = query.eq("visible_to_clients", true);
    }

    const { data: extensions, error } = await query;

    if (error) {
      return new Response(JSON.stringify({ error: "Failed to fetch extensions" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Filter by site_id if provided
    let filtered = extensions || [];
    if (siteId) {
      filtered = filtered.filter((ext) => {
        const ids = Array.isArray(ext.site_ids) ? ext.site_ids : [];
        // Empty site_ids = applies to all sites
        return ids.length === 0 || ids.includes(siteId);
      });
    }

    // Generate signed download URLs
    const extensionsWithUrls = await Promise.all(
      filtered.map(async (ext) => {
        const { data } = await adminClient.storage
          .from("extensions")
          .createSignedUrl(ext.file_path, 3600);
        return {
          id: ext.id,
          name: ext.name,
          downloadUrl: data?.signedUrl || null,
        };
      })
    );

    return new Response(JSON.stringify({ extensions: extensionsWithUrls }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("[get-extensions] Error:", error);
    return new Response(JSON.stringify({ error: "Internal server error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
