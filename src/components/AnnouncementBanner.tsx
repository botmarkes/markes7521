import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Megaphone, X, ExternalLink, ChevronLeft, ChevronRight } from "lucide-react";

interface Announcement {
  id: string;
  title: string;
  content: string;
  video_url: string | null;
  video_type: string | null;
}

const URL_REGEX = /(https?:\/\/[^\s]+)/g;

function renderContentWithLinks(content: string) {
  const parts = content.split(URL_REGEX);
  return parts.map((part, i) =>
    URL_REGEX.test(part) ? (
      <a
        key={i}
        href={part}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-0.5 text-primary hover:underline font-medium"
      >
        {new URL(part).hostname}
        <ExternalLink size={11} />
      </a>
    ) : (
      <span key={i}>{part}</span>
    )
  );
}

export default function AnnouncementBanner() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  useEffect(() => {
    supabase
      .from("announcements")
      .select("id, title, content, video_url, video_type")
      .eq("is_active", true)
      .order("sort_order")
      .then(({ data }) => {
        if (data?.length) {
          try {
            const stored = JSON.parse(localStorage.getItem("creativebox_dismissed_announcements") || "[]");
            setDismissed(new Set(stored));
            setAnnouncements(data);
          } catch {
            setAnnouncements(data);
          }
        }
      });
  }, []);

  const visible = announcements.filter((a) => !dismissed.has(a.id));
  if (!visible.length) return null;

  const current = visible[currentIndex % visible.length];

  const dismiss = (id: string) => {
    const next = new Set(dismissed).add(id);
    setDismissed(next);
    try {
      localStorage.setItem("creativebox_dismissed_announcements", JSON.stringify([...next]));
    } catch { /* ignore */ }
    if (currentIndex >= visible.length - 1) setCurrentIndex(0);
  };

  return (
    <div className="relative bg-primary/10 border border-primary/20 rounded-xl p-4 mb-5 overflow-hidden">
      <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-2xl -translate-y-1/2 translate-x-1/2" />
      <div className="relative flex items-start gap-3">
        <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center shrink-0 mt-0.5">
          <Megaphone size={16} className="text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-sm font-bold mb-1">{current.title}</h3>
          <p className="text-xs text-muted-foreground leading-relaxed">
            {renderContentWithLinks(current.content)}
          </p>
          {current.video_url && (
            <a
              href={current.video_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 mt-2 text-xs text-primary hover:underline font-medium"
            >
              Assistir vídeo <ExternalLink size={11} />
            </a>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {visible.length > 1 && (
            <>
              <button
                onClick={() => setCurrentIndex((i) => (i - 1 + visible.length) % visible.length)}
                className="p-1 rounded hover:bg-muted/50 text-muted-foreground hover:text-foreground transition-colors"
              >
                <ChevronLeft size={14} />
              </button>
              <span className="text-[10px] text-muted-foreground tabular-nums">
                {(currentIndex % visible.length) + 1}/{visible.length}
              </span>
              <button
                onClick={() => setCurrentIndex((i) => (i + 1) % visible.length)}
                className="p-1 rounded hover:bg-muted/50 text-muted-foreground hover:text-foreground transition-colors"
              >
                <ChevronRight size={14} />
              </button>
            </>
          )}
          <button
            onClick={() => dismiss(current.id)}
            className="p-1 rounded hover:bg-muted/50 text-muted-foreground hover:text-foreground transition-colors ml-1"
          >
            <X size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
