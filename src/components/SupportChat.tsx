import { useState } from "react";
import { MessageCircle, X, ExternalLink, Phone } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

const WHATSAPP_NUMBER = "5569993060380";
const SALES_URL = "https://boxcreative.meloja.com.br/";

export default function SupportChat() {
  const { t } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [selectedFaq, setSelectedFaq] = useState<number | null>(null);

  const faqItems = [
    { question: t("support.faq1_q"), answer: t("support.faq1_a") },
    { question: t("support.faq2_q"), answer: t("support.faq2_a") },
    { question: t("support.faq3_q"), answer: t("support.faq3_a") },
    { question: t("support.faq4_q"), answer: t("support.faq4_a") },
    { question: t("support.faq5_q"), answer: t("support.faq5_a") },
  ];

  const openWhatsApp = () => {
    // Use direct URL that doesn't go through api.whatsapp.com
    const url = `https://web.whatsapp.com/send?phone=${WHATSAPP_NUMBER}&text=${encodeURIComponent("Olá! Preciso de suporte com o Creative Box.")}`;
    const mobileUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("Olá! Preciso de suporte com o Creative Box.")}`;
    
    // Detect if mobile
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    window.open(isMobile ? mobileUrl : url, "_blank", "noopener,noreferrer");
  };

  const openStore = () => {
    window.open(SALES_URL, "_blank", "noopener,noreferrer");
  };

  return (
    <>
      {isOpen && (
        <div className="fixed bottom-20 right-4 z-50 w-80 max-h-[70vh] bg-card border border-border rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom-4 duration-300">
          {/* Header */}
          <div className="bg-primary p-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageCircle size={20} className="text-primary-foreground" />
              <div>
                <h3 className="font-bold text-sm text-primary-foreground">{t("support.title")}</h3>
                <p className="text-[10px] text-primary-foreground/70">{t("support.subtitle")}</p>
              </div>
            </div>
            <button onClick={() => { setIsOpen(false); setSelectedFaq(null); }} className="text-primary-foreground/70 hover:text-primary-foreground">
              <X size={18} />
            </button>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {selectedFaq !== null ? (
              <div className="space-y-3">
                <button onClick={() => setSelectedFaq(null)} className="text-xs text-primary hover:underline">
                  {t("support.back")}
                </button>
                <div className="bg-muted rounded-xl p-3">
                  <p className="text-sm font-semibold mb-2">{faqItems[selectedFaq].question}</p>
                  <p className="text-sm text-muted-foreground leading-relaxed">{faqItems[selectedFaq].answer}</p>
                </div>
                <p className="text-xs text-muted-foreground text-center mt-2">{t("support.not_resolved")}</p>
              </div>
            ) : (
              <>
                <div className="bg-muted rounded-xl p-3">
                  <p className="text-sm text-muted-foreground">{t("support.greeting")}</p>
                </div>
                {faqItems.map((faq, i) => (
                  <button
                    key={i}
                    onClick={() => setSelectedFaq(i)}
                    className="w-full text-left bg-muted/50 hover:bg-muted border border-border rounded-xl p-3 text-sm transition-colors"
                  >
                    {faq.question}
                  </button>
                ))}
              </>
            )}
          </div>

          {/* Footer */}
          <div className="p-3 border-t border-border space-y-2">
            <button
              onClick={openWhatsApp}
              className="w-full flex items-center justify-center gap-2 bg-green-600 hover:bg-green-700 text-primary-foreground font-semibold py-2.5 rounded-lg text-sm transition-colors"
            >
              <Phone size={16} />
              {t("support.whatsapp")}
            </button>
            <button
              onClick={openStore}
              className="w-full flex items-center justify-center gap-2 bg-muted hover:bg-muted/80 text-foreground font-medium py-2 rounded-lg text-xs transition-colors"
            >
              <ExternalLink size={14} />
              {t("support.store")}
            </button>
          </div>
        </div>
      )}

      <button
        onClick={() => setIsOpen(!isOpen)}
        className="fixed bottom-4 right-4 z-50 w-14 h-14 bg-primary hover:bg-primary/90 text-primary-foreground rounded-full shadow-lg flex items-center justify-center transition-all duration-200 hover:scale-105"
        style={{ boxShadow: "var(--shadow-glow)" }}
      >
        {isOpen ? <X size={24} /> : <MessageCircle size={24} />}
      </button>
    </>
  );
}
