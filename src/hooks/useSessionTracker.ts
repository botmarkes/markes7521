import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

const SESSION_STORAGE_KEY = "creativebox_session_id";

export function useSessionTracker() {
  const { user } = useAuth();
  const tracked = useRef(false);
  const sessionId = useRef<string | null>(null);
  const isBeingDisconnected = useRef(false);

  useEffect(() => {
    if (!user || tracked.current) return;
    tracked.current = true;

    const trackSession = async () => {
      try {
        // Check if we have an existing active session from a previous mount (e.g. after soft reload)
        const existingId = sessionStorage.getItem(SESSION_STORAGE_KEY);
        if (existingId) {
          const { data: existing } = await supabase
            .from("user_sessions")
            .select("id, is_active")
            .eq("id", existingId)
            .eq("user_id", user.id)
            .single();

          if (existing && existing.is_active) {
            // Reuse existing session — don't create a new one (avoids trigger firing)
            sessionId.current = existing.id;
            // Update last_seen
            await supabase
              .from("user_sessions")
              .update({ last_seen_at: new Date().toISOString() })
              .eq("id", existing.id);
            return;
          }
          // Session was deactivated or deleted — remove stale reference
          sessionStorage.removeItem(SESSION_STORAGE_KEY);
        }

        const res = await fetch("https://api.ipify.org?format=json");
        const { ip } = await res.json();
        const userAgent = navigator.userAgent;

        // Create new active session
        const { data } = await supabase.from("user_sessions").insert({
          user_id: user.id,
          ip_address: ip,
          user_agent: userAgent,
          is_active: true,
        }).select("id").single();

        if (data) {
          sessionId.current = data.id;
          sessionStorage.setItem(SESSION_STORAGE_KEY, data.id);
        }
      } catch (err) {
        console.error("Session tracking error:", err);
      }
    };

    trackSession();

    // Listen for realtime changes to user_sessions - instant disconnect when another device logs in
    const channel = supabase
      .channel(`session-monitor-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'user_sessions',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const updated = payload.new as any;
          // If our session was deactivated by another login
          if (updated.id === sessionId.current && updated.is_active === false && !isBeingDisconnected.current) {
            isBeingDisconnected.current = true;
            sessionStorage.removeItem(SESSION_STORAGE_KEY);
            toast.error("Sua sessão foi encerrada pois outro dispositivo conectou à sua conta.");
            setTimeout(async () => {
              try { await window.electronAPI?.closeAllSites?.(); } catch {}
              await supabase.auth.signOut();
              window.location.reload();
            }, 2000);
          }
        }
      )
      .subscribe();

    // Heartbeat fallback (in case realtime misses)
    const interval = setInterval(async () => {
      if (!user || !sessionId.current || isBeingDisconnected.current) return;
      try {
        const { data: session } = await supabase
          .from("user_sessions")
          .select("id, is_active")
          .eq("id", sessionId.current)
          .single();

        if (session && !session.is_active) {
          isBeingDisconnected.current = true;
          sessionStorage.removeItem(SESSION_STORAGE_KEY);
          toast.error("Sua sessão foi encerrada pois outro dispositivo conectou à sua conta.");
          try { await window.electronAPI?.closeAllSites?.(); } catch {}
          await supabase.auth.signOut();
          window.location.reload();
          return;
        }

        // Update last_seen
        await supabase
          .from("user_sessions")
          .update({ last_seen_at: new Date().toISOString() })
          .eq("id", sessionId.current);
      } catch {}
    }, 30000);

    // Cleanup on unmount only — NOT on beforeunload (to survive soft reloads/downloads)
    return () => {
      clearInterval(interval);
      supabase.removeChannel(channel);
      tracked.current = false;
      // Don't mark inactive on unmount — session persists via sessionStorage
      // Only explicit signOut or trigger deactivation should end a session
    };
  }, [user]);
}
