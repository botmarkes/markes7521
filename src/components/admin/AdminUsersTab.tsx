import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ShieldCheck, ShieldOff, Trash2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

export default function AdminUsersTab() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    const [profilesRes, sessionsRes, rolesRes] = await Promise.all([
      supabase.from("profiles").select("*"),
      supabase.from("user_sessions").select("*").eq("is_active", true),
      supabase.from("user_roles").select("*"),
    ]);
    setUsers(profilesRes.data || []);
    setSessions(sessionsRes.data || []);
    setRoles(rolesRes.data || []);
  };

  const getSession = (userId: string) => sessions.find((s) => s.user_id === userId);
  const isAdmin = (userId: string) => roles.some((r) => r.user_id === userId && r.role === "admin");

  const toggleAdmin = async (userId: string) => {
    if (userId === currentUser?.id) {
      toast.error("Você não pode alterar seu próprio papel");
      return;
    }

    if (isAdmin(userId)) {
      await supabase.from("user_roles").delete().eq("user_id", userId).eq("role", "admin");
      toast.success("Admin removido");
    } else {
      await supabase.from("user_roles").insert({ user_id: userId, role: "admin" });
      toast.success("Admin adicionado");
    }
    loadData();
  };

  const removeUser = async (userId: string) => {
    if (userId === currentUser?.id) {
      toast.error("Você não pode remover a si mesmo");
      return;
    }
    if (!confirm("Tem certeza que deseja remover este usuário? Isso removerá todos os dados dele.")) return;

    await Promise.all([
      supabase.from("subscriptions").delete().eq("user_id", userId),
      supabase.from("user_roles").delete().eq("user_id", userId),
      supabase.from("user_sessions").delete().eq("user_id", userId),
      supabase.from("profiles").delete().eq("user_id", userId),
    ]);
    toast.success("Usuário removido");
    loadData();
  };

  return (
    <div className="space-y-3">
      {users.map((user) => {
        const session = getSession(user.user_id);
        const admin = isAdmin(user.user_id);
        const isSelf = user.user_id === currentUser?.id;

        return (
          <div key={user.id} className="card-tool flex items-center gap-4">
            <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-bold shrink-0">
              {(user.full_name?.[0] || user.email?.[0] || "U").toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <p className="font-bold text-sm">{user.full_name || "Sem nome"}</p>
                {admin && (
                  <span className="text-xs px-1.5 py-0.5 rounded bg-primary/20 text-primary">
                    Admin
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground truncate">{user.email}</p>
            </div>
            {session ? (
              <div className="text-right shrink-0">
                <div className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-green-500" />
                  <span className="text-xs text-green-400">Online</span>
                </div>
                <p className="text-xs text-muted-foreground">IP: {session.ip_address}</p>
              </div>
            ) : (
              <span className="text-xs text-muted-foreground shrink-0">Offline</span>
            )}
            {!isSelf && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => toggleAdmin(user.user_id)}
                  title={admin ? "Remover admin" : "Tornar admin"}
                  className={`p-2 rounded transition-colors ${
                    admin
                      ? "text-primary hover:text-destructive hover:bg-destructive/10"
                      : "text-muted-foreground hover:text-primary hover:bg-primary/10"
                  }`}
                >
                  {admin ? <ShieldOff size={18} /> : <ShieldCheck size={18} />}
                </button>
                <button
                  onClick={() => removeUser(user.user_id)}
                  title="Remover usuário"
                  className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 p-2 rounded transition-colors"
                >
                  <Trash2 size={18} />
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
