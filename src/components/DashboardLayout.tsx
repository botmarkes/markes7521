import { ReactNode, useState } from "react";
import Sidebar from "@/components/Sidebar";
import SupportChat from "@/components/SupportChat";
import UserInbox from "@/components/UserInbox";
import { useSessionTracker } from "@/hooks/useSessionTracker";
import { Menu, X } from "lucide-react";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  useSessionTracker();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Mobile header */}
      <div className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-4 py-3 bg-sidebar border-b border-sidebar-border md:hidden">
        <button
          onClick={() => setMobileMenuOpen(true)}
          className="p-1.5 rounded-lg text-foreground hover:bg-muted/50 transition-colors"
        >
          <Menu size={22} />
        </button>
        <h1 className="text-base font-bold tracking-tight">
          Creative<span className="text-primary">Box</span>
        </h1>
        <div className="w-8" />
      </div>

      {/* Mobile overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-64 h-full animate-in slide-in-from-left duration-300"
            onClick={(e) => e.stopPropagation()}
          >
            <Sidebar onNavigate={() => setMobileMenuOpen(false)} />
          </div>
        </div>
      )}

      {/* Desktop sidebar */}
      <div className="hidden md:block">
        <Sidebar />
      </div>

      <main className="flex-1 overflow-y-auto pt-14 md:pt-0">
        <div className="min-h-full">
          {children}
        </div>
      </main>
      <SupportChat />
      <UserInbox />
    </div>
  );
}
