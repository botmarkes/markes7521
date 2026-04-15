import { useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Globe, Loader2, Monitor, RotateCw, Search, X } from "lucide-react";

const GOOGLE_HOME_URL = "https://www.google.com/";

const normalizeNavigationTarget = (value: string) => {
  const input = value.trim();
  if (!input) return null;
  if (/^https?:\/\//i.test(input)) return input;
  if (/^[\w.-]+\.[a-z]{2,}(\/.*)?$/i.test(input)) return `https://${input}`;
  return `https://www.google.com/search?q=${encodeURIComponent(input)}`;
};

export default function SiteBrowserPage() {
  const { siteId } = useParams();
  const [searchParams] = useSearchParams();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [loading, setLoading] = useState(true);
  const [iframeError, setIframeError] = useState(false);

  const siteName = searchParams.get("name") || "Site";
  const siteUrl = searchParams.get("url") || GOOGLE_HOME_URL;
  const useProxy = searchParams.get("proxy") === "1";
  const needsDesktopApp = useProxy;

  const maskUrl = (url: string) => {
    try {
      const u = new URL(url);
      return u.pathname === "/" ? u.hostname : u.hostname + u.pathname;
    } catch { return url; }
  };

  const [currentUrl, setCurrentUrl] = useState(siteUrl);
  const [addressValue, setAddressValue] = useState(maskUrl(siteUrl));

  useEffect(() => {
    setCurrentUrl(siteUrl);
    setAddressValue(maskUrl(siteUrl));
    setLoading(true);
    setIframeError(false);
  }, [siteId, siteUrl]);

  const navigateTo = (value: string) => {
    const target = normalizeNavigationTarget(value);
    if (!target) return;
    setIframeError(false);
    setLoading(true);
    setCurrentUrl(target);
    setAddressValue(maskUrl(target));
  };

  const handleBack = () => {
    setLoading(true);
    try {
      iframeRef.current?.contentWindow?.history.back();
    } catch {
      setLoading(false);
    }
  };

  const handleForward = () => {
    setLoading(true);
    try {
      iframeRef.current?.contentWindow?.history.forward();
    } catch {
      setLoading(false);
    }
  };

  const handleRefresh = () => {
    setLoading(true);
    setIframeError(false);
    setCurrentUrl((prev) => prev);
    if (iframeRef.current) {
      const src = iframeRef.current.src;
      iframeRef.current.src = "about:blank";
      setTimeout(() => {
        if (iframeRef.current) iframeRef.current.src = src;
      }, 50);
    }
  };

  const handleClose = () => {
    window.close();
    if (!window.closed) window.history.back();
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    navigateTo(addressValue);
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-background overflow-hidden">
      <div className="h-11 bg-card border-b border-border flex items-center gap-1 px-2 shrink-0">
        <button onClick={handleBack} className="p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors" title="Voltar">
          <ArrowLeft size={16} />
        </button>
        <button onClick={handleForward} className="p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors" title="Avançar">
          <ArrowRight size={16} />
        </button>
        <button onClick={handleRefresh} className="p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors" title="Atualizar">
          <RotateCw size={16} />
        </button>
        <button onClick={() => navigateTo(GOOGLE_HOME_URL)} className="px-3 h-8 rounded-md bg-primary/10 text-primary hover:bg-primary/15 transition-colors text-sm font-medium" title="Google">
          Google
        </button>

        <form onSubmit={handleSubmit} className="flex-1 mx-2 h-8 bg-muted/40 border border-border rounded-md flex items-center px-3 gap-2 overflow-hidden">
          <Search size={14} className="text-muted-foreground shrink-0" />
          <span className="address-prefix text-primary font-bold text-[11px] tracking-wider mr-1">CREATIVEBOX://</span>
          <input
            value={addressValue}
            readOnly
            className="flex-1 bg-transparent border-0 outline-none text-[12px] text-muted-foreground cursor-default"
            tabIndex={-1}
          />
        </form>

        <button onClick={handleClose} className="p-2 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors" title="Fechar">
          <X size={16} />
        </button>
      </div>

      {needsDesktopApp ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-5 bg-background px-6">
          <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
            <Monitor size={32} className="text-primary" />
          </div>
          <div className="text-center max-w-md space-y-2">
            <h2 className="text-lg font-bold">Janela isolada disponível no app desktop</h2>
            <p className="text-sm text-muted-foreground">
              Este site exige recursos de autenticação e isolamento que só funcionam no app desktop.
            </p>
          </div>
          <div className="flex gap-3">
            <button onClick={() => navigateTo(GOOGLE_HOME_URL)} className="flex items-center gap-2 px-5 py-2.5 rounded-lg border border-border text-foreground font-medium text-sm hover:bg-muted/50 transition-colors">
              <Globe size={16} />
              Abrir Google
            </button>
          </div>
        </div>
      ) : iframeError ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-5 bg-background px-6">
          <div className="text-center max-w-md space-y-2">
            <h2 className="text-lg font-bold">Este site bloqueou o navegador interno</h2>
            <p className="text-sm text-muted-foreground">
              Alguns sites não permitem abrir dentro da web; no app desktop a janela é realmente isolada.
            </p>
          </div>
          <div className="flex gap-3">
            <button onClick={() => navigateTo(GOOGLE_HOME_URL)} className="flex items-center gap-2 px-5 py-2.5 rounded-lg border border-border text-foreground font-medium text-sm hover:bg-muted/50 transition-colors">
              <Globe size={16} />
              Ir para Google
            </button>
          </div>
        </div>
      ) : (
        <>
          {loading && (
            <div className="flex items-center justify-center gap-2 py-2 bg-muted/30 border-b border-border">
              <Loader2 className="w-4 h-4 animate-spin text-primary" />
              <span className="text-xs text-muted-foreground">Carregando {siteName}...</span>
            </div>
          )}
          <iframe
            key={currentUrl}
            ref={iframeRef}
            src={currentUrl}
            className="flex-1 w-full border-0 bg-background"
            sandbox="allow-same-origin allow-scripts allow-popups allow-forms allow-modals allow-downloads"
            onLoad={() => setLoading(false)}
            onError={() => {
              setLoading(false);
              setIframeError(true);
            }}
            title={siteName}
          />
        </>
      )}
    </div>
  );
}
