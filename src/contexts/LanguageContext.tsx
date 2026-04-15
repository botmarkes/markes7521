import { createContext, useContext, useState, ReactNode } from "react";

export type Language = "pt" | "en" | "es";

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string) => string;
}

const translations: Record<Language, Record<string, string>> = {
  pt: {
    // Sidebar
    "sidebar.tools": "Ferramentas",
    "sidebar.settings": "Configurações",
    "sidebar.admin": "Admin",
    "sidebar.collapse": "Recolher",
    "sidebar.logout": "Sair",
    // Tools page
    "tools.title": "Ferramentas",
    "tools.search": "Buscar ferramentas...",
    "tools.all": "Todos",
    "tools.none": "Nenhuma ferramenta encontrada",
    "tools.none_hint": "Tente ajustar seus filtros",
    "tools.open": "▶ Abrir",
    "tools.active": "Ativo",
    "tools.protected": "Login protegido",
    "tools.auto_cookie": "🍪 Auto-cookie",
    "tools.cookies_copied": "Cookies copiados! Cole na extensão de cookies do navegador.",
    "tools.cookies_error": "Não foi possível copiar os cookies.",
    // Settings
    "settings.title": "Configurações",
    "settings.profile": "👤 Dados do Perfil",
    "settings.full_name": "Nome Completo",
    "settings.email": "Email",
    "settings.email_hint": "O email não pode ser alterado",
    "settings.whatsapp": "WhatsApp",
    "settings.save": "Salvar",
    "settings.password": "🔒 Alterar Senha",
    "settings.current_pass": "Senha Atual",
    "settings.new_pass": "Nova Senha",
    "settings.confirm_pass": "Confirmar Nova Senha",
    "settings.change_pass": "Alterar Senha",
    "settings.pass_mismatch": "As senhas não coincidem",
    "settings.pass_short": "A senha deve ter pelo menos 6 caracteres",
    "settings.pass_success": "Senha alterada com sucesso!",
    "settings.pass_error": "Erro ao alterar senha",
    "settings.profile_success": "Perfil atualizado!",
    "settings.profile_error": "Erro ao salvar perfil",
    // Auth
    "auth.login": "Acesse sua conta",
    "auth.signup": "Crie sua conta",
    "auth.email": "Email",
    "auth.password": "Senha",
    "auth.full_name": "Nome Completo",
    "auth.submit_login": "Entrar",
    "auth.submit_signup": "Criar Conta",
    "auth.loading": "Carregando...",
    "auth.no_account": "Não tem conta? Cadastre-se",
    "auth.has_account": "Já tem conta? Faça login",
    "auth.login_success": "Login realizado com sucesso!",
    "auth.signup_success": "Conta criada! Verifique seu email.",
    "auth.error": "Erro ao autenticar",
    // Support chat
    "support.title": "Suporte Creative Box",
    "support.subtitle": "Tire suas dúvidas",
    "support.greeting": "👋 Olá! Selecione uma dúvida ou fale direto com nosso suporte.",
    "support.back": "← Voltar às perguntas",
    "support.not_resolved": "Não resolveu? Fale com a gente 👇",
    "support.whatsapp": "Falar no WhatsApp",
    "support.store": "Visitar nossa loja",
    "support.faq1_q": "Como acessar as ferramentas?",
    "support.faq1_a": "Clique no botão '▶ Abrir' em qualquer ferramenta. Se ela usar cookies, eles serão copiados automaticamente para sua área de transferência.",
    "support.faq2_q": "Como usar os cookies?",
    "support.faq2_a": "Ao clicar em 'Abrir', os cookies são copiados automaticamente. Use uma extensão de cookies no navegador (como Cookie Editor) para importá-los no site.",
    "support.faq3_q": "Não consigo acessar um site, o que faço?",
    "support.faq3_a": "Entre em contato com nosso suporte pelo WhatsApp. Vamos verificar e atualizar as credenciais para você.",
    "support.faq4_q": "Como renovar minha assinatura?",
    "support.faq4_a": "Acesse nossa loja para renovar ou adquirir novos planos.",
    "support.faq5_q": "Posso usar em mais de um dispositivo?",
    "support.faq5_a": "Não. Cada conta permite apenas 1 sessão ativa por vez. Se alguém logar de outro local, a sessão anterior será desconectada.",
    // Language
    "lang.label": "Idioma",
  },
  en: {
    "sidebar.tools": "Tools",
    "sidebar.settings": "Settings",
    "sidebar.admin": "Admin",
    "sidebar.collapse": "Collapse",
    "sidebar.logout": "Logout",
    "tools.title": "Tools",
    "tools.search": "Search tools...",
    "tools.all": "All",
    "tools.none": "No tools found",
    "tools.none_hint": "Try adjusting your filters",
    "tools.open": "▶ Open",
    "tools.active": "Active",
    "tools.protected": "Protected login",
    "tools.auto_cookie": "🍪 Auto-cookie",
    "tools.cookies_copied": "Cookies copied! Paste them in your browser's cookie extension.",
    "tools.cookies_error": "Could not copy cookies.",
    "settings.title": "Settings",
    "settings.profile": "👤 Profile Data",
    "settings.full_name": "Full Name",
    "settings.email": "Email",
    "settings.email_hint": "Email cannot be changed",
    "settings.whatsapp": "WhatsApp",
    "settings.save": "Save",
    "settings.password": "🔒 Change Password",
    "settings.current_pass": "Current Password",
    "settings.new_pass": "New Password",
    "settings.confirm_pass": "Confirm New Password",
    "settings.change_pass": "Change Password",
    "settings.pass_mismatch": "Passwords don't match",
    "settings.pass_short": "Password must be at least 6 characters",
    "settings.pass_success": "Password changed successfully!",
    "settings.pass_error": "Error changing password",
    "settings.profile_success": "Profile updated!",
    "settings.profile_error": "Error saving profile",
    "auth.login": "Sign in to your account",
    "auth.signup": "Create your account",
    "auth.email": "Email",
    "auth.password": "Password",
    "auth.full_name": "Full Name",
    "auth.submit_login": "Sign In",
    "auth.submit_signup": "Create Account",
    "auth.loading": "Loading...",
    "auth.no_account": "Don't have an account? Sign up",
    "auth.has_account": "Already have an account? Sign in",
    "auth.login_success": "Login successful!",
    "auth.signup_success": "Account created! Check your email.",
    "auth.error": "Authentication error",
    "support.title": "Creative Box Support",
    "support.subtitle": "Get help",
    "support.greeting": "👋 Hello! Select a question or talk directly with our support.",
    "support.back": "← Back to questions",
    "support.not_resolved": "Not resolved? Contact us 👇",
    "support.whatsapp": "Chat on WhatsApp",
    "support.store": "Visit our store",
    "support.faq1_q": "How to access the tools?",
    "support.faq1_a": "Click the '▶ Open' button on any tool. If it uses cookies, they will be automatically copied to your clipboard.",
    "support.faq2_q": "How to use cookies?",
    "support.faq2_a": "When you click 'Open', cookies are automatically copied. Use a cookie extension in your browser (like Cookie Editor) to import them.",
    "support.faq3_q": "I can't access a site, what should I do?",
    "support.faq3_a": "Contact our support via WhatsApp. We'll check and update the credentials for you.",
    "support.faq4_q": "How to renew my subscription?",
    "support.faq4_a": "Visit our store to renew or purchase new plans.",
    "support.faq5_q": "Can I use it on more than one device?",
    "support.faq5_a": "No. Each account allows only 1 active session at a time. If someone logs in from another location, the previous session will be disconnected.",
    "lang.label": "Language",
  },
  es: {
    "sidebar.tools": "Herramientas",
    "sidebar.settings": "Configuración",
    "sidebar.admin": "Admin",
    "sidebar.collapse": "Colapsar",
    "sidebar.logout": "Salir",
    "tools.title": "Herramientas",
    "tools.search": "Buscar herramientas...",
    "tools.all": "Todos",
    "tools.none": "No se encontraron herramientas",
    "tools.none_hint": "Intente ajustar sus filtros",
    "tools.open": "▶ Abrir",
    "tools.active": "Activo",
    "tools.protected": "Login protegido",
    "tools.auto_cookie": "🍪 Auto-cookie",
    "tools.cookies_copied": "¡Cookies copiadas! Pégalas en la extensión de cookies del navegador.",
    "tools.cookies_error": "No se pudieron copiar las cookies.",
    "settings.title": "Configuración",
    "settings.profile": "👤 Datos del Perfil",
    "settings.full_name": "Nombre Completo",
    "settings.email": "Correo",
    "settings.email_hint": "El correo no se puede cambiar",
    "settings.whatsapp": "WhatsApp",
    "settings.save": "Guardar",
    "settings.password": "🔒 Cambiar Contraseña",
    "settings.current_pass": "Contraseña Actual",
    "settings.new_pass": "Nueva Contraseña",
    "settings.confirm_pass": "Confirmar Nueva Contraseña",
    "settings.change_pass": "Cambiar Contraseña",
    "settings.pass_mismatch": "Las contraseñas no coinciden",
    "settings.pass_short": "La contraseña debe tener al menos 6 caracteres",
    "settings.pass_success": "¡Contraseña cambiada con éxito!",
    "settings.pass_error": "Error al cambiar contraseña",
    "settings.profile_success": "¡Perfil actualizado!",
    "settings.profile_error": "Error al guardar perfil",
    "auth.login": "Accede a tu cuenta",
    "auth.signup": "Crea tu cuenta",
    "auth.email": "Correo",
    "auth.password": "Contraseña",
    "auth.full_name": "Nombre Completo",
    "auth.submit_login": "Entrar",
    "auth.submit_signup": "Crear Cuenta",
    "auth.loading": "Cargando...",
    "auth.no_account": "¿No tienes cuenta? Regístrate",
    "auth.has_account": "¿Ya tienes cuenta? Inicia sesión",
    "auth.login_success": "¡Inicio de sesión exitoso!",
    "auth.signup_success": "¡Cuenta creada! Verifica tu correo.",
    "auth.error": "Error de autenticación",
    "support.title": "Soporte Creative Box",
    "support.subtitle": "Resuelve tus dudas",
    "support.greeting": "👋 ¡Hola! Selecciona una duda o habla directo con nuestro soporte.",
    "support.back": "← Volver a las preguntas",
    "support.not_resolved": "¿No se resolvió? Contáctanos 👇",
    "support.whatsapp": "Hablar por WhatsApp",
    "support.store": "Visitar nuestra tienda",
    "support.faq1_q": "¿Cómo acceder a las herramientas?",
    "support.faq1_a": "Haz clic en el botón '▶ Abrir' en cualquier herramienta. Si usa cookies, se copiarán automáticamente a tu portapapeles.",
    "support.faq2_q": "¿Cómo usar las cookies?",
    "support.faq2_a": "Al hacer clic en 'Abrir', las cookies se copian automáticamente. Usa una extensión de cookies (como Cookie Editor) para importarlas.",
    "support.faq3_q": "No puedo acceder a un sitio, ¿qué hago?",
    "support.faq3_a": "Contacta nuestro soporte por WhatsApp. Verificaremos y actualizaremos las credenciales para ti.",
    "support.faq4_q": "¿Cómo renovar mi suscripción?",
    "support.faq4_a": "Visita nuestra tienda para renovar o adquirir nuevos planes.",
    "support.faq5_q": "¿Puedo usarlo en más de un dispositivo?",
    "support.faq5_a": "No. Cada cuenta permite solo 1 sesión activa a la vez. Si alguien inicia sesión desde otro lugar, la sesión anterior se desconectará.",
    "lang.label": "Idioma",
  },
};

const LANG_INFO: Record<Language, { flag: string; label: string }> = {
  pt: { flag: "BR", label: "Português" },
  en: { flag: "US", label: "English" },
  es: { flag: "ES", label: "Español" },
};

const LanguageContext = createContext<LanguageContextType>({
  language: "pt",
  setLanguage: () => {},
  t: (key) => key,
});

export const useLanguage = () => useContext(LanguageContext);
export { LANG_INFO };

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem("cb_lang");
    return (saved as Language) || "pt";
  });

  const handleSetLanguage = (lang: Language) => {
    setLanguage(lang);
    localStorage.setItem("cb_lang", lang);
  };

  const t = (key: string): string => {
    return translations[language][key] || translations.pt[key] || key;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage: handleSetLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}
