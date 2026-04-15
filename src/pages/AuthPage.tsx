import { useState, useEffect, useCallback } from "react";
import { Navigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Eye, EyeOff, LogIn, UserPlus } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import LoginScene from "@/components/LoginScene";
import SplashVideo from "@/components/SplashVideo";
import logo from "@/assets/logo.png";

export default function AuthPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [showSplash, setShowSplash] = useState(() => {
    // Show splash only once per app session
    if (sessionStorage.getItem("cb_splash_shown")) return false;
    return true;
  });
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState(() => localStorage.getItem("cb_saved_email") || "");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => localStorage.getItem("cb_remember") === "true");
  const [loading, setLoading] = useState(false);

  const handleSplashFinished = useCallback(() => {
    sessionStorage.setItem("cb_splash_shown", "true");
    setShowSplash(false);
  }, []);

  if (user) return <Navigate to="/" replace />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        if (rememberMe) localStorage.setItem("cb_saved_email", email);
        else localStorage.removeItem("cb_saved_email");
        toast.success("Seja bem-vindo(a) à Creative Box.ai! 🚀");
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName, whatsapp } },
        });
        if (error) throw error;
        toast.success(t("auth.signup_success"));
      }
    } catch (err: any) {
      toast.error(err.message || t("auth.error"));
    } finally {
      setLoading(false);
    }
  };

  if (showSplash) {
    return <SplashVideo onFinished={handleSplashFinished} />;
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
      <LoginScene />
      <div className="w-full max-w-md relative z-10">
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-3 mb-2">
            <img src={logo} alt="Creative Box" className="w-10 h-10 rounded-lg" />
            <h1 className="text-3xl font-bold text-foreground">
              Creative <span className="text-primary">Box</span>
            </h1>
          </div>
          <p className="text-muted-foreground">
            {isLogin ? t("auth.login") : t("auth.signup")}
          </p>
        </div>

        <div className="p-6 rounded-2xl bg-card border border-border shadow-lg">
          <form onSubmit={handleSubmit} className="space-y-4">
            {!isLogin && (
              <>
                <div>
                  <label className="text-sm font-medium text-muted-foreground mb-1 block">{t("auth.full_name")}</label>
                  <Input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder={t("auth.full_name")} required={!isLogin} className="bg-muted border-border" />
                </div>
                <div>
                  <label className="text-sm font-medium text-muted-foreground mb-1 block">WhatsApp</label>
                  <Input type="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="(69) 99306-0380" required={!isLogin} className="bg-muted border-border" />
                </div>
              </>
            )}
            <div>
              <label className="text-sm font-medium text-muted-foreground mb-1 block">{t("auth.email")}</label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="seu@email.com" required className="bg-muted border-border" />
            </div>
            <div>
              <label className="text-sm font-medium text-muted-foreground mb-1 block">{t("auth.password")}</label>
              <div className="relative">
                <Input type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" required className="bg-muted border-border pr-10" />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            {isLogin && (
              <label className="flex items-center gap-2 cursor-pointer">
                <Checkbox
                  checked={rememberMe}
                  onCheckedChange={(checked) => {
                    const val = checked === true;
                    setRememberMe(val);
                    localStorage.setItem("cb_remember", String(val));
                    if (val && email) localStorage.setItem("cb_saved_email", email);
                    if (!val) localStorage.removeItem("cb_saved_email");
                  }}
                />
                <span className="text-sm text-muted-foreground">Lembrar meu e-mail</span>
              </label>
            )}
            <Button type="submit" disabled={loading} className="w-full">
              {loading ? t("auth.loading") : isLogin ? (
                <span className="flex items-center gap-2"><LogIn size={18} /> {t("auth.submit_login")}</span>
              ) : (
                <span className="flex items-center gap-2"><UserPlus size={18} /> {t("auth.submit_signup")}</span>
              )}
            </Button>
          </form>
          <div className="mt-4 text-center">
            <button onClick={() => setIsLogin(!isLogin)} className="text-sm text-primary hover:underline">
              {isLogin ? t("auth.no_account") : t("auth.has_account")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
