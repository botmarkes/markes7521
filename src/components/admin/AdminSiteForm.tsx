import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Save, X, Key, Cookie, Eye, EyeOff, Globe, Plus, Trash2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";

interface ExtraUrl {
  name: string;
  url: string;
}

interface Site {
  id?: string;
  name?: string;
  description?: string | null;
  url?: string;
  icon_url?: string | null;
  category_id?: string | null;
  credential_type?: string;
  credential_email?: string | null;
  credential_password?: string | null;
  credential_cookies?: string | null;
  is_active?: boolean;
  proxy_enabled?: boolean;
  proxy_type?: string | null;
  proxy_host?: string | null;
  proxy_port?: string | null;
  proxy_account?: string | null;
  proxy_password?: string | null;
  extra_urls?: ExtraUrl[] | null;
}

interface Category {
  id: string;
  name: string;
  emoji: string | null;
}

interface Props {
  site: Partial<Site>;
  categories: Category[];
  onSave: (site: Partial<Site>) => void;
  onCancel: () => void;
}

export default function AdminSiteForm({ site, categories, onSave, onCancel }: Props) {
  const [form, setForm] = useState<Partial<Site>>({
    ...site,
    extra_urls: Array.isArray(site.extra_urls) ? site.extra_urls : [],
  });
  const [showEmail, setShowEmail] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const update = (field: string, value: any) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const extraUrls: ExtraUrl[] = Array.isArray(form.extra_urls) ? form.extra_urls : [];

  const addExtraUrl = () => {
    update("extra_urls", [...extraUrls, { name: "", url: "" }]);
  };

  const removeExtraUrl = (index: number) => {
    update("extra_urls", extraUrls.filter((_, i) => i !== index));
  };

  const updateExtraUrl = (index: number, field: "name" | "url", value: string) => {
    const updated = extraUrls.map((item, i) => i === index ? { ...item, [field]: value } : item);
    update("extra_urls", updated);
  };

  return (
    <div className="card-tool p-6 mb-6">
      <div className="flex justify-between items-center mb-4">
        <h3 className="font-bold text-lg">{form.id ? "✏️ Editar Site" : "➕ Novo Site"}</h3>
        <button onClick={onCancel} className="text-muted-foreground hover:text-foreground">
          <X size={20} />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Nome */}
        <div>
          <label className="text-sm text-muted-foreground block mb-1">Nome do Site *</label>
          <Input
            value={form.name || ""}
            onChange={(e) => update("name", e.target.value)}
            placeholder="Ex: AdHeart Pro"
            className="bg-muted border-border"
          />
        </div>

        {/* URL */}
        <div>
          <label className="text-sm text-muted-foreground block mb-1">URL Principal *</label>
          <Input
            value={form.url || ""}
            onChange={(e) => update("url", e.target.value)}
            placeholder="https://..."
            className="bg-muted border-border"
          />
        </div>

        {/* Descrição */}
        <div>
          <label className="text-sm text-muted-foreground block mb-1">Descrição</label>
          <Input
            value={form.description || ""}
            onChange={(e) => update("description", e.target.value)}
            placeholder="Ex: 📊 IA DE IMAGEM E VÍDEO REALISTA"
            className="bg-muted border-border"
          />
        </div>

        {/* URL do Ícone */}
        <div>
          <label className="text-sm text-muted-foreground block mb-1">URL do Ícone</label>
          <Input
            value={form.icon_url || ""}
            onChange={(e) => update("icon_url", e.target.value)}
            placeholder="https://..."
            className="bg-muted border-border"
          />
        </div>

        {/* Categoria */}
        <div>
          <label className="text-sm text-muted-foreground block mb-1">Categoria</label>
          <select
            value={form.category_id || ""}
            onChange={(e) => update("category_id", e.target.value || null)}
            className="w-full bg-muted border border-border rounded-lg px-3 py-2 text-foreground"
          >
            <option value="">Sem categoria</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.emoji} {c.name}
              </option>
            ))}
          </select>
        </div>

        {/* Tipo de Credencial */}
        <div>
          <label className="text-sm text-muted-foreground block mb-1">Tipo de Credencial</label>
          <select
            value={form.credential_type || "cookies"}
            onChange={(e) => update("credential_type", e.target.value)}
            className="w-full bg-muted border border-border rounded-lg px-3 py-2 text-foreground"
          >
            <option value="cookies">🍪 Cookies (Ativação Automática)</option>
            <option value="email_password">🔑 Email e Senha (Login Automático)</option>
            <option value="both">🍪🔑 Cookies + Email/Senha</option>
          </select>
        </div>

        {/* Email/Password fields */}
        {(form.credential_type === "email_password" || form.credential_type === "both") && (
          <>
            <div>
              <label className="text-sm text-muted-foreground block mb-1">
                <Key size={14} className="inline mr-1" /> Email da Credencial
              </label>
              <div className="relative">
                <Input
                  type={showEmail ? "text" : "password"}
                  value={form.credential_email || ""}
                  onChange={(e) => update("credential_email", e.target.value)}
                  placeholder="email@exemplo.com"
                  className="bg-muted border-border pr-10"
                  autoComplete="off"
                  data-lpignore="true"
                  data-form-type="other"
                />
                <button
                  type="button"
                  onClick={() => setShowEmail(!showEmail)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showEmail ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <p className="text-[10px] text-muted-foreground mt-1">
                ⚠️ Clientes NÃO conseguem ver este email
              </p>
            </div>
            <div>
              <label className="text-sm text-muted-foreground block mb-1">
                <Key size={14} className="inline mr-1" /> Senha da Credencial
              </label>
              <div className="relative">
                <Input
                  type={showPassword ? "text" : "password"}
                  value={form.credential_password || ""}
                  onChange={(e) => update("credential_password", e.target.value)}
                  placeholder="••••••••"
                  className="bg-muted border-border pr-10"
                  autoComplete="new-password"
                  data-lpignore="true"
                  data-form-type="other"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <p className="text-[10px] text-muted-foreground mt-1">
                ⚠️ Clientes NÃO conseguem ver esta senha
              </p>
            </div>
          </>
        )}

        {/* Cookies field */}
        {(form.credential_type === "cookies" || form.credential_type === "both") && (
          <div className="md:col-span-2">
            <label className="text-sm text-muted-foreground block mb-1">
              <Cookie size={14} className="inline mr-1" /> Cookies (JSON)
            </label>
            <textarea
              value={form.credential_cookies || ""}
              onChange={(e) => update("credential_cookies", e.target.value)}
              rows={4}
              placeholder='[{"name":"session","value":"abc123","domain":".example.com"}]'
              className="w-full bg-muted border border-border rounded-lg px-3 py-2 text-foreground text-sm font-mono resize-y"
            />
            <p className="text-[10px] text-muted-foreground mt-1">
              🍪 Cookies serão copiados automaticamente para o cliente ao clicar em "Abrir"
            </p>
          </div>
        )}

        {/* Extra URLs (Tabs) */}
        <div className="md:col-span-2">
          <div className="flex items-center justify-between mb-2">
            <label className="text-sm text-muted-foreground font-medium">
              📑 Abas Extras (URLs adicionais)
            </label>
            <Button type="button" variant="outline" size="sm" onClick={addExtraUrl} className="h-7 text-xs gap-1">
              <Plus size={12} /> Adicionar Aba
            </Button>
          </div>
          {extraUrls.length === 0 ? (
            <p className="text-[11px] text-muted-foreground">
              Nenhuma aba extra. Clique em "Adicionar Aba" para criar opções adicionais de URL.
            </p>
          ) : (
            <div className="space-y-2">
              {extraUrls.map((item, index) => (
                <div key={index} className="flex items-center gap-2 bg-muted/40 border border-border rounded-lg p-2">
                  <Input
                    value={item.name}
                    onChange={(e) => updateExtraUrl(index, "name", e.target.value)}
                    placeholder="Nome da aba (ex: Painel Admin)"
                    className="bg-muted border-border flex-[1]"
                  />
                  <Input
                    value={item.url}
                    onChange={(e) => updateExtraUrl(index, "url", e.target.value)}
                    placeholder="https://..."
                    className="bg-muted border-border flex-[2]"
                  />
                  <button
                    type="button"
                    onClick={() => removeExtraUrl(index)}
                    className="p-2 text-muted-foreground hover:text-destructive transition-colors shrink-0"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
          <p className="text-[10px] text-muted-foreground mt-1">
            📌 Se houver abas extras, o cliente verá um seletor para escolher qual URL abrir.
          </p>
        </div>

        {/* Status toggle */}
        <div className="flex items-center gap-3">
          <label className="text-sm text-muted-foreground">Ativo</label>
          <Switch
            checked={form.is_active ?? true}
            onCheckedChange={(checked) => update("is_active", checked)}
          />
        </div>

        {/* Proxy toggle */}
        <div className="flex items-center gap-3">
          <label className="text-sm text-muted-foreground">
            <Globe size={14} className="inline mr-1" /> Proxy
          </label>
          <Switch
            checked={form.proxy_enabled ?? false}
            onCheckedChange={(checked) => update("proxy_enabled", checked)}
          />
        </div>

        {/* Proxy fields */}
        {form.proxy_enabled && (
          <>
            <div>
              <label className="text-sm text-muted-foreground block mb-1">Proxy Type</label>
              <select
                value={form.proxy_type || "socks5"}
                onChange={(e) => update("proxy_type", e.target.value)}
                className="w-full bg-muted border border-border rounded-lg px-3 py-2 text-foreground"
              >
                <option value="socks5">SOCKS5</option>
                <option value="socks4">SOCKS4</option>
                <option value="http">HTTP</option>
                <option value="https">HTTPS</option>
              </select>
            </div>
            <div>
              <label className="text-sm text-muted-foreground block mb-1">Proxy Host</label>
              <Input
                value={form.proxy_host || ""}
                onChange={(e) => update("proxy_host", e.target.value)}
                placeholder="156.242.92.180"
                className="bg-muted border-border"
              />
            </div>
            <div>
              <label className="text-sm text-muted-foreground block mb-1">Proxy Port</label>
              <Input
                value={form.proxy_port || ""}
                onChange={(e) => update("proxy_port", e.target.value)}
                placeholder="45001"
                className="bg-muted border-border"
              />
            </div>
            <div>
              <label className="text-sm text-muted-foreground block mb-1">Account (Usuário)</label>
              <Input
                value={form.proxy_account || ""}
                onChange={(e) => update("proxy_account", e.target.value)}
                placeholder="user123"
                className="bg-muted border-border"
              />
            </div>
            <div>
              <label className="text-sm text-muted-foreground block mb-1">Password (Senha)</label>
              <Input
                value={form.proxy_password || ""}
                onChange={(e) => update("proxy_password", e.target.value)}
                placeholder="••••••••"
                className="bg-muted border-border"
              />
            </div>
          </>
        )}
      </div>

      <div className="flex gap-2 mt-6">
        <Button onClick={() => onSave(form)} className="btn-open">
          <Save size={16} className="mr-2" /> Salvar Site
        </Button>
        <Button variant="outline" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
