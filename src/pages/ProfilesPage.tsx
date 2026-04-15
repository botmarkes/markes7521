import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { Search, Grid3X3, List, AlertTriangle, Globe, ExternalLink, RefreshCw, Star, Pin, ChevronDown, Sparkles, Zap } from "lucide-react";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import AnnouncementBanner from "@/components/AnnouncementBanner";

interface ExtraUrl {
  name: string;
  url: string;
}

interface Site {
  id: string;
  name: string;
  description: string | null;
  url: string;
  icon_url: string | null;
  category_id: string | null;
  credential_type: string;
  is_active: boolean;
  proxy_enabled: boolean;
  extra_urls: ExtraUrl[] | null;
}

interface Category {
  id: string;
  name: string;
  emoji: string | null;
  color: string | null;
}

interface SitePreference {
  site_id: string;
  is_favorite: boolean;
  is_pinned: boolean;
}

export default function ProfilesPage() {
  const { t } = useLanguage();
  const { user, session } = useAuth();
  const [sites, setSites] = useState<Site[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [preferences, setPreferences] = useState<Record<string, SitePreference>>({});
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const CACHE_KEY = `creativebox_sites_cache_${user?.id ?? ""}`;
  const CACHE_CATS_KEY = `creativebox_cats_cache_${user?.id ?? ""}`;

  // Restore from cache instantly on mount
  useEffect(() => {
    if (!user) return;
    try {
      const cachedSites = localStorage.getItem(CACHE_KEY);
      const cachedCats = localStorage.getItem(CACHE_CATS_KEY);
      if (cachedSites) setSites(JSON.parse(cachedSites));
      if (cachedCats) setCategories(JSON.parse(cachedCats));
    } catch { /* ignore corrupt cache */ }
  }, [user?.id]);

  useEffect(() => {
    if (!user || !session?.access_token) return;
    void loadData();
  }, [user?.id, session?.access_token]);

  const loadData = async (showRefresh = false) => {
    if (!user) return;

    if (showRefresh) setRefreshing(true);
    // Only show full loading if we have no cached data
    if (sites.length === 0) setLoading(true);

    try {
      // Proactively refresh session to avoid 401s from expired tokens
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session) {
        // Try refreshing
        const { data: refreshed, error: refreshErr } = await supabase.auth.refreshSession();
        if (refreshErr || !refreshed.session) {
          throw new Error("Sessão expirada. Faça login novamente.");
        }
      }

      let sitesResponse = await supabase.functions.invoke("get-sites", { method: "GET" });

      if (sitesResponse.error) {
        // Retry once after refreshing session
        const { data: refreshedSession, error: refreshError } = await supabase.auth.refreshSession();
        if (refreshError || !refreshedSession.session) {
          throw refreshError || sitesResponse.error;
        }
        sitesResponse = await supabase.functions.invoke("get-sites", { method: "GET" });
        if (sitesResponse.error) {
          throw sitesResponse.error;
        }
      }

      const [{ data: sitesEdgeRes, error: sitesError }, catsRes, prefsRes] = await Promise.all([
        Promise.resolve(sitesResponse),
        supabase.from("categories").select("*").order("sort_order"),
        supabase.from("user_site_preferences").select("site_id, is_favorite, is_pinned").eq("user_id", user.id),
      ]);

      if (sitesError) {
        throw sitesError;
      }

      const freshSites = (sitesEdgeRes?.sites as Site[]) || [];
      const freshCats = catsRes.data || sitesEdgeRes?.categories || [];

      setSites(freshSites);
      setCategories(freshCats);

      // Persist to cache for instant loading next time
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(freshSites));
        localStorage.setItem(CACHE_CATS_KEY, JSON.stringify(freshCats));
      } catch { /* storage full — ignore */ }

      const prefsMap: Record<string, SitePreference> = {};
      (prefsRes.data || []).forEach((p: any) => {
        prefsMap[p.site_id] = p;
      });
      setPreferences(prefsMap);

      if (showRefresh) {
        toast.success("Ferramentas atualizadas!");
      }
    } catch (error: any) {
      console.error("Erro ao carregar painel do usuário:", error);
      const errStr = JSON.stringify(error) + (error?.message || "");
      // Only treat as auth error if it's specifically a 401/jwt/token issue, NOT generic "non-2xx"
      const isAuthError = /401|unauthorized|jwt|expired|refresh_token/i.test(errStr) && !/non-2xx/i.test(errStr);
      // If it's a generic "non-2xx" error, check if it's actually auth-related by trying to validate session
      const isGenericEdgeFnError = /non-2xx/i.test(errStr);
      if (isAuthError) {
        toast.error("Sessão expirada. Faça login novamente.");
        await supabase.auth.signOut();
      } else if (isGenericEdgeFnError) {
        // Try to validate current session before signing out
        const { data: checkSession } = await supabase.auth.getSession();
        if (!checkSession?.session) {
          toast.error("Sessão expirada. Faça login novamente.");
          await supabase.auth.signOut();
        } else {
          toast.error("Erro temporário ao carregar ferramentas. Tente atualizar.");
        }
      } else {
        toast.error(error instanceof Error ? error.message : "Não foi possível carregar o painel do usuário.");
      }
    } finally {
      setLoading(false);
      if (showRefresh) setRefreshing(false);
    }
  };

  const togglePreference = async (siteId: string, field: "is_favorite" | "is_pinned") => {
    if (!user) return;
    const current = preferences[siteId];
    const newValue = !(current?.[field] ?? false);

    setPreferences(prev => ({
      ...prev,
      [siteId]: {
        site_id: siteId,
        is_favorite: current?.is_favorite ?? false,
        is_pinned: current?.is_pinned ?? false,
        [field]: newValue,
      }
    }));

    const { error } = await supabase
      .from("user_site_preferences")
      .upsert({
        user_id: user.id,
        site_id: siteId,
        is_favorite: field === "is_favorite" ? newValue : (current?.is_favorite ?? false),
        is_pinned: field === "is_pinned" ? newValue : (current?.is_pinned ?? false),
      }, { onConflict: "user_id,site_id" });

    if (error) {
      setPreferences(prev => ({ ...prev, [siteId]: current || { site_id: siteId, is_favorite: false, is_pinned: false } }));
      toast.error("Erro ao salvar preferência");
    }
  };

  const handleRefresh = () => loadData(true);

  const filteredSites = sites.filter((site) => {
    const matchesSearch = site.name.toLowerCase().includes(search.toLowerCase()) ||
      site.description?.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = !selectedCategory || site.category_id === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const sortedSites = [...filteredSites].sort((a, b) => {
    const aPinned = preferences[a.id]?.is_pinned ? 1 : 0;
    const bPinned = preferences[b.id]?.is_pinned ? 1 : 0;
    if (bPinned !== aPinned) return bPinned - aPinned;
    const aFav = preferences[a.id]?.is_favorite ? 1 : 0;
    const bFav = preferences[b.id]?.is_favorite ? 1 : 0;
    return bFav - aFav;
  });

  const getCategoryForSite = (categoryId: string | null) =>
    categories.find((c) => c.id === categoryId);

  const openSiteWithUrl = async (site: Site, urlToOpen?: string) => {
    if (!session?.access_token) {
      toast.error("Faça login no Creative Box para acessar as ferramentas.");
      return;
    }
    try {
      const isElectron = await window.electronAPI?.isElectron?.().catch(() => false);
      if (isElectron) {
        // Refresh session to ensure token is valid before API call
        let token = session.access_token;
        try {
          const { data: refreshed, error: refreshErr } = await supabase.auth.refreshSession();
          if (refreshErr || !refreshed?.session?.access_token) {
            // Session was invalidated (e.g. logged in elsewhere) — try getSession as fallback
            const { data: currentSession } = await supabase.auth.getSession();
            if (currentSession?.session?.access_token) {
              token = currentSession.session.access_token;
            } else {
              toast.error("Sua sessão expirou. Faça login novamente.");
              return;
            }
          } else {
            token = refreshed.session.access_token;
          }
        } catch {
          // If all auth attempts fail, ask user to re-login
          toast.error("Erro de autenticação. Faça login novamente.");
          return;
        }
        const result = await window.electronAPI.openSite(site.id, token, user?.id, urlToOpen || site.url);
        if (!result?.success) {
          if (result?.error?.includes?.("401")) {
            toast.error("Sessão inválida. Por favor, faça logout e login novamente.");
          } else {
            toast.error(result?.error || "Não foi possível abrir o site.");
          }
        }
        return;
      }
    } catch (error) {
      console.error("Erro ao abrir site:", error);
    }
    // Web fallback: open site directly in a new tab
    const targetUrl = urlToOpen || site.url;
    if (targetUrl) {
      window.open(targetUrl, "_blank", "noopener,noreferrer");
    } else {
      toast.error("URL do site não disponível.");
    }
  };

  const handleOpen = async (site: Site) => {
    openSiteWithUrl(site, site.url || "https://www.google.com/");
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="relative">
          <div className="w-16 h-16 rounded-2xl bg-primary/20 animate-pulse flex items-center justify-center">
            <Sparkles className="w-8 h-8 text-primary animate-spin" />
          </div>
          <div className="absolute -inset-4 bg-primary/5 rounded-3xl blur-xl animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto">
      {/* Announcements */}
      <AnnouncementBanner />
      {/* Hero Header */}
      <div className="relative mb-6 sm:mb-8 rounded-2xl overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/15 via-primary/5 to-transparent rounded-2xl" />
        <div className="absolute top-0 right-0 w-64 h-64 bg-primary/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2" />
        <div className="relative p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center">
                <Zap size={16} className="text-primary" />
              </div>
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight">{t("tools.title")}</h1>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1 ml-10">
              {sortedSites.length} {sortedSites.length === 1 ? "ferramenta disponível" : "ferramentas disponíveis"}
            </p>
          </div>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="group relative overflow-hidden bg-primary hover:bg-primary/90 text-primary-foreground font-semibold px-5 py-2.5 rounded-xl transition-all duration-300 text-sm flex items-center gap-2 self-start sm:self-auto shadow-lg shadow-primary/25 hover:shadow-primary/40 hover:scale-[1.02] active:scale-95"
          >
            <RefreshCw size={15} className={refreshing ? "animate-spin" : "group-hover:rotate-180 transition-transform duration-500"} />
            <span>Atualizar</span>
          </button>
        </div>
      </div>

      {/* Search + View Toggle */}
      <div className="flex items-center gap-2 sm:gap-3 mb-4 sm:mb-5">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("tools.search")}
            className="pl-10 h-10 text-sm w-full bg-card/80 backdrop-blur-sm border-border/60 rounded-xl focus:ring-2 focus:ring-primary/30 focus:border-primary/40 transition-all duration-200"
          />
        </div>
        <div className="flex bg-card/80 backdrop-blur-sm border border-border/60 rounded-xl p-1 shrink-0">
          <button
            onClick={() => setViewMode("grid")}
            className={`p-2 rounded-lg transition-all duration-200 ${viewMode === "grid" ? "bg-primary text-primary-foreground shadow-md shadow-primary/25" : "text-muted-foreground hover:text-foreground"}`}
          >
            <Grid3X3 size={16} />
          </button>
          <button
            onClick={() => setViewMode("list")}
            className={`p-2 rounded-lg transition-all duration-200 ${viewMode === "list" ? "bg-primary text-primary-foreground shadow-md shadow-primary/25" : "text-muted-foreground hover:text-foreground"}`}
          >
            <List size={16} />
          </button>
        </div>
      </div>

      {/* Categories */}
      <div className="flex gap-2 mb-5 sm:mb-6 overflow-x-auto pb-2 scrollbar-hide">
        <button
          onClick={() => setSelectedCategory(null)}
          className={`whitespace-nowrap px-4 py-2 rounded-xl text-xs font-semibold transition-all duration-300 ${
            !selectedCategory
              ? "bg-primary text-primary-foreground shadow-lg shadow-primary/30 scale-[1.02]"
              : "bg-card/80 backdrop-blur-sm text-muted-foreground hover:text-foreground border border-border/40 hover:border-border"
          }`}
        >
          {t("tools.all")}
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setSelectedCategory(cat.id)}
            className={`whitespace-nowrap px-4 py-2 rounded-xl text-xs font-semibold transition-all duration-300 ${
              selectedCategory === cat.id
                ? "bg-primary text-primary-foreground shadow-lg shadow-primary/30 scale-[1.02]"
                : "bg-card/80 backdrop-blur-sm text-muted-foreground hover:text-foreground border border-border/40 hover:border-border"
            }`}
          >
            {cat.emoji} {cat.name}
          </button>
        ))}
      </div>

      {/* Content */}
      {sortedSites.length === 0 ? (
        <div className="text-center py-20">
          <div className="relative inline-block mb-4">
            <div className="w-16 h-16 rounded-2xl bg-muted/60 flex items-center justify-center">
              <Search size={24} className="text-muted-foreground" />
            </div>
            <div className="absolute -inset-3 bg-muted/20 rounded-3xl blur-xl" />
          </div>
          <p className="font-semibold text-foreground">{t("tools.none")}</p>
          <p className="text-sm text-muted-foreground mt-1">{t("tools.none_hint")}</p>
        </div>
      ) : (
        <div className={viewMode === "grid"
          ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
          : "space-y-3"
        }>
          {sortedSites.map((site, index) => (
            <SiteCard
              key={site.id}
              site={site}
              category={getCategoryForSite(site.category_id)}
              preference={preferences[site.id]}
              onOpen={handleOpen}
              onOpenUrl={(url) => openSiteWithUrl(site, url)}
              onToggleFavorite={() => togglePreference(site.id, "is_favorite")}
              onTogglePin={() => togglePreference(site.id, "is_pinned")}
              t={t}
              viewMode={viewMode}
              index={index}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function SiteCard({ site, category, preference, onOpen, onOpenUrl, onToggleFavorite, onTogglePin, t, viewMode, index }: {
  site: Site;
  category?: Category;
  preference?: SitePreference;
  onOpen: (site: Site) => void;
  onOpenUrl: (url: string) => void;
  onToggleFavorite: () => void;
  onTogglePin: () => void;
  t: (key: string) => string;
  viewMode: "grid" | "list";
  index: number;
}) {
  const isFavorite = preference?.is_favorite ?? false;
  const isPinned = preference?.is_pinned ?? false;
  const extraUrls: ExtraUrl[] = Array.isArray(site.extra_urls) ? site.extra_urls.filter(u => u.name && u.url) : [];
  const hasMultipleUrls = extraUrls.length > 0;
  const [showUrlPicker, setShowUrlPicker] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    cardRef.current.style.transform = `perspective(800px) rotateY(${x * 10}deg) rotateX(${-y * 10}deg) scale3d(1.03,1.03,1.03)`;
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    if (cardRef.current) {
      cardRef.current.style.transform = 'perspective(800px) rotateY(0deg) rotateX(0deg) scale3d(1,1,1)';
    }
  };

  useEffect(() => {
    if (!showUrlPicker) return;
    const handler = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setShowUrlPicker(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [showUrlPicker]);

  const handleOpenClick = () => {
    if (hasMultipleUrls) {
      setShowUrlPicker(!showUrlPicker);
    } else {
      onOpen(site);
    }
  };

  if (viewMode === "list") {
    return (
      <div
        className={`group relative flex items-center gap-4 p-4 rounded-xl border transition-all duration-300 cursor-pointer
          ${isPinned ? "border-primary/30 bg-primary/5" : "border-border/40 bg-card/60 backdrop-blur-sm"}
          hover:border-primary/40 hover:bg-card/90 hover:shadow-lg hover:shadow-primary/5`}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        <div className="w-11 h-11 rounded-xl bg-muted/50 border border-border/50 flex items-center justify-center shrink-0 overflow-hidden transition-transform duration-300 group-hover:scale-105">
          {site.icon_url ? (
            <img src={site.icon_url} alt={site.name} className="w-full h-full object-cover rounded-xl" />
          ) : (
            <Globe size={20} className="text-muted-foreground" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-sm">{site.name}</h3>
            {category && (
              <span className="text-[10px] px-2 py-0.5 rounded-md bg-muted/60 text-muted-foreground hidden sm:inline">
                {category.emoji} {category.name}
              </span>
            )}
            <span className="w-2 h-2 rounded-full bg-emerald-400" style={{ boxShadow: '0 0 6px hsl(145 60% 50% / 0.5)' }} />
          </div>
          {site.description && (
            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{site.description}</p>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button onClick={(e) => { e.stopPropagation(); onTogglePin(); }}
            className={`p-1.5 rounded-lg transition-all ${isPinned ? "text-primary" : "text-muted-foreground/40 sm:opacity-0 sm:group-hover:opacity-100"}`}>
            <Pin size={14} className={isPinned ? "fill-current" : ""} />
          </button>
          <button onClick={(e) => { e.stopPropagation(); onToggleFavorite(); }}
            className={`p-1.5 rounded-lg transition-all ${isFavorite ? "text-yellow-500" : "text-muted-foreground/40 sm:opacity-0 sm:group-hover:opacity-100"}`}>
            <Star size={14} className={isFavorite ? "fill-current" : ""} />
          </button>
          <div className="relative" ref={pickerRef}>
            <button onClick={handleOpenClick} className="ml-1 bg-primary hover:bg-primary/90 text-primary-foreground font-medium px-4 py-1.5 rounded-lg text-xs transition-all hover:shadow-md hover:shadow-primary/20">
              <ExternalLink size={13} />
            </button>
            {showUrlPicker && <UrlPickerDropdown site={site} extraUrls={extraUrls} onOpen={onOpen} onOpenUrl={onOpenUrl} setShowUrlPicker={setShowUrlPicker} />}
          </div>
        </div>
      </div>
    );
  }

  // Generate a vibrant background color from category or site name
  const getCardColor = () => {
    if (category?.color) return category.color;
    const colors = [
      'linear-gradient(160deg, #4a7c59 0%, #2d5a3f 100%)',
      'linear-gradient(160deg, #7c4a9e 0%, #5a2d7c 100%)',
      'linear-gradient(160deg, #9e7c4a 0%, #7c5a2d 100%)',
      'linear-gradient(160deg, #4a6b9e 0%, #2d4a7c 100%)',
      'linear-gradient(160deg, #9e4a6b 0%, #7c2d4a 100%)',
      'linear-gradient(160deg, #4a9e7c 0%, #2d7c5a 100%)',
      'linear-gradient(160deg, #6b9e4a 0%, #4a7c2d 100%)',
      'linear-gradient(160deg, #9e4a9e 0%, #7c2d7c 100%)',
    ];
    const hash = site.name.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
    return colors[hash % colors.length];
  };

  const cardColor = getCardColor();
  const isGradient = cardColor.startsWith('linear-gradient');

  return (
    <div
      ref={cardRef}
      className={`group relative rounded-2xl overflow-hidden cursor-pointer flex flex-col
        ${isPinned ? "ring-2 ring-primary/40" : ""}`}
      style={{
        background: 'hsl(var(--card))',
        border: '1px solid hsl(var(--border) / 0.3)',
        transition: 'transform 0.2s cubic-bezier(0.22,1,0.36,1), box-shadow 0.4s ease',
        transformStyle: 'preserve-3d',
        willChange: 'transform',
        boxShadow: isHovered
          ? '0 20px 40px -12px hsl(0 0% 0% / 0.5), 0 0 0 1px hsl(var(--border) / 0.3)'
          : '0 4px 20px -8px hsl(0 0% 0% / 0.4)',
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      {/* Actions - pin/fav */}
      <div className="absolute top-3 right-3 flex items-center gap-1 z-10">
        <button
          onClick={(e) => { e.stopPropagation(); onTogglePin(); }}
          className={`p-1.5 rounded-lg backdrop-blur-md transition-all duration-200 ${isPinned ? "text-white bg-white/20 border border-white/30" : "text-white/40 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-white/20 hover:text-white border border-transparent"}`}
        >
          <Pin size={13} className={isPinned ? "fill-current" : ""} />
        </button>
        <button
          onClick={(e) => { e.stopPropagation(); onToggleFavorite(); }}
          className={`p-1.5 rounded-lg backdrop-blur-md transition-all duration-200 ${isFavorite ? "text-yellow-400 bg-yellow-400/15 border border-yellow-400/30" : "text-white/40 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-white/20 hover:text-white border border-transparent"}`}
        >
          <Star size={13} className={isFavorite ? "fill-current" : ""} />
        </button>
      </div>

      {/* Online indicator */}
      <div className="absolute top-3 left-3 z-10">
        <span className="relative flex items-center justify-center">
          <span className="w-[8px] h-[8px] rounded-full bg-emerald-400 block" style={{ boxShadow: '0 0 10px hsl(145 60% 50% / 0.8)' }} />
          <span className="absolute w-[8px] h-[8px] rounded-full bg-emerald-400 animate-ping opacity-30" />
        </span>
      </div>

      {/* Large colored background area with centered logo */}
      <div
        className="relative w-full flex items-center justify-center overflow-hidden"
        style={{
          background: isGradient ? cardColor : cardColor,
          aspectRatio: '16/10',
          minHeight: '140px',
        }}
      >
        {/* Subtle pattern overlay */}
        <div className="absolute inset-0 opacity-[0.04]"
          style={{ backgroundImage: 'url("data:image/svg+xml,%3Csvg viewBox=\'0 0 256 256\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cfilter id=\'n\'%3E%3CfeTurbulence type=\'fractalNoise\' baseFrequency=\'0.9\' numOctaves=\'4\' stitchTiles=\'stitch\'/%3E%3C/filter%3E%3Crect width=\'256\' height=\'256\' filter=\'url(%23n)\' opacity=\'0.5\'/%3E%3C/svg%3E")' }}
        />

        {/* Logo/Icon centered */}
        <div
          className="relative z-[1] transition-transform duration-300"
          style={{ transform: isHovered ? 'scale(1.1)' : 'scale(1)' }}
        >
          {site.icon_url ? (
            <img
              src={site.icon_url}
              alt={site.name}
              className="w-20 h-20 object-contain drop-shadow-lg"
              style={{ filter: 'drop-shadow(0 4px 12px rgba(0,0,0,0.3))' }}
            />
          ) : (
            <div className="w-20 h-20 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/20 flex items-center justify-center">
              <Globe size={36} className="text-white/80" />
            </div>
          )}
        </div>
      </div>

      {/* Content area */}
      <div className="p-4 flex flex-col flex-1">
        <h3 className="font-bold text-sm tracking-tight text-foreground uppercase mb-0.5">{site.name}</h3>
        {site.description && (
          <p className="text-[11px] text-muted-foreground line-clamp-2 mb-3 leading-relaxed">{site.description}</p>
        )}
        {!site.description && <div className="mb-3" />}

        {/* Category badge */}
        {category && (
          <div className="mb-3">
            <span className="text-[9px] uppercase tracking-wider px-2 py-[3px] rounded-md font-semibold"
              style={{
                background: 'hsl(var(--muted) / 0.5)',
                color: 'hsl(var(--muted-foreground))',
                border: '1px solid hsl(var(--border) / 0.2)',
              }}>
              {category.emoji} {category.name}
            </span>
          </div>
        )}

        {/* Spacer */}
        <div className="flex-1" />

        {/* Footer with open button */}
        <div className="flex flex-col gap-2">
          <div className="relative" ref={pickerRef}>
            <button
              onClick={handleOpenClick}
              className="w-full relative overflow-hidden text-primary-foreground font-bold px-4 py-2.5 rounded-xl text-[11px] tracking-wider transition-all duration-300 flex items-center justify-center gap-2 active:scale-95 uppercase"
              style={{
                background: isHovered
                  ? 'linear-gradient(135deg, hsl(0 72% 55%), hsl(355 80% 42%))'
                  : 'linear-gradient(135deg, hsl(0 72% 51%), hsl(355 80% 38%))',
                boxShadow: isHovered
                  ? '0 6px 24px hsl(0 72% 51% / 0.45), inset 0 1px 0 hsl(0 0% 100% / 0.1)'
                  : '0 2px 12px hsl(0 72% 51% / 0.3), inset 0 1px 0 hsl(0 0% 100% / 0.05)',
              }}
            >
              <ExternalLink size={13} />
              {t("tools.open") || "INICIAR AGORA"}
              {hasMultipleUrls && <ChevronDown size={10} className={`transition-transform duration-200 ${showUrlPicker ? "rotate-180" : ""}`} />}
            </button>
            {showUrlPicker && <UrlPickerDropdown site={site} extraUrls={extraUrls} onOpen={onOpen} onOpenUrl={onOpenUrl} setShowUrlPicker={setShowUrlPicker} />}
          </div>

          {/* Status indicators */}
          <div className="flex items-center gap-2 justify-center flex-wrap">
            {site.credential_type === "email_password" && (
              <span className="text-[9px] text-muted-foreground/70 flex items-center gap-1 font-medium">
                <AlertTriangle size={9} className="text-accent/70" />
                {t("tools.protected")}
              </span>
            )}
            {site.credential_type === "cookies" && (
              <span className="text-[9px] text-muted-foreground/70 font-medium">{t("tools.auto_cookie")}</span>
            )}
            {site.proxy_enabled && (
              <span className="text-[9px] flex items-center gap-1 font-bold tracking-wider uppercase"
                style={{ color: 'hsl(0 72% 51% / 0.8)' }}>
                <Globe size={9} /> Proxy
              </span>
            )}
            {hasMultipleUrls && (
              <span className="text-[9px] text-muted-foreground/60 font-medium">
                📑 {extraUrls.length + 1} urls
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function UrlPickerDropdown({ site, extraUrls, onOpen, onOpenUrl, setShowUrlPicker }: {
  site: Site;
  extraUrls: ExtraUrl[];
  onOpen: (site: Site) => void;
  onOpenUrl: (url: string) => void;
  setShowUrlPicker: (v: boolean) => void;
}) {
  return (
    <div className="absolute right-0 bottom-full mb-2 w-56 sm:w-64 rounded-xl shadow-2xl z-50 overflow-hidden"
      style={{
        background: 'linear-gradient(160deg, hsl(var(--card) / 0.98), hsl(0 0% 6% / 0.98))',
        backdropFilter: 'blur(24px)',
        border: '1px solid hsl(var(--border) / 0.4)',
        boxShadow: '0 20px 60px hsl(0 0% 0% / 0.5), 0 0 0 1px hsl(var(--border) / 0.1)',
      }}>
      <p className="text-[10px] text-muted-foreground px-3 pt-2.5 pb-1 font-semibold uppercase tracking-wider">
        Escolha uma aba
      </p>
      <button
        onClick={() => { onOpen(site); setShowUrlPicker(false); }}
        className="w-full text-left px-3 py-2.5 text-sm hover:bg-primary/10 transition-colors flex items-center gap-2.5 border-b border-border/20"
      >
        <Globe size={14} className="text-primary shrink-0" />
        <div className="min-w-0">
          <div className="font-medium text-foreground truncate text-xs">Principal</div>
          <div className="text-[10px] text-muted-foreground truncate">{site.url}</div>
        </div>
      </button>
      {extraUrls.map((extra, i) => (
        <button
          key={i}
          onClick={() => { onOpenUrl(extra.url); setShowUrlPicker(false); }}
          className="w-full text-left px-3 py-2.5 text-sm hover:bg-primary/10 transition-colors flex items-center gap-2.5 border-b border-border/20 last:border-0"
        >
          <ExternalLink size={14} className="text-muted-foreground shrink-0" />
          <div className="min-w-0">
            <div className="font-medium text-foreground truncate text-xs">{extra.name}</div>
            <div className="text-[10px] text-muted-foreground truncate">{extra.url}</div>
          </div>
        </button>
      ))}
    </div>
  );
}
