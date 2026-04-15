import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const DEFAULT_REMOTE_RENDERER_URL = "https://quick-log-mate.lovable.app";

function sanitizeRemoteUrl(value: string | undefined) {
  if (!value) return null;

  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const remoteRendererUrl = sanitizeRemoteUrl(
    Deno.env.get("CREATIVEBOX_REMOTE_RENDERER_URL") ||
    Deno.env.get("REMOTE_RENDERER_URL") ||
    DEFAULT_REMOTE_RENDERER_URL ||
    undefined,
  );

  return new Response(
    JSON.stringify({
      useRemoteRenderer: Boolean(remoteRendererUrl),
      remoteRendererUrl,
        version: "2",
    }),
    {
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    },
  );
});