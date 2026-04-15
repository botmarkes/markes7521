import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTheme } from "@/hooks/useTheme";
import { differenceInDays } from "date-fns";
import { useNavigate, useLocation } from "react-router-dom";
import { LayoutGrid, Settings, LogOut, ChevronLeft, ChevronRight, Shield, Sun, Moon } from "lucide-react";
import LanguageSelector from "@/components/LanguageSelector";
import SidebarMessageBox from "@/components/SidebarMessageBox";
import NotificationPanel from "@/components/NotificationPanel";
import logo from "@/assets/logo.png";

interface SidebarProps {
  onNavigate?: () => void;
}

export default function Sidebar({ onNavigate }: SidebarProps) {
  const { profile, isAdmin, signOut, subscription } = useAuth();
  const { t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);

  const menuItems = [
    { icon: LayoutGrid, label: t("sidebar.tools"), path: "/" },
    { icon: Settings, label: t("sidebar.settings"), path: "/configuracoes" },
  ];

  if (isAdmin) {
    menuItems.push({ icon: Shield, label: t("sidebar.admin"), path: "/admin" });
  }

  const initials = (profile?.full_name?.[0] || profile?.email?.[0] || "U").toUpperCase();

  const handleNav = (path: string) => {
    navigate(path);
    onNavigate?.();
  };

  return (
    <aside
      className={`h-screen bg-sidebar border-r border-sidebar-border flex flex-col transition-all duration-300 ${
        collapsed ? "w-[68px]" : "w-60"
      }`}
    >
      {/* Logo */}
      <div className={`flex items-center gap-2.5 border-b border-sidebar-border ${collapsed ? "px-3 py-4 justify-center" : "px-4 py-4"}`}>
        <img src={logo} alt="Creative Box" className="w-8 h-8 rounded-lg shrink-0" />
        {!collapsed && (
          <h1 className="text-base font-bold tracking-tight">
            Creative<span className="text-primary">Box</span>
          </h1>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 px-2 py-3 space-y-0.5">
        {menuItems.map((item) => {
          const active = location.pathname === item.path;
          return (
            <button
              key={item.path}
              onClick={() => handleNav(item.path)}
              className={`sidebar-item w-full ${collapsed ? "justify-center px-0" : ""} ${
                active ? "sidebar-item-active" : "sidebar-item-inactive"
              }`}
              title={collapsed ? item.label : undefined}
            >
              <item.icon size={18} className="shrink-0" />
              {!collapsed && <span>{item.label}</span>}
            </button>
          );
        })}
      </nav>

      {/* Bottom */}
      <div className="px-2 pb-3 space-y-1 border-t border-sidebar-border pt-3">
        <NotificationPanel collapsed={collapsed} />
        <SidebarMessageBox collapsed={collapsed} />
        <LanguageSelector collapsed={collapsed} />

        <button
          onClick={toggleTheme}
          className={`sidebar-item sidebar-item-inactive w-full ${collapsed ? "justify-center px-0" : ""}`}
          title={collapsed ? (theme === "dark" ? "Tema Claro" : "Tema Escuro") : undefined}
        >
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          {!collapsed && <span>{theme === "dark" ? "Tema Claro" : "Tema Escuro"}</span>}
        </button>

        <button
          onClick={() => setCollapsed(!collapsed)}
          className={`sidebar-item sidebar-item-inactive w-full ${collapsed ? "justify-center px-0" : ""}`}
        >
          {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          {!collapsed && <span>{t("sidebar.collapse")}</span>}
        </button>

        {/* User */}
        <div className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg bg-muted/30 ${collapsed ? "justify-center px-0" : ""}`}>
          <div className="w-7 h-7 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center text-primary text-xs font-bold shrink-0">
            {initials}
          </div>
          {!collapsed && (
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium truncate">{profile?.full_name || "Usuário"}</p>
              <p className="text-[10px] text-muted-foreground truncate">
                {isAdmin ? "Admin" : subscription?.is_active && subscription.expires_at
                  ? `${differenceInDays(new Date(subscription.expires_at), new Date())} dias restantes`
                  : "User"}
              </p>
            </div>
          )}
        </div>

        <button
          onClick={signOut}
          className={`sidebar-item sidebar-item-inactive w-full text-red-400/80 hover:text-red-400 ${collapsed ? "justify-center px-0" : ""}`}
        >
          <LogOut size={18} />
          {!collapsed && <span>{t("sidebar.logout")}</span>}
        </button>
      </div>
    </aside>
  );
}
