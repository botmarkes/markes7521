import { useState, useEffect } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { MessageSquare, X, Clock, CheckCircle, Trash2 } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

interface Message {
  id: string;
  content: string;
  reply: string | null;
  replied_at: string | null;
  created_at: string;
}

export default function UserInbox() {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const unreadCount = messages.filter((m) => m.reply && !m.replied_at).length;
  const repliedCount = messages.filter((m) => m.reply).length;

  useEffect(() => {
    if (!user) return;
    loadMessages();

    const channel = supabase
      .channel('user-messages')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const updated = payload.new as any;
          if (updated.reply) {
            toast("📩 Nova resposta do admin!", { description: updated.reply.substring(0, 60) });
          }
          loadMessages();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  const loadMessages = async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await supabase
      .from("messages")
      .select("id, content, reply, replied_at, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });
    setMessages((data as Message[]) || []);
    setLoading(false);
  };

  const deleteMessage = async (id: string) => {
    await supabase.from("messages").delete().eq("id", id).eq("user_id", user!.id);
    setMessages((prev) => prev.filter((m) => m.id !== id));
  };

  if (!open) {
    return (
      <button
        onClick={() => { setOpen(true); loadMessages(); }}
        className="fixed bottom-20 right-4 z-50 w-12 h-12 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center text-primary hover:bg-primary/30 transition-colors shadow-lg"
      >
        <MessageSquare size={20} />
        {repliedCount > 0 && (
          <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-primary text-primary-foreground text-[10px] flex items-center justify-center font-bold">
            {repliedCount}
          </span>
        )}
      </button>
    );
  }

  return (
    <div className="fixed bottom-20 right-4 z-50 w-80 max-h-96 rounded-xl border border-border bg-card shadow-2xl flex flex-col">
      <div className="flex items-center justify-between px-4 py-3 border-b border-border">
        <span className="text-sm font-bold">📩 Minhas Mensagens</span>
        <button onClick={() => setOpen(false)} className="text-muted-foreground hover:text-foreground">
          <X size={16} />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {loading ? (
          <div className="flex justify-center py-6">
            <div className="animate-spin w-6 h-6 border-2 border-primary border-t-transparent rounded-full" />
          </div>
        ) : messages.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-6">Nenhuma mensagem enviada</p>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className="rounded-lg border border-border bg-muted/20 p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs text-foreground flex-1">{msg.content}</p>
                <button onClick={() => deleteMessage(msg.id)} className="text-muted-foreground hover:text-destructive shrink-0" title="Apagar mensagem">
                  <Trash2 size={12} />
                </button>
              </div>
              <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                <Clock size={10} />
                {format(new Date(msg.created_at), "dd/MM HH:mm", { locale: ptBR })}
              </div>
              {msg.reply && (
                <div className="bg-primary/5 border border-primary/10 rounded-md p-2 mt-1">
                  <div className="flex items-center gap-1 mb-1">
                    <CheckCircle size={10} className="text-primary" />
                    <span className="text-[10px] text-primary font-medium">Resposta do Admin</span>
                  </div>
                  <p className="text-xs text-foreground/80">{msg.reply}</p>
                  {msg.replied_at && (
                    <p className="text-[10px] text-muted-foreground mt-1">
                      {format(new Date(msg.replied_at), "dd/MM HH:mm", { locale: ptBR })}
                    </p>
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
