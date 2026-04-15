import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Send, Trash2, Mail, MailOpen, Clock } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

interface Message {
  id: string;
  user_id: string;
  user_email: string;
  user_name: string;
  content: string;
  reply: string | null;
  replied_at: string | null;
  is_read: boolean;
  created_at: string;
}

export default function AdminMessagesTab() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    loadMessages();
  }, []);

  const loadMessages = async () => {
    const { data } = await supabase
      .from("messages")
      .select("*")
      .order("created_at", { ascending: false });
    setMessages((data as Message[]) || []);
    setLoading(false);
  };

  const handleReply = async (msgId: string) => {
    if (!replyText.trim()) return;
    setSending(true);
    const { error } = await supabase
      .from("messages")
      .update({ reply: replyText.trim(), replied_at: new Date().toISOString(), is_read: true })
      .eq("id", msgId);
    setSending(false);
    if (error) {
      toast.error("Erro ao responder");
    } else {
      toast.success("Resposta enviada!");
      setReplyingTo(null);
      setReplyText("");
      loadMessages();
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Excluir esta mensagem?")) return;
    await supabase.from("messages").delete().eq("id", id);
    toast.success("Mensagem excluída");
    loadMessages();
  };

  const markAsRead = async (id: string) => {
    await supabase.from("messages").update({ is_read: true }).eq("id", id);
    loadMessages();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (messages.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        <Mail size={40} className="mx-auto mb-3 opacity-40" />
        <p>Nenhuma mensagem recebida</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {messages.map((msg) => (
        <div
          key={msg.id}
          className={`card-tool p-4 space-y-3 ${!msg.is_read ? "border-primary/40" : ""}`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                {msg.is_read ? (
                  <MailOpen size={14} className="text-muted-foreground shrink-0" />
                ) : (
                  <Mail size={14} className="text-primary shrink-0" />
                )}
                <span className="text-sm font-bold truncate">{msg.user_name || "Sem nome"}</span>
                <span className="text-[10px] text-muted-foreground">{msg.user_email}</span>
              </div>
              <p className="text-sm text-foreground/90">{msg.content}</p>
              <div className="flex items-center gap-1 mt-1 text-[10px] text-muted-foreground">
                <Clock size={10} />
                {format(new Date(msg.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
              </div>
            </div>
            <div className="flex gap-1 shrink-0">
              {!msg.is_read && (
                <button
                  onClick={() => markAsRead(msg.id)}
                  className="text-[10px] px-2 py-1 rounded bg-primary/10 text-primary hover:bg-primary/20"
                >
                  Lida
                </button>
              )}
              <button
                onClick={() => handleDelete(msg.id)}
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>

          {/* Reply section */}
          {msg.reply && (
            <div className="bg-primary/5 border border-primary/10 rounded-md p-3">
              <p className="text-[10px] text-primary font-medium mb-1">✅ Resposta do Admin:</p>
              <p className="text-xs text-foreground/80">{msg.reply}</p>
              {msg.replied_at && (
                <p className="text-[10px] text-muted-foreground mt-1">
                  {format(new Date(msg.replied_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                </p>
              )}
            </div>
          )}

          {replyingTo === msg.id ? (
            <div className="space-y-2">
              <textarea
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Digite sua resposta..."
                className="w-full bg-background border border-border rounded-md p-2 text-xs resize-none h-16 focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <div className="flex gap-2">
                <button
                  onClick={() => handleReply(msg.id)}
                  disabled={!replyText.trim() || sending}
                  className="flex items-center gap-1 text-xs px-3 py-1.5 rounded-md bg-primary/15 text-primary hover:bg-primary/25 disabled:opacity-40"
                >
                  <Send size={12} /> {sending ? "..." : "Enviar"}
                </button>
                <button
                  onClick={() => { setReplyingTo(null); setReplyText(""); }}
                  className="text-xs px-3 py-1.5 rounded-md bg-muted text-muted-foreground hover:bg-muted/80"
                >
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => { setReplyingTo(msg.id); setReplyText(msg.reply || ""); }}
              className="text-xs text-primary hover:underline"
            >
              {msg.reply ? "Editar resposta" : "Responder"}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
