import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Plus, Save, Edit, Trash2, Video, Eye, EyeOff } from "lucide-react";

interface Announcement {
  id: string;
  title: string;
  content: string;
  video_url: string;
  video_type: string;
  is_active: boolean;
  sort_order: number;
  created_at: string;
}

export default function AdminAnnouncementsTab() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [editing, setEditing] = useState<Partial<Announcement> | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const { data } = await supabase.from("announcements").select("*").order("sort_order").order("created_at", { ascending: false });
    setItems((data as any[]) || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const save = async () => {
    if (!editing?.title) { toast.error("Título é obrigatório"); return; }
    const payload = {
      title: editing.title,
      content: editing.content || "",
      video_url: editing.video_url || "",
      video_type: editing.video_url?.includes("vimeo") ? "vimeo" : editing.video_url?.includes("youtube") || editing.video_url?.includes("youtu.be") ? "youtube" : "",
      is_active: editing.is_active ?? true,
      sort_order: editing.sort_order ?? 0,
    };
    if (editing.id) {
      const { error } = await supabase.from("announcements").update(payload).eq("id", editing.id);
      if (error) toast.error("Erro ao atualizar"); else toast.success("Aviso atualizado!");
    } else {
      const { error } = await supabase.from("announcements").insert(payload);
      if (error) toast.error("Erro ao criar aviso"); else toast.success("Aviso criado!");
    }
    setEditing(null);
    load();
  };

  const remove = async (id: string) => {
    if (!confirm("Excluir este aviso?")) return;
    await supabase.from("announcements").delete().eq("id", id);
    toast.success("Aviso excluído");
    load();
  };

  const toggle = async (item: Announcement) => {
    await supabase.from("announcements").update({ is_active: !item.is_active }).eq("id", item.id);
    toast.success(item.is_active ? "Aviso desativado" : "Aviso ativado");
    load();
  };

  if (loading) return <div className="animate-spin w-6 h-6 border-2 border-primary border-t-transparent rounded-full mx-auto mt-8" />;

  return (
    <div>
      <Button onClick={() => setEditing({ title: "", content: "", video_url: "", is_active: true })} className="btn-open mb-4">
        <Plus size={16} className="mr-2" /> Novo Aviso
      </Button>

      {editing && (
        <div className="card-tool p-6 mb-6 space-y-4">
          <div>
            <label className="text-sm text-muted-foreground block mb-1">Título</label>
            <Input value={editing.title || ""} onChange={(e) => setEditing({ ...editing, title: e.target.value })} className="bg-muted border-border" />
          </div>
          <div>
            <label className="text-sm text-muted-foreground block mb-1">Conteúdo</label>
            <Textarea value={editing.content || ""} onChange={(e) => setEditing({ ...editing, content: e.target.value })} className="bg-muted border-border" rows={3} />
          </div>
          <div>
            <label className="text-sm text-muted-foreground block mb-1">URL do Vídeo (YouTube ou Vimeo)</label>
            <Input value={editing.video_url || ""} onChange={(e) => setEditing({ ...editing, video_url: e.target.value })} placeholder="https://youtube.com/watch?v=... ou https://vimeo.com/..." className="bg-muted border-border" />
          </div>
          <div className="flex gap-2">
            <Button onClick={save} className="btn-open"><Save size={16} className="mr-2" /> Salvar</Button>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancelar</Button>
          </div>
        </div>
      )}

      <div className="space-y-3">
        {items.map((item) => (
          <div key={item.id} className="card-tool flex items-center gap-4">
            <div className="flex-1 min-w-0">
              <p className="font-bold text-sm">{item.title}</p>
              <p className="text-xs text-muted-foreground truncate">{item.content || "Sem conteúdo"}</p>
              {item.video_url && <p className="text-[10px] text-primary flex items-center gap-1 mt-0.5"><Video size={10} /> Vídeo anexado</p>}
            </div>
            <button onClick={() => toggle(item)} className={`text-xs px-2 py-1 rounded transition-colors ${item.is_active ? "bg-green-500/20 text-green-400" : "bg-destructive/20 text-destructive"}`}>
              {item.is_active ? "Ativo" : "Inativo"}
            </button>
            <button onClick={() => setEditing(item)} className="text-muted-foreground hover:text-foreground"><Edit size={16} /></button>
            <button onClick={() => remove(item.id)} className="text-muted-foreground hover:text-destructive"><Trash2 size={16} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
