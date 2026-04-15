import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Save } from "lucide-react";

export default function SettingsPage() {
  const { user, profile } = useAuth();
  const { t } = useLanguage();
  const [fullName, setFullName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name);
      setWhatsapp(profile.whatsapp || "");
    }
  }, [profile]);

  const handleSaveProfile = async () => {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: fullName, whatsapp })
      .eq("user_id", user.id);
    setSaving(false);
    if (error) {
      toast.error(t("settings.profile_error"));
    } else {
      toast.success(t("settings.profile_success"));
    }
  };

  const handleChangePassword = async () => {
    if (newPassword !== confirmPassword) {
      toast.error(t("settings.pass_mismatch"));
      return;
    }
    if (newPassword.length < 6) {
      toast.error(t("settings.pass_short"));
      return;
    }
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setSaving(false);
    if (error) {
      toast.error(t("settings.pass_error"));
    } else {
      toast.success(t("settings.pass_success"));
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    }
  };

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <span className="text-2xl">⚙️</span>
        <h1 className="text-2xl font-bold">{t("settings.title")}</h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card-tool p-6">
          <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
            {t("settings.profile")}
          </h2>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-muted-foreground mb-1 block">
                {t("settings.full_name")}
              </label>
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} className="bg-muted border-border" />
            </div>
            <div>
              <label className="text-sm font-medium text-muted-foreground mb-1 block">
                {t("settings.email")}
              </label>
              <Input value={profile?.email || ""} disabled className="bg-muted border-border opacity-60" />
              <p className="text-xs text-accent mt-1">{t("settings.email_hint")}</p>
            </div>
            <div>
              <label className="text-sm font-medium text-muted-foreground mb-1 block">
                {t("settings.whatsapp")}
              </label>
              <Input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="+55..." className="bg-muted border-border" />
            </div>
            <Button onClick={handleSaveProfile} disabled={saving} className="btn-open">
              <Save size={16} className="mr-2" /> {t("settings.save")}
            </Button>
          </div>
        </div>

        <div className="card-tool p-6">
          <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
            {t("settings.password")}
          </h2>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-muted-foreground mb-1 block">{t("settings.current_pass")}</label>
              <Input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="••••••••" className="bg-muted border-border" />
            </div>
            <div>
              <label className="text-sm font-medium text-muted-foreground mb-1 block">{t("settings.new_pass")}</label>
              <Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="••••••••" className="bg-muted border-border" />
            </div>
            <div>
              <label className="text-sm font-medium text-muted-foreground mb-1 block">{t("settings.confirm_pass")}</label>
              <Input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="••••••••" className="bg-muted border-border" />
            </div>
            <Button onClick={handleChangePassword} disabled={saving} className="btn-open">
              <Save size={16} className="mr-2" /> {t("settings.change_pass")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
