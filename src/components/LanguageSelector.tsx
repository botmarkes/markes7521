import { useState } from "react";
import { useLanguage, LANG_INFO, type Language } from "@/contexts/LanguageContext";
import { ChevronDown } from "lucide-react";

export default function LanguageSelector({ collapsed = false }: { collapsed?: boolean }) {
  const { language, setLanguage } = useLanguage();
  const [open, setOpen] = useState(false);

  const languages: Language[] = ["pt", "en", "es"];

  if (collapsed) {
    return (
      <div className="relative">
        <button
          onClick={() => setOpen(!open)}
          className="sidebar-item sidebar-item-inactive w-full justify-center"
        >
          <span className="text-xs font-bold">{LANG_INFO[language].flag}</span>
        </button>
        {open && (
          <div className="absolute left-full bottom-0 ml-2 bg-card border border-border rounded-lg shadow-xl py-1 z-50 min-w-[140px]">
            {languages.map((lang) => (
              <button
                key={lang}
                onClick={() => { setLanguage(lang); setOpen(false); }}
                className={`w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted transition-colors ${
                  language === lang ? "bg-primary/20 text-primary" : "text-foreground"
                }`}
              >
                <span className="text-xs font-bold w-6">{LANG_INFO[lang].flag}</span>
                <span>{LANG_INFO[lang].label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="sidebar-item sidebar-item-inactive w-full"
      >
        <span className="text-xs font-bold">{LANG_INFO[language].flag}</span>
        <span className="flex-1 text-left">{LANG_INFO[language].label}</span>
        <ChevronDown size={14} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="absolute left-0 bottom-full mb-1 w-full bg-card border border-border rounded-lg shadow-xl py-1 z-50">
          {languages.map((lang) => (
            <button
              key={lang}
              onClick={() => { setLanguage(lang); setOpen(false); }}
              className={`w-full flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-muted transition-colors ${
                language === lang ? "bg-primary/20 text-primary" : "text-foreground"
              }`}
            >
              <span className="text-xs font-bold w-6">{LANG_INFO[lang].flag}</span>
              <span>{LANG_INFO[lang].label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
