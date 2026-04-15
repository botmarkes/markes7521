import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Plus, Trash2, Edit, Save, X, Globe, Key, Cookie, Eye, EyeOff, GripVertical, Search, Filter } from "lucide-react";
import AdminUsersTab from "@/components/admin/AdminUsersTab";
import AdminSiteForm from "@/components/admin/AdminSiteForm";
import AdminSubscriptionsTab from "@/components/admin/AdminSubscriptionsTab";
import AdminMessagesTab from "@/components/admin/AdminMessagesTab";
import AdminSessionsTab from "@/components/admin/AdminSessionsTab";
import AdminAnnouncementsTab from "@/components/admin/AdminAnnouncementsTab";
import AdminExtensionsTab from "@/components/admin/AdminExtensionsTab";

interface Site {
  id: string;
  name: string;
  description: string | null;
  url: string;
  icon_url: string | null;
  category_id: string | null;
  credential_type: string;
  credential_email: string | null;
  credential_password: string | null;
  credential_cookies: string | null;
  is_active: boolean;
  sort_order: number | null;
  proxy_enabled: boolean;
  proxy_type: string | null;
  proxy_host: string | null;
  proxy_port: string | null;
  proxy_account: string | null;
  proxy_password: string | null;
  extra_urls: any;
}

interface Category {
  id: string;
  name: string;
  emoji: string | null;
}

export default function AdminPage() {
  const [sites, setSites] = useState<Site[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [editingSite, setEditingSite] = useState<Partial<Site> | null>(null);
  const [editingCategory, setEditingCategory] = useState<Partial<Category> | null>(null);
  const [activeTab, setActiveTab] = useState<"sites" | "categories" | "users" | "subscriptions" | "messages" | "sessions" | "announcements" | "extensions">("sites");
  const [loading, setLoading] = useState(true);
  const [siteSearch, setSiteSearch] = useState("");
  const [siteFilterCategory, setSiteFilterCategory] = useState<string>("all");
  const [siteFilterStatus, setSiteFilterStatus] = useState<string>("all");

  const filteredSites = sites.filter((site) => {
    const matchesSearch = !siteSearch || 
      site.name.toLowerCase().includes(siteSearch.toLowerCase()) ||
      site.url.toLowerCase().includes(siteSearch.toLowerCase()) ||
      (site.description || "").toLowerCase().includes(siteSearch.toLowerCase());
    const matchesCategory = siteFilterCategory === "all" || site.category_id === siteFilterCategory;
    const matchesStatus = siteFilterStatus === "all" || 
      (siteFilterStatus === "active" && site.is_active) || 
      (siteFilterStatus === "inactive" && !site.is_active);
    return matchesSearch && matchesCategory && matchesStatus;
  });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    const [sitesRes, catsRes] = await Promise.all([
      supabase.from("sites").select("*").order("sort_order"),
      supabase.from("categories").select("*").order("sort_order"),
    ]);
    setSites(sitesRes.data || []);
    setCategories(catsRes.data || []);
    setLoading(false);
  };

  const saveSite = async (siteData: Partial<Site>) => {
    if (!siteData.name || !siteData.url) {
      toast.error("Nome e URL são obrigatórios");
      return;
    }

    const payload: Record<string, unknown> = {
      name: siteData.name,
      description: siteData.description || "",
      url: siteData.url,
      icon_url: siteData.icon_url || "",
      category_id: siteData.category_id || null,
      credential_type: siteData.credential_type || "cookies",
      credential_email: siteData.credential_email || "",
      credential_password: siteData.credential_password || "",
      credential_cookies: siteData.credential_cookies || "",
      is_active: siteData.is_active ?? true,
      proxy_enabled: siteData.proxy_enabled ?? false,
      proxy_type: siteData.proxy_type || "",
      proxy_host: siteData.proxy_host || "",
      proxy_port: siteData.proxy_port || "",
      proxy_account: siteData.proxy_account || "",
      proxy_password: siteData.proxy_password || "",
      extra_urls: Array.isArray(siteData.extra_urls) ? siteData.extra_urls : [],
    };

    if (siteData.id) {
      const { error } = await supabase.from("sites").update(payload).eq("id", siteData.id);
      if (error) toast.error("Erro ao atualizar");
      else toast.success("Site atualizado!");
    } else {
      const { error } = await supabase.from("sites").insert(payload as any);
      if (error) toast.error("Erro ao criar site");
      else toast.success("Site criado!");
    }
    setEditingSite(null);
    loadData();
  };

  const deleteSite = async (id: string) => {
    if (!confirm("Tem certeza que deseja excluir este site?")) return;
    await supabase.from("sites").delete().eq("id", id);
    toast.success("Site excluído");
    loadData();
  };

  const toggleSiteActive = async (site: Site) => {
    await supabase.from("sites").update({ is_active: !site.is_active }).eq("id", site.id);
    toast.success(site.is_active ? "Site desativado" : "Site ativado");
    loadData();
  };

  const saveCategory = async () => {
    if (!editingCategory?.name) {
      toast.error("Nome é obrigatório");
      return;
    }

    if (editingCategory.id) {
      await supabase
        .from("categories")
        .update({ name: editingCategory.name, emoji: editingCategory.emoji || "" })
        .eq("id", editingCategory.id);
      toast.success("Categoria atualizada!");
    } else {
      await supabase.from("categories").insert({
        name: editingCategory.name,
        emoji: editingCategory.emoji || "",
      });
      toast.success("Categoria criada!");
    }
    setEditingCategory(null);
    loadData();
  };

  const deleteCategory = async (id: string) => {
    if (!confirm("Tem certeza?")) return;
    await supabase.from("categories").delete().eq("id", id);
    toast.success("Categoria excluída");
    loadData();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <span className="text-2xl">🛡️</span>
        <h1 className="text-2xl font-bold">Painel Admin</h1>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-6">
        {(["sites", "categories", "users", "subscriptions", "messages", "sessions", "announcements", "extensions"] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`badge-category ${activeTab === tab ? "badge-active" : "badge-inactive"}`}
          >
            {tab === "sites" ? "🌐 Sites" : tab === "categories" ? "📁 Categorias" : tab === "users" ? "👥 Usuários" : tab === "subscriptions" ? "💳 Assinaturas" : tab === "messages" ? "📩 Mensagens" : tab === "sessions" ? "📊 Sessões" : tab === "announcements" ? "📢 Avisos" : "🧩 Extensões"}
          </button>
        ))}
      </div>

      {/* Sites Tab */}
      {activeTab === "sites" && (
        <div>
          <div className="flex flex-col sm:flex-row gap-3 mb-4">
            <Button
              onClick={() =>
                setEditingSite({ name: "", url: "", credential_type: "cookies", is_active: true })
              }
              className="btn-open shrink-0"
            >
              <Plus size={16} className="mr-2" /> Novo Site
            </Button>
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Buscar por nome, URL ou descrição..."
                value={siteSearch}
                onChange={(e) => setSiteSearch(e.target.value)}
                className="pl-9 bg-muted border-border"
              />
            </div>
            <select
              value={siteFilterCategory}
              onChange={(e) => setSiteFilterCategory(e.target.value)}
              className="bg-muted border border-border rounded-md px-3 py-2 text-sm"
            >
              <option value="all">Todas categorias</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>{cat.emoji} {cat.name}</option>
              ))}
            </select>
            <select
              value={siteFilterStatus}
              onChange={(e) => setSiteFilterStatus(e.target.value)}
              className="bg-muted border border-border rounded-md px-3 py-2 text-sm"
            >
              <option value="all">Todos status</option>
              <option value="active">Ativos</option>
              <option value="inactive">Inativos</option>
            </select>
          </div>

          <p className="text-xs text-muted-foreground mb-3">
            {filteredSites.length} de {sites.length} sites
          </p>

          {editingSite && (
            <AdminSiteForm
              site={editingSite}
              categories={categories}
              onSave={saveSite}
              onCancel={() => setEditingSite(null)}
            />
          )}

          {/* Sites List */}
          <div className="space-y-3">
            {filteredSites.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground text-sm">
                Nenhum site encontrado para "{siteSearch}"
              </div>
            ) : (
              filteredSites.map((site) => (
                <div key={site.id} className="card-tool flex items-center gap-4">
                  <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center shrink-0">
                    {site.icon_url ? (
                      <img src={site.icon_url} alt="" className="w-full h-full object-cover rounded-lg" />
                    ) : (
                      <Globe size={20} className="text-muted-foreground" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm">{site.name}</p>
                    <p className="text-xs text-muted-foreground truncate">{site.url}</p>
                  </div>
                  {site.category_id && (
                    <span className="text-xs bg-muted px-2 py-0.5 rounded hidden sm:inline">
                      {categories.find(c => c.id === site.category_id)?.emoji} {categories.find(c => c.id === site.category_id)?.name}
                    </span>
                  )}
                  <button
                    onClick={() => toggleSiteActive(site)}
                    className={`text-xs px-2 py-1 rounded cursor-pointer transition-colors ${site.is_active ? "bg-green-500/20 text-green-400 hover:bg-green-500/30" : "bg-destructive/20 text-destructive hover:bg-destructive/30"}`}
                  >
                    {site.is_active ? "Ativo" : "Inativo"}
                  </button>
                  <span className="text-xs text-muted-foreground">
                    {site.credential_type === "cookies" ? <Cookie size={14} /> : <Key size={14} />}
                  </span>
                  <button onClick={() => setEditingSite(site)} className="text-muted-foreground hover:text-foreground">
                    <Edit size={16} />
                  </button>
                  <button onClick={() => deleteSite(site.id)} className="text-muted-foreground hover:text-destructive">
                    <Trash2 size={16} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Categories Tab */}
      {activeTab === "categories" && (
        <div>
          <Button
            onClick={() => setEditingCategory({ name: "", emoji: "" })}
            className="btn-open mb-4"
          >
            <Plus size={16} className="mr-2" /> Nova Categoria
          </Button>

          {editingCategory && (
            <div className="card-tool p-6 mb-6">
              <div className="flex gap-4">
                <div className="flex-1">
                  <label className="text-sm text-muted-foreground block mb-1">Nome</label>
                  <Input
                    value={editingCategory.name || ""}
                    onChange={(e) => setEditingCategory({ ...editingCategory, name: e.target.value })}
                    className="bg-muted border-border"
                  />
                </div>
                <div className="w-24">
                  <label className="text-sm text-muted-foreground block mb-1">Emoji</label>
                  <Input
                    value={editingCategory.emoji || ""}
                    onChange={(e) => setEditingCategory({ ...editingCategory, emoji: e.target.value })}
                    className="bg-muted border-border"
                  />
                </div>
              </div>
              <div className="flex gap-2 mt-4">
                <Button onClick={saveCategory} className="btn-open">
                  <Save size={16} className="mr-2" /> Salvar
                </Button>
                <Button variant="outline" onClick={() => setEditingCategory(null)}>
                  Cancelar
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-3">
            {categories.map((cat) => (
              <div key={cat.id} className="card-tool flex items-center gap-4">
                <span className="text-xl">{cat.emoji}</span>
                <p className="font-bold flex-1">{cat.name}</p>
                <button onClick={() => setEditingCategory(cat)} className="text-muted-foreground hover:text-foreground">
                  <Edit size={16} />
                </button>
                <button onClick={() => deleteCategory(cat.id)} className="text-muted-foreground hover:text-destructive">
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Users Tab */}
      {activeTab === "users" && <AdminUsersTab />}

      {/* Subscriptions Tab */}
      {activeTab === "subscriptions" && <AdminSubscriptionsTab />}

      {/* Messages Tab */}
      {activeTab === "messages" && <AdminMessagesTab />}

      {/* Sessions Tab */}
      {activeTab === "sessions" && <AdminSessionsTab />}

      {/* Announcements Tab */}
      {activeTab === "announcements" && <AdminAnnouncementsTab />}

      {/* Extensions Tab */}
      {activeTab === "extensions" && <AdminExtensionsTab />}
    </div>
  );
}
