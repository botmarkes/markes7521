import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Plus, Trash2, Edit, Save, X, Search } from "lucide-react";

const PLAN_DURATIONS: Record<string, { label: string; days: number }> = {
  "30": { label: "30 dias", days: 30 },
  "90": { label: "90 dias", days: 90 },
  "182": { label: "182 dias", days: 182 },
  "365": { label: "365 dias", days: 365 },
};

interface Subscription {
  id: string;
  user_id: string;
  plan: string;
  status: string;
  starts_at: string;
  expires_at: string | null;
  notes: string | null;
  profile?: { full_name: string; email: string };
}

export default function AdminSubscriptionsTab() {
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [profiles, setProfiles] = useState<any[]>([]);
  const [editing, setEditing] = useState<Partial<Subscription> & { duration?: string } | null>(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    const [subsRes, profilesRes] = await Promise.all([
      supabase.from("subscriptions").select("*").order("created_at", { ascending: false }),
      supabase.from("profiles").select("user_id, full_name, email"),
    ]);

    const profs = profilesRes.data || [];
    const subs = (subsRes.data || []).map((s: any) => ({
      ...s,
      profile: profs.find((p: any) => p.user_id === s.user_id),
    }));

    setSubscriptions(subs);
    setProfiles(profs);
    setLoading(false);
  };

  const availableUsers = profiles.filter(
    (p) => !subscriptions.some((s) => s.user_id === p.user_id)
  );

  const applyDuration = (durationKey: string) => {
    const dur = PLAN_DURATIONS[durationKey];
    if (!dur) return;
    const now = new Date();
    const expires = new Date(now.getTime() + dur.days * 24 * 60 * 60 * 1000);
    setEditing((prev) => prev ? ({
      ...prev,
      duration: durationKey,
      starts_at: now.toISOString(),
      expires_at: expires.toISOString(),
    }) : null);
  };

  const save = async () => {
    if (!editing?.user_id) {
      toast.error("Selecione um usuário");
      return;
    }

    const payload = {
      user_id: editing.user_id,
      plan: editing.plan || "basic",
      status: editing.status || "active",
      starts_at: editing.starts_at || new Date().toISOString(),
      expires_at: editing.expires_at || null,
      notes: editing.notes || "",
    };

    if (editing.id) {
      const { error } = await supabase.from("subscriptions").update(payload).eq("id", editing.id);
      if (error) toast.error("Erro ao atualizar");
      else toast.success("Assinatura atualizada!");
    } else {
      const { error } = await supabase.from("subscriptions").insert(payload);
      if (error) toast.error("Erro ao criar assinatura");
      else toast.success("Assinatura criada!");
    }
    setEditing(null);
    loadData();
  };

  const toggleStatus = async (sub: Subscription) => {
    const newStatus = sub.status === "active" ? "suspended" : "active";
    await supabase.from("subscriptions").update({ status: newStatus }).eq("id", sub.id);
    toast.success(newStatus === "active" ? "Assinatura ativada" : "Assinatura suspensa");
    loadData();
  };

  const remove = async (id: string) => {
    if (!confirm("Tem certeza que deseja remover esta assinatura?")) return;
    await supabase.from("subscriptions").delete().eq("id", id);
    toast.success("Assinatura removida");
    loadData();
  };

  const getRemainingDays = (expiresAt: string | null) => {
    if (!expiresAt) return null;
    const diff = new Date(expiresAt).getTime() - Date.now();
    const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
    return days;
  };

  const filtered = subscriptions.filter((s) => {
    const term = search.toLowerCase();
    return (
      s.profile?.full_name?.toLowerCase().includes(term) ||
      s.profile?.email?.toLowerCase().includes(term) ||
      s.plan.toLowerCase().includes(term)
    );
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Button
          onClick={() => setEditing({ plan: "basic", status: "active", duration: "30" })}
          className="btn-open"
        >
          <Plus size={16} className="mr-2" /> Nova Assinatura
        </Button>
        <div className="relative flex-1 max-w-xs">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar cliente..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 bg-muted border-border"
          />
        </div>
      </div>

      {editing && (
        <div className="card-tool p-6 space-y-4">
          <h3 className="font-bold text-sm">
            {editing.id ? "Editar Assinatura" : "Nova Assinatura"}
          </h3>

          {!editing.id && (
            <div>
              <label className="text-sm text-muted-foreground block mb-1">Usuário</label>
              <Select
                value={editing.user_id || ""}
                onValueChange={(v) => setEditing({ ...editing, user_id: v })}
              >
                <SelectTrigger className="bg-muted border-border">
                  <SelectValue placeholder="Selecione um usuário" />
                </SelectTrigger>
                <SelectContent>
                  {availableUsers.map((p) => (
                    <SelectItem key={p.user_id} value={p.user_id}>
                      {p.full_name || p.email} — {p.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm text-muted-foreground block mb-1">Plano</label>
              <Select
                value={editing.plan || "basic"}
                onValueChange={(v) => setEditing({ ...editing, plan: v })}
              >
                <SelectTrigger className="bg-muted border-border">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="basic">Básico</SelectItem>
                  <SelectItem value="pro">Pro</SelectItem>
                  <SelectItem value="enterprise">Enterprise</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm text-muted-foreground block mb-1">Duração</label>
              <Select
                value={(editing as any).duration || ""}
                onValueChange={(v) => applyDuration(v)}
              >
                <SelectTrigger className="bg-muted border-border">
                  <SelectValue placeholder="Selecione a duração" />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(PLAN_DURATIONS).map(([key, { label }]) => (
                    <SelectItem key={key} value={key}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm text-muted-foreground block mb-1">Status</label>
              <Select
                value={editing.status || "active"}
                onValueChange={(v) => setEditing({ ...editing, status: v })}
              >
                <SelectTrigger className="bg-muted border-border">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Ativo</SelectItem>
                  <SelectItem value="suspended">Suspenso</SelectItem>
                  <SelectItem value="cancelled">Cancelado</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm text-muted-foreground block mb-1">Expira em</label>
              <Input
                type="date"
                value={editing.expires_at?.split("T")[0] || ""}
                onChange={(e) =>
                  setEditing({ ...editing, expires_at: e.target.value ? e.target.value + "T23:59:59Z" : null })
                }
                className="bg-muted border-border"
              />
            </div>
          </div>

          <div>
            <label className="text-sm text-muted-foreground block mb-1">Observações</label>
            <Input
              value={editing.notes || ""}
              onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
              className="bg-muted border-border"
              placeholder="Notas internas..."
            />
          </div>

          <div className="flex gap-2">
            <Button onClick={save} className="btn-open">
              <Save size={16} className="mr-2" /> Salvar
            </Button>
            <Button variant="outline" onClick={() => setEditing(null)}>
              <X size={16} className="mr-2" /> Cancelar
            </Button>
          </div>
        </div>
      )}

      <div className="space-y-3">
        {filtered.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-8">
            Nenhuma assinatura encontrada
          </p>
        )}
        {filtered.map((sub) => {
          const remaining = getRemainingDays(sub.expires_at);
          const isExpired = remaining !== null && remaining <= 0;

          return (
            <div key={sub.id} className="card-tool flex items-center gap-4">
              <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-bold shrink-0">
                {(sub.profile?.full_name?.[0] || sub.profile?.email?.[0] || "U").toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-sm">{sub.profile?.full_name || "Sem nome"}</p>
                <p className="text-xs text-muted-foreground truncate">{sub.profile?.email}</p>
              </div>
              <span className="text-xs px-2 py-1 rounded bg-muted text-muted-foreground capitalize shrink-0">
                {sub.plan}
              </span>
              <button
                onClick={() => toggleStatus(sub)}
                className={`text-xs px-2 py-1 rounded cursor-pointer transition-colors shrink-0 ${
                  sub.status === "active"
                    ? "bg-green-500/20 text-green-400 hover:bg-green-500/30"
                    : sub.status === "suspended"
                    ? "bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30"
                    : "bg-destructive/20 text-destructive hover:bg-destructive/30"
                }`}
              >
                {sub.status === "active" ? "Ativo" : sub.status === "suspended" ? "Suspenso" : "Cancelado"}
              </button>
              {sub.expires_at && (
                <span className={`text-xs shrink-0 ${isExpired ? "text-destructive font-semibold" : remaining !== null && remaining <= 7 ? "text-yellow-400" : "text-muted-foreground"}`}>
                  {isExpired
                    ? "Expirado"
                    : `${remaining}d restantes`}
                </span>
              )}
              <button onClick={() => setEditing({ ...sub, duration: "" })} className="text-muted-foreground hover:text-foreground shrink-0">
                <Edit size={16} />
              </button>
              <button onClick={() => remove(sub.id)} className="text-muted-foreground hover:text-destructive shrink-0">
                <Trash2 size={16} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
