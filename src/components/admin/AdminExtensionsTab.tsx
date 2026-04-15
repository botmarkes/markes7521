import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  Eye,
  EyeOff,
  Globe,
  Plus,
  Puzzle,
  Search,
  ToggleLeft,
  ToggleRight,
  Trash2,
  Upload,
} from "lucide-react";

interface Extension {
  id: string;
  name: string;
  description: string | null;
  file_path: string;
  file_size: number;
  is_active: boolean;
  created_at: string;
  site_ids: string[];
  visible_to_clients: boolean;
}

interface Site {
  id: string;
  name: string;
  icon_url: string | null;
}

interface SiteSelectorProps {
  sites: Site[];
  selected: string[];
  onChange: (ids: string[]) => void;
  search: string;
  onSearchChange: (value: string) => void;
}

function SiteSelector({ sites, selected, onChange, search, onSearchChange }: SiteSelectorProps) {
  const query = search.trim().toLowerCase();
  const filteredSites = query
    ? sites.filter((site) => site.name.toLowerCase().includes(query))
    : sites;

  const selectedSites = sites.filter((site) => selected.includes(site.id));

  return (
    <div className="space-y-3 rounded-xl border border-border bg-muted/30 p-3">
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm font-medium">Escolha os sites da extensão</p>
          <p className="text-xs text-muted-foreground">
            Se não marcar nenhum, a extensão ficará liberada para todos os sites.
          </p>
        </div>
        <span className="text-xs text-muted-foreground">
          {selected.length === 0 ? "Todos os sites" : `${selected.length} site(s) selecionado(s)`}
        </span>
      </div>

      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Buscar site pelo nome"
          className="border-border bg-background pl-9"
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => onChange([])}>
          Todos os sites
        </Button>
        {selected.length > 0 && (
          <Button type="button" variant="outline" size="sm" onClick={() => onChange([])}>
            Limpar seleção
          </Button>
        )}
      </div>

      {sites.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border px-3 py-4 text-xs text-muted-foreground">
          Nenhum site cadastrado no painel ainda.
        </div>
      ) : filteredSites.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border px-3 py-4 text-xs text-muted-foreground">
          Nenhum site encontrado para essa busca.
        </div>
      ) : (
        <ScrollArea className="max-h-56 pr-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {filteredSites.map((site) => {
              const isSelected = selected.includes(site.id);

              return (
                <button
                  key={site.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    const next = isSelected
                      ? selected.filter((id) => id !== site.id)
                      : [...selected, site.id];
                    onChange(next);
                  }}
                  className={cn(
                    "flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors",
                    isSelected
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground",
                  )}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-muted">
                    {site.icon_url ? (
                      <img src={site.icon_url} alt="" className="h-4 w-4 rounded-sm object-cover" />
                    ) : (
                      <Globe size={14} />
                    )}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{site.name}</span>
                </button>
              );
            })}
          </div>
        </ScrollArea>
      )}

      {selectedSites.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {selectedSites.map((site) => (
            <span
              key={site.id}
              className="rounded-full border border-border bg-background px-2.5 py-1 text-[11px] text-foreground"
            >
              {site.name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export default function AdminExtensionsTab() {
  const [extensions, setExtensions] = useState<Extension[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedSiteIds, setSelectedSiteIds] = useState<string[]>([]);
  const [visibleToClients, setVisibleToClients] = useState(false);
  const [siteSearch, setSiteSearch] = useState("");
  const [editingExt, setEditingExt] = useState<string | null>(null);
  const [editSiteIds, setEditSiteIds] = useState<string[]>([]);
  const [editVisible, setEditVisible] = useState(false);
  const [editSiteSearch, setEditSiteSearch] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (extensions.length === 1 && !editingExt) {
      const onlyExtension = extensions[0];
      setEditingExt(onlyExtension.id);
      setEditSiteIds(onlyExtension.site_ids);
      setEditVisible(onlyExtension.visible_to_clients);
      setEditSiteSearch("");
    }
  }, [extensions, editingExt]);

  const loadData = async () => {
    const [extRes, sitesRes] = await Promise.all([
      supabase.from("admin_extensions").select("*").order("created_at", { ascending: false }),
      supabase.from("sites").select("id, name, icon_url").order("name"),
    ]);

    setExtensions(
      (extRes.data || []).map((ext: any) => ({
        ...ext,
        site_ids: Array.isArray(ext.site_ids) ? ext.site_ids : [],
        visible_to_clients: ext.visible_to_clients ?? false,
      })),
    );
    setSites(sitesRes.data || []);
    setLoading(false);
  };

  const handleUpload = async () => {
    const file = fileRef.current?.files?.[0];
    if (!file || !name.trim()) {
      toast.error("Nome e arquivo ZIP são obrigatórios");
      return;
    }

    if (!file.name.endsWith(".zip")) {
      toast.error("Apenas arquivos .zip são aceitos");
      return;
    }

    setUploading(true);
    try {
      const filePath = `${crypto.randomUUID()}.zip`;
      const { error: uploadError } = await supabase.storage
        .from("extensions")
        .upload(filePath, file, { contentType: "application/zip" });

      if (uploadError) throw uploadError;

      const { error: dbError } = await supabase.from("admin_extensions").insert({
        name: name.trim(),
        description: description.trim() || null,
        file_path: filePath,
        file_size: file.size,
        is_active: true,
        site_ids: selectedSiteIds,
        visible_to_clients: visibleToClients,
      });

      if (dbError) {
        await supabase.storage.from("extensions").remove([filePath]);
        throw dbError;
      }

      toast.success("Extensão enviada com sucesso!");
      setName("");
      setDescription("");
      setSelectedSiteIds([]);
      setVisibleToClients(false);
      setSiteSearch("");
      setEditingExt(null);
      if (fileRef.current) fileRef.current.value = "";
      loadData();
    } catch (err: any) {
      toast.error(err.message || "Erro ao enviar extensão");
    } finally {
      setUploading(false);
    }
  };

  const toggleActive = async (ext: Extension) => {
    await supabase.from("admin_extensions").update({ is_active: !ext.is_active }).eq("id", ext.id);
    toast.success(ext.is_active ? "Extensão desativada" : "Extensão ativada");
    loadData();
  };

  const deleteExtension = async (ext: Extension) => {
    if (!confirm(`Excluir extensão \"${ext.name}\"?`)) return;
    await supabase.storage.from("extensions").remove([ext.file_path]);
    await supabase.from("admin_extensions").delete().eq("id", ext.id);
    toast.success("Extensão excluída");
    loadData();
  };

  const startEditing = (ext: Extension) => {
    setEditingExt(ext.id);
    setEditSiteIds(ext.site_ids);
    setEditVisible(ext.visible_to_clients);
    setEditSiteSearch("");
  };

  const saveEditing = async (ext: Extension) => {
    await supabase
      .from("admin_extensions")
      .update({ site_ids: editSiteIds, visible_to_clients: editVisible })
      .eq("id", ext.id);

    await window.electronAPI?.clearExtensionCache?.().catch(() => null);

    toast.success("Configuração salva!");
    setEditingExt(null);
    loadData();
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div>
      <div className="card-tool mb-6 p-6">
        <h3 className="mb-4 flex items-center gap-2 text-sm font-bold">
          <Upload size={16} />
          Enviar Nova Extensão
        </h3>
        <p className="mb-4 text-xs text-muted-foreground">
          Envie um arquivo <strong>.zip</strong> contendo a extensão do Chrome descompactada.
        </p>

        <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">Nome da Extensão *</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: uBlock Origin"
              className="border-border bg-muted"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">Descrição (opcional)</label>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex: Bloqueador de anúncios"
              className="border-border bg-muted"
            />
          </div>
        </div>

        <div className="mb-4">
          <label className="mb-1.5 block text-xs text-muted-foreground">
            Sites onde ativar <span className="text-muted-foreground/60">(vazio = todos os sites)</span>
          </label>
          <SiteSelector
            sites={sites}
            selected={selectedSiteIds}
            onChange={setSelectedSiteIds}
            search={siteSearch}
            onSearchChange={setSiteSearch}
          />
        </div>

        <div className="mb-4 flex items-center gap-3">
          <Switch checked={visibleToClients} onCheckedChange={setVisibleToClients} />
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {visibleToClients ? <Eye size={14} /> : <EyeOff size={14} />}
            {visibleToClients ? "Visível para clientes" : "Apenas admin (invisível para clientes)"}
          </label>
        </div>

        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <input
            ref={fileRef}
            type="file"
            accept=".zip"
            className="cursor-pointer text-xs file:mr-3 file:cursor-pointer file:rounded file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-xs file:text-primary-foreground"
          />
          <Button onClick={handleUpload} disabled={uploading} className="btn-open w-full md:w-auto">
            {uploading ? <span className="mr-2 animate-spin">⏳</span> : <Plus size={16} className="mr-2" />}
            {uploading ? "Enviando..." : "Enviar"}
          </Button>
        </div>
      </div>

      {extensions.length === 0 ? (
        <div className="py-12 text-center text-muted-foreground">
          <Puzzle size={48} className="mx-auto mb-3 opacity-50" />
          <p className="text-sm">Nenhuma extensão cadastrada</p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="rounded-xl border border-border bg-muted/30 p-4 text-xs text-muted-foreground">
            Defina em qual site cada extensão ficará ativa e se ela será visível para o cliente. Se houver apenas uma extensão cadastrada, essa configuração abre automaticamente logo abaixo.
          </div>
          {extensions.map((ext) => (
            <div key={ext.id} className="card-tool">
              <div className="flex items-center gap-4 p-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                  <Puzzle size={20} className="text-muted-foreground" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold">{ext.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {ext.description || "Sem descrição"} • {formatSize(ext.file_size)}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      {ext.visible_to_clients ? "👁 Clientes" : "🔒 Admin"}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      {ext.site_ids.length === 0 ? "Todos os sites" : `${ext.site_ids.length} site(s)`}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => (ext.id === editingExt ? setEditingExt(null) : startEditing(ext))}
                  className={cn(
                    "flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs transition-colors",
                    editingExt === ext.id
                      ? "border-primary bg-primary/20 text-primary"
                      : "border-border bg-muted text-muted-foreground hover:border-primary/50 hover:text-foreground",
                  )}
                >
                  🌐 Sites e visibilidade
                </button>
                <button
                  onClick={() => toggleActive(ext)}
                  className={cn(
                    "flex items-center gap-1 rounded border px-2 py-1 text-xs transition-colors",
                    ext.is_active
                      ? "border-primary/40 bg-primary/10 text-foreground"
                      : "border-border bg-muted text-muted-foreground hover:text-foreground",
                  )}
                >
                  {ext.is_active ? <ToggleRight size={14} /> : <ToggleLeft size={14} />}
                  {ext.is_active ? "Ativa" : "Inativa"}
                </button>
                <button onClick={() => deleteExtension(ext)} className="text-muted-foreground hover:text-destructive">
                  <Trash2 size={16} />
                </button>
              </div>

              {editingExt === ext.id && (
                <div className="space-y-3 border-t border-border p-4">
                  <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
                    Escolha os sites em que esta extensão deve aparecer e decida se ela ficará visível para o usuário final.
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs text-muted-foreground">Sites onde ativar (vazio = todos)</label>
                    <SiteSelector
                      sites={sites}
                      selected={editSiteIds}
                      onChange={setEditSiteIds}
                      search={editSiteSearch}
                      onSearchChange={setEditSiteSearch}
                    />
                  </div>
                  <div className="flex items-center gap-3">
                    <Switch checked={editVisible} onCheckedChange={setEditVisible} />
                    <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      {editVisible ? <Eye size={14} /> : <EyeOff size={14} />}
                      {editVisible ? "Visível para clientes" : "Apenas admin"}
                    </label>
                  </div>
                  <Button onClick={() => saveEditing(ext)} size="sm" className="btn-open">
                    Salvar sites e visibilidade
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
