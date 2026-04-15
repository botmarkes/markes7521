// Type declarations for Electron preload API
export {};

declare global {
  interface Window {
    electronAPI?: {
      openSite: (siteId: string, accessToken: string, userId?: string, targetUrl?: string) => Promise<{
        success: boolean;
        error?: string;
        siteName?: string;
        reused?: boolean;
        engine?: 'portable-chrome' | 'browserview';
      }>;
      isElectron: () => Promise<boolean>;
      getBrowserEngine?: () => Promise<{ engine: 'portable-chrome' | 'browserview'; chromePath?: string | null }>;
      closeAllSites: () => Promise<{ success: boolean }>;
      clearExtensionCache?: () => Promise<{ success: boolean; error?: string }>;
      clearUserCache?: (userId: string) => Promise<{ success: boolean; cleared?: number; error?: string }>;
      siteBrowser?: {
        goBack?: () => void;
        goForward?: () => void;
        reload?: () => void;
        retry?: () => void;
        navigate?: (url: string) => void;
        onStateChange?: (callback: (state: {
          pageTitle?: string;
          currentUrl?: string;
          canGoBack?: boolean;
          canGoForward?: boolean;
          loading?: boolean;
          error?: boolean;
          errorMessage?: string;
          errorUrl?: string;
          statusMessage?: string;
        }) => void) => (() => void) | void;
      };
    };
  }
}
