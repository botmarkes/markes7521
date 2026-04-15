import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { User, Session } from "@supabase/supabase-js";

const AUTH_BOOTSTRAP_TIMEOUT_MS = 7000;

interface SubscriptionInfo {
  status: string;
  plan: string;
  expires_at: string | null;
  is_active: boolean;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  isAdmin: boolean;
  profile: { full_name: string; email: string; whatsapp: string } | null;
  subscription: SubscriptionInfo | null;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  loading: true,
  isAdmin: false,
  profile: null,
  subscription: null,
  signOut: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [profile, setProfile] = useState<AuthContextType["profile"]>(null);
  const [subscription, setSubscription] = useState<SubscriptionInfo | null>(null);

  const fetchUserData = useCallback(async (userId: string) => {
    try {
      const [{ data: roles }, { data: prof }, { data: subs }] = await Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", userId),
        supabase.from("profiles").select("full_name, email, whatsapp").eq("user_id", userId).single(),
        supabase.from("subscriptions").select("status, plan, expires_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(1),
      ]);
      
      setIsAdmin(roles?.some((r) => r.role === "admin") ?? false);
      setProfile(prof);

      if (subs && subs.length > 0) {
        const sub = subs[0];
        const expired = sub.expires_at ? new Date(sub.expires_at) < new Date() : false;
        setSubscription({
          status: expired ? "expired" : sub.status,
          plan: sub.plan,
          expires_at: sub.expires_at,
          is_active: sub.status === "active" && !expired,
        });
      } else {
        setSubscription({ status: "none", plan: "", expires_at: null, is_active: false });
      }
    } catch (err) {
      console.error("Error fetching user data:", err);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const bootstrapTimeout = window.setTimeout(() => {
      if (!mounted) return;
      console.error("Auth bootstrap timed out.");
      setSession(null);
      setUser(null);
      setIsAdmin(false);
      setProfile(null);
      setSubscription(null);
      setLoading(false);
    }, AUTH_BOOTSTRAP_TIMEOUT_MS);

    const syncSession = async (nextSession: Session | null) => {
      if (!mounted) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);

      if (!nextSession?.user) {
        setIsAdmin(false);
        setProfile(null);
        setSubscription(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      await fetchUserData(nextSession.user.id);
      if (mounted) {
        window.clearTimeout(bootstrapTimeout);
        setLoading(false);
      }
    };

    const { data: { subscription: authSub } } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        void syncSession(nextSession);
      }
    );

    supabase.auth.getSession()
      .then(({ data }) => {
        void syncSession(data.session);
      })
      .catch((error) => {
        console.error("Error restoring auth session:", error);
        if (!mounted) return;
        setSession(null);
        setUser(null);
        setIsAdmin(false);
        setProfile(null);
        setSubscription(null);
        setLoading(false);
      });

    return () => {
      mounted = false;
      window.clearTimeout(bootstrapTimeout);
      authSub.unsubscribe();
    };
  }, [fetchUserData]);

  const signOut = async () => {
    if (user) {
      try {
        await window.electronAPI?.closeAllSites?.();
        await window.electronAPI?.clearUserCache?.(user.id);
      } catch (error) {
        console.warn("Error clearing local Electron session data:", error);
      }

      await supabase
        .from("user_sessions")
        .update({ is_active: false })
        .eq("user_id", user.id);
    }
    sessionStorage.removeItem("creativebox_session_id");
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider value={{ user, session, loading, isAdmin, profile, subscription, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}
