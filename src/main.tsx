import "./index.css";
import "@/lib/ensureSafeStorage";
import { createRoot } from "react-dom/client";
import App from "./App";
import AppErrorBoundary from "@/components/AppErrorBoundary";

const root = document.getElementById("root");
const bootScreen = document.getElementById("boot-screen");

function clearBootScreen() {
  if (bootScreen) {
    bootScreen.style.transition = "opacity 0.3s";
    bootScreen.style.opacity = "0";
    setTimeout(() => bootScreen.remove(), 350);
  }
}

function showFatalError(title: string, message: string) {
  const target = bootScreen || root;
  if (!target) return;
  target.innerHTML = `
    <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0a0a0a;color:#ededed;font-family:system-ui,sans-serif;padding:24px;">
      <div style="width:min(100%,480px);background:#141414;border:1px solid #333;border-radius:16px;padding:28px;text-align:center;">
        <div style="display:inline-block;padding:4px 12px;border-radius:999px;background:rgba(220,38,38,0.12);color:#ef4444;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;">Creative Box</div>
        <h1 style="font-size:1.25rem;margin:16px 0 8px;">${title}</h1>
        <p style="margin:0;color:#888;line-height:1.6;font-size:13px;white-space:pre-wrap;">${message}</p>
      </div>
    </div>
  `;
}

// Global error handlers - show visible error instead of black screen
window.addEventListener("error", (e) => {
  showFatalError("Erro ao iniciar", e.error?.message || e.message || "Falha inesperada.");
});

window.addEventListener("unhandledrejection", (e) => {
  const msg = e.reason instanceof Error ? e.reason.message : String(e.reason || "Erro desconhecido.");
  showFatalError("Erro ao iniciar", msg);
});

if (root) {
  try {
    createRoot(root).render(
      <AppErrorBoundary>
        <App />
      </AppErrorBoundary>
    );
    // Clear boot screen after React mounts
    requestAnimationFrame(() => {
      requestAnimationFrame(clearBootScreen);
    });
  } catch (error) {
    console.error("Failed to bootstrap app:", error);
    showFatalError("Falha ao iniciar", "Erro registrado no console.");
  }
}
