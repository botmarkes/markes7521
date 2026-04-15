import { useEffect, useState } from "react";

interface BrowserGuardState {
  blocked: boolean;
  reason: string;
}

export function useBrowserGuard(): BrowserGuardState {
  const [state] = useState<BrowserGuardState>({ blocked: false, reason: "" });

  useEffect(() => {
    // Block right-click context menu
    const handleContextMenu = (e: MouseEvent) => {
      if (
        window.location.protocol === "file:" ||
        navigator.userAgent.includes("Electron") ||
        (window as any).electronAPI
      ) return;
      e.preventDefault();
    };

    // Block common DevTools and browser shortcuts (lightweight deterrent only)
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        window.location.protocol === "file:" ||
        navigator.userAgent.includes("Electron") ||
        (window as any).electronAPI
      ) return;

      // F12
      if (e.key === "F12") { e.preventDefault(); return; }
      // Ctrl+Shift+I / Ctrl+Shift+J / Ctrl+Shift+C (DevTools)
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === "I" || e.key === "J" || e.key === "C")) { e.preventDefault(); return; }
      // Ctrl+U (View Source)
      if ((e.ctrlKey || e.metaKey) && e.key === "u") { e.preventDefault(); return; }
      // Ctrl+T (New Tab)
      if ((e.ctrlKey || e.metaKey) && e.key === "t") { e.preventDefault(); return; }
      // Ctrl+N (New Window)
      if ((e.ctrlKey || e.metaKey) && e.key === "n") { e.preventDefault(); return; }
      // Ctrl+Shift+N (Incognito)
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === "N") { e.preventDefault(); return; }
      // Ctrl+Shift+Delete (Clear Browsing Data)
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === "Delete") { e.preventDefault(); return; }
      // Ctrl+Shift+B (Bookmarks Bar)
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === "B") { e.preventDefault(); return; }
    };

    document.addEventListener("contextmenu", handleContextMenu);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("contextmenu", handleContextMenu);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  return state;
}

export function BlockedScreen({ reason }: { reason: string }) {
  return (
    <div className="blocked-overlay">
      <div className="text-center p-8">
        <div className="text-6xl mb-4">🚫</div>
        <h1 className="text-2xl font-bold text-destructive mb-2">Acesso Bloqueado</h1>
        <p className="text-muted-foreground max-w-md">{reason}</p>
        <p className="text-sm text-muted-foreground mt-4">
          Feche as ferramentas de desenvolvedor e recarregue a página.
        </p>
      </div>
    </div>
  );
}
