import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Send, Trash2, MessageSquare, X } from "lucide-react";
import { toast } from "sonner";

export default function SidebarMessageBox({ collapsed }: { collapsed: boolean }) {
  const { user, profile } = useAuth();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  if (collapsed) {
    return (
      <button
        onClick={() => setOpen(!open)}
        className="sidebar-item sidebar-item-inactive w-full justify-center px-0"
        title="Enviar sugestão"
      >
        <MessageSquare size={18} />
      </button>
    );
  }

  const handleSend = async () => {
    if (!message.trim() || !user) return;
    setSending(true);
    const { error } = await supabase.from("messages").insert({
      user_id: user.id,
      user_email: profile?.email || user.email || "",
      user_name: profile?.full_name || "",
      content: message.trim(),
    });
    setSending(false);
    if (error) {
      toast.error("Erro ao enviar mensagem");
    } else {
      toast.success("Mensagem enviada!");
      setMessage("");
      setOpen(false);
    }
  };

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="sidebar-item sidebar-item-inactive w-full"
      >
        <MessageSquare size={18} />
        <span>Sugestão / Problema</span>
      </button>
    );
  }

  return (
    <div className="px-1 py-1">
      <div className="rounded-lg border border-border bg-muted/30 p-2 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Sugestão / Problema</span>
          <button onClick={() => setOpen(false)} className="text-muted-foreground hover:text-foreground">
            <X size={14} />
          </button>
        </div>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Descreva sua sugestão ou ferramenta offline..."
          className="w-full bg-background border border-border rounded-md p-2 text-xs resize-none h-16 focus:outline-none focus:ring-1 focus:ring-primary"
          maxLength={500}
        />
        <div className="flex gap-1.5">
          <button
            onClick={() => setMessage("")}
            className="flex-1 flex items-center justify-center gap-1 text-[10px] py-1.5 rounded-md bg-destructive/10 text-destructive hover:bg-destructive/20 transition-colors"
          >
            <Trash2 size={12} /> Apagar
          </button>
          <button
            onClick={handleSend}
            disabled={!message.trim() || sending}
            className="flex-1 flex items-center justify-center gap-1 text-[10px] py-1.5 rounded-md bg-primary/15 text-primary hover:bg-primary/25 transition-colors disabled:opacity-40"
          >
            <Send size={12} /> {sending ? "..." : "Enviar"}
          </button>
        </div>
      </div>
    </div>
  );
}
