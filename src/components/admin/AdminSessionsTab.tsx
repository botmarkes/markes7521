import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Monitor, Smartphone, Globe, LogOut } from "lucide-react";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";

interface SessionLog {
  id: string;
  user_id: string;
  ip_address: string;
  user_agent: string | null;
  is_active: boolean;
  created_at: string;
  last_seen_at: string;
}

interface Profile {
  user_id: string;
  full_name: string;
  email: string;
}

function parseDevice(ua: string | null) {
  if (!ua) return { icon: Globe, label: "Desconhecido" };
  const lower = ua.toLowerCase();
  if (/mobile|android|iphone|ipad/.test(lower)) return { icon: Smartphone, label: "Mobile" };
  return { icon: Monitor, label: "Desktop" };
}

function getBrowser(ua: string | null) {
  if (!ua) return "—";
  if (ua.includes("Edg/")) return "Edge";
  if (ua.includes("Chrome/")) return "Chrome";
  if (ua.includes("Firefox/")) return "Firefox";
  if (ua.includes("Safari/") && !ua.includes("Chrome")) return "Safari";
  return "Outro";
}

export default function AdminSessionsTab() {
  const { user: currentUser } = useAuth();
  const [sessions, setSessions] = useState<SessionLog[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    const [sessRes, profRes] = await Promise.all([
      supabase.from("user_sessions").select("*").order("created_at", { ascending: false }).limit(100),
      supabase.from("profiles").select("user_id, full_name, email"),
    ]);
    setSessions(sessRes.data || []);
    setProfiles(profRes.data || []);
    setLoading(false);
  };

  const getUser = (userId: string) => profiles.find((p) => p.user_id === userId);

  const killSession = async (sessionId: string, userId: string) => {
    if (userId === currentUser?.id) {
      toast.error("Você não pode encerrar sua própria sessão");
      return;
    }
    const { error } = await supabase
      .from("user_sessions")
      .update({ is_active: false })
      .eq("id", sessionId);
    if (error) {
      toast.error("Erro ao encerrar sessão");
    } else {
      toast.success("Sessão encerrada com sucesso");
      loadData();
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin w-6 h-6 border-2 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50">
            <TableHead>Usuário</TableHead>
            <TableHead>IP</TableHead>
            <TableHead>Dispositivo</TableHead>
            <TableHead>Navegador</TableHead>
            <TableHead>Login</TableHead>
            <TableHead>Última atividade</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Ações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sessions.map((s) => {
            const user = getUser(s.user_id);
            const device = parseDevice(s.user_agent);
            const DeviceIcon = device.icon;
            return (
              <TableRow key={s.id}>
                <TableCell>
                  <div>
                    <p className="font-medium text-sm">{user?.full_name || "—"}</p>
                    <p className="text-xs text-muted-foreground">{user?.email || s.user_id.slice(0, 8)}</p>
                  </div>
                </TableCell>
                <TableCell className="text-sm font-mono">{s.ip_address}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-1.5">
                    <DeviceIcon size={14} className="text-muted-foreground" />
                    <span className="text-sm">{device.label}</span>
                  </div>
                </TableCell>
                <TableCell className="text-sm">{getBrowser(s.user_agent)}</TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {format(new Date(s.created_at), "dd/MM/yy HH:mm", { locale: ptBR })}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {format(new Date(s.last_seen_at), "dd/MM/yy HH:mm", { locale: ptBR })}
                </TableCell>
                <TableCell>
                  <span className={`text-xs px-2 py-0.5 rounded ${s.is_active ? "bg-green-500/20 text-green-400" : "bg-muted text-muted-foreground"}`}>
                    {s.is_active ? "Ativo" : "Encerrado"}
                  </span>
                </TableCell>
                <TableCell>
                  {s.is_active && s.user_id !== currentUser?.id && (
                    <button
                      onClick={() => killSession(s.id, s.user_id)}
                      title="Encerrar sessão"
                      className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 p-1.5 rounded transition-colors"
                    >
                      <LogOut size={16} />
                    </button>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
          {sessions.length === 0 && (
            <TableRow>
              <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                Nenhuma sessão registrada
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}
