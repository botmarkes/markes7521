import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

const stripCrossoriginPlugin = () => ({
  name: "strip-crossorigin-for-electron",
  apply: "build" as const,
  transformIndexHtml(html: string) {
    return html.replace(/\s+crossorigin(?=[\s>])/g, "");
  },
});

export default defineConfig(({ mode }) => ({
  base: './',
  build: {
    modulePreload: false,
    rollupOptions: {
      output: {
        // Single vendor chunk for stability - no code splitting issues
        manualChunks: undefined,
      },
    },
  },
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [
    react(),
    stripCrossoriginPlugin(),
    mode === "development" && componentTagger(),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
