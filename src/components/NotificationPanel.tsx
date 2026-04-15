import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Bell, X, Play, ExternalLink, Megaphone } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

interface Announcement {
  id: string;
  title: string;
  content: string;
  video_url: string | null;
  video_type: string | null;
  created_at: string;
}

function getEmbedUrl(url: string): string | null {
  if (!url) return null;
  // YouTube
  const ytMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]+)/);
  if (ytMatch) return `https://www.youtube.com/embed/${ytMatch[1]}`;
  // Vimeo
  const vmMatch = url.match(/(?:vimeo\.com\/)(\d+)/);
  if (vmMatch) return `https://player.vimeo.com/video/${vmMatch[1]}`;
  return null;
}

export default function NotificationPanel({ collapsed }: { collapsed: boolean }) {
  const [open, setOpen] = useState(false);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [expandedVideo, setExpandedVideo] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from("announcements")
      .select("id, title, content, video_url, video_type, created_at")
      .eq("is_active", true)
      .order("sort_order")
      .order("created_at", { ascending: false })
      .then(({ data }) => setAnnouncements(data || []));
  }, []);

  const count = announcements.length;

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={`sidebar-item sidebar-item-inactive w-full relative ${collapsed ? "justify-center px-0" : ""}`}
        title={collapsed ? "Avisos" : undefined}
      >
        <Bell size={18} className="shrink-0" />
        {!collapsed && <span>Avisos</span>}
        {count > 0 && (
          <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-primary text-primary-foreground text-[9px] font-bold flex items-center justify-center">
            {count > 9 ? "9+" : count}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-0 z-[60] flex">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <div className="relative ml-auto w-full max-w-md h-full bg-card border-l border-border shadow-2xl flex flex-col animate-in slide-in-from-right duration-300">
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <div className="flex items-center gap-2">
                <Megaphone size={18} className="text-primary" />
                <h2 className="font-bold text-sm">Avisos & Novidades</h2>
              </div>
              <button onClick={() => setOpen(false)} className="p-1.5 rounded-lg hover:bg-muted/50 text-muted-foreground hover:text-foreground transition-colors">
                <X size={18} />
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {announcements.length === 0 ? (
                <div className="text-center py-12">
                  <Bell size={32} className="mx-auto text-muted-foreground/30 mb-3" />
                  <p className="text-sm text-muted-foreground">Nenhum aviso no momento</p>
                </div>
              ) : (
                announcements.map((a) => {
                  const embedUrl = a.video_url ? getEmbedUrl(a.video_url) : null;
                  return (
                    <div key={a.id} className="rounded-xl border border-border/50 bg-card/80 overflow-hidden">
                      <div className="p-4">
                        <h3 className="font-semibold text-sm mb-1">{a.title}</h3>
                        {a.content && (
                          <div className="text-xs text-muted-foreground leading-relaxed whitespace-pre-wrap">
                            {a.content.split(/(https?:\/\/[^\s]+)/g).map((part, i) =>
                              /^https?:\/\//.test(part) ? (
                                <a
                                  key={i}
                                  href={part}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-primary hover:underline inline-flex items-center gap-0.5"
                                >
                                  {part.length > 50 ? part.slice(0, 50) + '…' : part}
                                  <ExternalLink size={10} className="shrink-0" />
                                </a>
                              ) : (
                                <span key={i}>{part}</span>
                              )
                            )}
                          </div>
                        )}
                        <p className="text-[10px] text-muted-foreground/60 mt-2">
                          {new Date(a.created_at).toLocaleDateString("pt-BR")}
                        </p>
                      </div>
                      {embedUrl && (
                        <div className="border-t border-border/30">
                          {expandedVideo === a.id ? (
                            <div className="aspect-video">
                              <iframe
                                src={embedUrl}
                                className="w-full h-full"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                allowFullScreen
                              />
                            </div>
                          ) : (
                            <button
                              onClick={() => setExpandedVideo(a.id)}
                              className="w-full flex items-center gap-2 px-4 py-2.5 text-xs text-primary hover:bg-primary/5 transition-colors"
                            >
                              <Play size={14} className="fill-current" />
                              Assistir vídeo
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
