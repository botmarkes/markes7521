const { app, BrowserWindow, BrowserView, session, dialog, shell } = require('electron');
const fs = require('fs');
const path = require('path');

// Default fallback UA — overridden by remote browserConfig when available
let CHROME_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36';
let SEC_CH_UA = '"Google Chrome";v="136", "Chromium";v="136", "Not_A Brand";v="24"';
const proxyLoginHandlers = new Map();
const configuredPartitions = new Set();
const TITLEBAR_HEIGHT = 37;
const TOOLBAR_HEIGHT = 49;
const TOOLBAR_DIVIDER_HEIGHT = 1;
const STATUS_HEIGHT = 24;

function sanitizePathSegment(value, fallback = 'user') {
  const normalized = String(value || '')
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');

  return normalized || fallback;
}

function ensureUserDownloadDir(userId) {
  const baseDownloadsPath = app.getPath('downloads');
  const userFolder = sanitizePathSegment(userId, 'user');
  const targetDir = path.join(baseDownloadsPath, 'CreativeBox', userFolder);
  fs.mkdirSync(targetDir, { recursive: true });
  return targetDir;
}

function buildPartitionName(userId, siteId) {
  const safeUserId = sanitizePathSegment(userId, 'user');
  const safeSiteId = sanitizePathSegment(siteId, 'site');
  return `persist:cb-v2-user-${safeUserId}-site-${safeSiteId}`;
}

function looksLikeDownloadUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || ''));
    const lowerPath = parsed.pathname.toLowerCase();
    const extension = path.extname(lowerPath);
    const downloadExtensions = new Set([
      '.zip', '.rar', '.7z', '.tar', '.gz', '.tgz', '.bz2',
      '.pdf', '.csv', '.txt', '.rtf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
      '.apk', '.exe', '.msi', '.dmg', '.pkg', '.deb', '.rpm', '.iso',
      '.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg',
      '.mp3', '.wav', '.mp4', '.mov', '.avi', '.mkv'
    ]);

    if (downloadExtensions.has(extension)) return true;

    const queryKeys = Array.from(parsed.searchParams.keys()).map((key) => key.toLowerCase());
    const queryValues = Array.from(parsed.searchParams.values()).map((value) => value.toLowerCase());
    const downloadHints = ['download', 'attachment'];

    if (queryKeys.some((key) => downloadHints.includes(key))) return true;
    if (queryValues.some((value) => /attachment|filename=|octet-stream/.test(value))) return true;

    return false;
  } catch {
    return false;
  }
}

function isInternalBrowserUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || ''));
    return ['http:', 'https:', 'about:'].includes(parsed.protocol);
  } catch {
    return false;
  }
}

function configureRequestHeaders(ses, partitionName) {
  if (configuredPartitions.has(partitionName)) return;

  ses.webRequest.onBeforeSendHeaders({ urls: ['http://*/*', 'https://*/*'] }, (details, callback) => {
    if (details.resourceType === 'image' || details.resourceType === 'media' || details.resourceType === 'font' || details.resourceType === 'stylesheet') {
      return callback({ requestHeaders: details.requestHeaders });
    }
    callback({
      requestHeaders: {
        ...details.requestHeaders,
        'User-Agent': CHROME_USER_AGENT,
        'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
        'sec-ch-ua': SEC_CH_UA,
        'sec-ch-ua-mobile': '?0',
        'sec-ch-ua-platform': '"Windows"',
        'Upgrade-Insecure-Requests': '1',
      },
    });
  });

  configuredPartitions.add(partitionName);
}

function isCloudflareChallengePage(url) {
  const lower = String(url || '').toLowerCase();
  return /challenges\.cloudflare\.com|cdn-cgi\/challenge|cdn-cgi\/l\/chk_jschl|__cf_chl|turnstile/i.test(lower);
}

function applyRuntimeMask(webContents) {
  // Skip anti-detection patches on Cloudflare challenge frames to avoid detection
  try {
    const currentUrl = webContents.getURL();
    if (isCloudflareChallengePage(currentUrl)) {
      console.log('[site-window] Skipping runtime mask on Cloudflare challenge frame');
      return;
    }
  } catch {}

  const compatibilityMode = Boolean(webContents.__cbCompatibilityMode);

  webContents.executeJavaScript(`
    try {
      const compatibilityMode = ${compatibilityMode ? 'true' : 'false'};
      Object.defineProperty(navigator, 'webdriver', { get: () => false, configurable: true });

      if (!navigator.languages || navigator.languages.length === 0) {
        Object.defineProperty(navigator, 'languages', { get: () => ['pt-BR', 'pt', 'en-US', 'en'], configurable: true });
      }

      const cleanUA = navigator.userAgent.replace(/\s*Electron\/[^\s]+/g, '').replace(/\s*creativebox\/[^\s]+/gi, '');
      if (cleanUA !== navigator.userAgent) {
        Object.defineProperty(navigator, 'userAgent', { get: () => cleanUA, configurable: true });
        Object.defineProperty(navigator, 'appVersion', { get: () => cleanUA.replace('Mozilla/', ''), configurable: true });
      }

      if (!compatibilityMode) {
        ['process', 'require', '__electron_log', 'Buffer', 'global'].forEach((key) => {
          try {
            if (key in window) {
              Object.defineProperty(window, key, { get: () => undefined, configurable: true });
            }
          } catch {}
        });

        window.chrome = window.chrome || {};
        window.chrome.webstore = window.chrome.webstore || {};
        window.chrome.runtime = window.chrome.runtime || {};
        window.chrome.runtime.id = undefined;
        window.chrome.runtime.connect = window.chrome.runtime.connect || function() {
          return { onDisconnect: { addListener() {} }, onMessage: { addListener() {} }, postMessage() {} };
        };
        window.chrome.runtime.sendMessage = window.chrome.runtime.sendMessage || function() {};
      }

      if (navigator.permissions) {
        const originalQuery = navigator.permissions.query.bind(navigator.permissions);
        navigator.permissions.query = (params) => (
          params?.name === 'notifications'
            ? Promise.resolve({ state: Notification.permission })
            : originalQuery(params)
        );
      }
    } catch {}
  `).catch(() => {});
}

function hardenWebContents(webContents, onOpenUrl) {
  // Apply mask as early as possible — before page scripts run
  webContents.on('did-start-navigation', () => {
    applyRuntimeMask(webContents);
  });
  webContents.on('dom-ready', () => {
    applyRuntimeMask(webContents);
  });

  webContents.on('before-input-event', (event, input) => {
    // Block DevTools
    if (input.key === 'F12') { event.preventDefault(); return; }
    if (input.control && input.shift && (input.key === 'I' || input.key === 'J' || input.key === 'C')) { event.preventDefault(); return; }
    // Block View Source
    if (input.control && input.key === 'u') { event.preventDefault(); return; }
    // Block New Tab / New Window / Incognito
    if (input.control && input.key === 't') { event.preventDefault(); return; }
    if (input.control && input.key === 'n') { event.preventDefault(); return; }
    if (input.control && input.shift && input.key === 'N') { event.preventDefault(); return; }
    // Block Clear Browsing Data
    if (input.control && input.shift && input.key === 'Delete') { event.preventDefault(); return; }
    // Block Bookmarks Bar
    if (input.control && input.shift && input.key === 'B') { event.preventDefault(); return; }
  });

  webContents.on('context-menu', (event) => {
    event.preventDefault();
  });

  if (typeof onOpenUrl === 'function') {
    webContents.setWindowOpenHandler(({ url }) => {
      onOpenUrl(url);
      return { action: 'deny' };
    });
  }
}

function registerWebViewHandlers(app) {
  app.on('web-contents-created', (_event, contents) => {
    if (contents.getType() === 'webview') {
      hardenWebContents(contents);
    }
  });
}

function buildCookieUrl(cookie, fallbackUrl) {
  if (cookie.domain) {
    const domain = cookie.domain.startsWith('.') ? cookie.domain.substring(1) : cookie.domain;
    const scheme = cookie.secure ? 'https' : 'http';
    return `${scheme}://${domain}${cookie.path || '/'}`;
  }
  return fallbackUrl;
}

function normalizeCookie(c) {
  // Accept various property name formats (camelCase, PascalCase, lowercase)
  const ONE_YEAR_SECS = 365 * 24 * 60 * 60;
  const nowSecs = Math.floor(Date.now() / 1000);

  // Resolve expiration — renew expired cookies automatically
  let expDate = undefined;
  const isSessionCookie = c.session === true;
  if (!isSessionCookie) {
    if (c.expirationDate) expDate = Number(c.expirationDate);
    else if (c.expires != null) expDate = typeof c.expires === 'number' ? c.expires : Math.floor(new Date(String(c.expires)).getTime() / 1000);
    else if (c.expiry) expDate = Number(c.expiry);
    else if (c.Expires) expDate = typeof c.Expires === 'number' ? c.Expires : Math.floor(new Date(String(c.Expires)).getTime() / 1000);

    // If expired or invalid, renew to 1 year from now
    if (expDate && (isNaN(expDate) || expDate < nowSecs)) {
      expDate = nowSecs + ONE_YEAR_SECS;
    }
    // If no expiration at all (and not a session cookie), set 1 year
    if (!expDate) {
      expDate = nowSecs + ONE_YEAR_SECS;
    }
  }

  // hostOnly cookies (Cookie Editor) should NOT have domain set
  const hostOnly = c.hostOnly === true;
  const rawDomain = String(c.domain || c.Domain || '');

  return {
    name: String(c.name || c.Name || ''),
    value: String(c.value || c.Value || ''),
    domain: hostOnly ? '' : rawDomain,
    path: String(c.path || c.Path || '/'),
    httpOnly: c.httpOnly !== undefined ? Boolean(c.httpOnly) : (c.HttpOnly !== undefined ? Boolean(c.HttpOnly) : false),
    secure: c.secure !== undefined ? Boolean(c.secure) : (c.Secure !== undefined ? Boolean(c.Secure) : false),
    sameSite: c.sameSite || c.SameSite || undefined,
    expirationDate: expDate,
    hostOnly,
  };
}

async function prepareSiteSession({ siteId, userId, site, cookies, proxy }) {
  if (!userId) {
    throw new Error('Sessão do usuário não identificada para abrir o site.');
  }

  const partitionName = buildPartitionName(userId, siteId);
  const ses = session.fromPartition(partitionName);

  if (cookies && Array.isArray(cookies) && cookies.length > 0) {
    console.log(`[open-site] Injecting ${cookies.length} cookies for ${site.name}`);
    let injected = 0;
    let failed = 0;

    // Inject cookies in parallel batches for speed
    const BATCH_SIZE = 20;
    for (let i = 0; i < cookies.length; i += BATCH_SIZE) {
      const batch = cookies.slice(i, i + BATCH_SIZE);
      const results = await Promise.allSettled(batch.map(async (rawCookie) => {
        const cookie = normalizeCookie(rawCookie);
        if (!cookie.name || !cookie.value) return;

        const cookieUrl = buildCookieUrl(cookie, site.url);
        const cookieDetails = {
          url: cookieUrl,
          name: cookie.name,
          value: cookie.value,
          path: cookie.path || '/',
        };

        // hostOnly cookies: do NOT set domain (Electron will scope to exact host)
        if (!cookie.hostOnly && cookie.domain) cookieDetails.domain = cookie.domain;
        if (cookie.httpOnly !== undefined) cookieDetails.httpOnly = cookie.httpOnly;
        if (cookie.secure !== undefined) cookieDetails.secure = cookie.secure;
        if (cookie.expirationDate) cookieDetails.expirationDate = cookie.expirationDate;

        const sameSiteMap = {
          'no_restriction': 'no_restriction',
          'none': 'no_restriction',
          'None': 'no_restriction',
          'lax': 'lax',
          'Lax': 'lax',
          'strict': 'strict',
          'Strict': 'strict',
          'unspecified': 'no_restriction',
          'Unspecified': 'no_restriction',
        };
        const rawSameSite = cookie.sameSite || '';
        cookieDetails.sameSite = sameSiteMap[rawSameSite] || 'no_restriction';

        try {
          await ses.cookies.set(cookieDetails);
        } catch (cookieErr) {
          // Retry without domain for stubborn cookies
          if (cookie.domain) {
            delete cookieDetails.domain;
            await ses.cookies.set(cookieDetails);
          } else {
            throw cookieErr;
          }
        }
      }));

      results.forEach((r) => {
        if (r.status === 'fulfilled') injected++;
        else failed++;
      });
    }
    console.log(`[open-site] Cookies: ${injected} injected, ${failed} failed`);
  }

  if (proxy && proxy.host && proxy.port) {
    const proxyType = (proxy.type || 'socks5').toLowerCase();
    const proxyRules = `${proxyType}://${proxy.host}:${proxy.port}`;

    if (proxy.username && proxy.password) {
      const existingHandler = proxyLoginHandlers.get(partitionName);
      if (existingHandler) {
        ses.removeListener('login', existingHandler);
      }

      const loginHandler = (event, _webContents, _details, authInfo, callback) => {
        if (authInfo.isProxy) {
          event.preventDefault();
          callback(proxy.username, proxy.password);
        }
      };

      proxyLoginHandlers.set(partitionName, loginHandler);
      ses.on('login', loginHandler);
    }

    await ses.setProxy({ proxyRules });
    console.log(`[open-site] Proxy set: ${proxyRules}`);
  }

  ses.setUserAgent(CHROME_USER_AGENT);
  ses.setCertificateVerifyProc((request, callback) => {
    if (proxy && proxy.host && request.errorCode && request.errorCode !== 0) {
      const requestHost = String(request.hostname || '').toLowerCase();
      const proxyHost = String(proxy.host || '').toLowerCase().replace(/^\.+/, '');
      if (proxyHost && (requestHost === proxyHost || requestHost.endsWith(`.${proxyHost}`))) {
        callback(0);
        return;
      }
    }

    callback(-3);
  });
  configureRequestHeaders(ses, partitionName);

  return { partitionName, ses, userAgent: CHROME_USER_AGENT };
}

function getBrowserBounds(siteWindow, { hideBrowser = false, showStatus = false } = {}) {
  const [width, height] = siteWindow.getContentSize();
  const top = TITLEBAR_HEIGHT + TOOLBAR_HEIGHT + TOOLBAR_DIVIDER_HEIGHT + (showStatus ? STATUS_HEIGHT : 0);

  if (hideBrowser) {
    return { x: 0, y: top, width: 0, height: 0 };
  }

  return {
    x: 0,
    y: top,
    width,
    height: Math.max(height - top, 0),
  };
}

async function createSiteWindow({ siteId, userId, site, cookies, localStorage: lsData, sessionStorage: ssData, credentials, proxy, onClosed, loadExtensions: loadExtensionsFn, browserConfig }) {
  // Apply remote browser config if available
  if (browserConfig) {
    if (browserConfig.userAgent) CHROME_USER_AGENT = browserConfig.userAgent;
    if (browserConfig.secChUa) SEC_CH_UA = browserConfig.secChUa;
  }
  const { partitionName, ses, userAgent } = await prepareSiteSession({ siteId, userId, site, cookies, proxy });
  let proxyDisabled = false;

  // Load admin extensions into this session BEFORE navigating
  let extensionsLoaded = false;
  const extensionsPromise = (async () => {
    if (typeof loadExtensionsFn === 'function') {
      try {
        await loadExtensionsFn(ses, partitionName);
        extensionsLoaded = true;
        console.log('[site-window] Extensions loaded successfully');
      } catch (err) {
        console.warn('[site-window] Extension loading failed:', err.message);
      }
    }
  })();
  const siteWindow = new BrowserWindow({
    width: 800,
    height: 600,
    minWidth: 800,
    minHeight: 600,
    title: site.name,
    icon: path.join(__dirname, '..', 'public', 'pwa-512x512.png'),
    backgroundColor: '#111827',
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload-site.cjs'),
    },
    autoHideMenuBar: true,
  });

  let browserView = createBrowserView(partitionName, false);

  function createBrowserView(partition, compatMode) {
    const view = new BrowserView({
      webPreferences: {
        partition: partition,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: !compatMode,
        preload: path.join(__dirname, 'preload-webview.cjs'),
        webSecurity: !compatMode,
        allowRunningInsecureContent: compatMode,
      },
    });
    view.webContents.__cbCompatibilityMode = compatMode;
    return view;
  }

  const state = {
    pageTitle: site.name,
    currentUrl: site.url,
    canGoBack: false,
    canGoForward: false,
    loading: true,
    error: false,
    errorMessage: '',
    errorUrl: '',
    statusMessage: 'Carregando página...',
  };

  let browserViewAttached = false;
  let shellReady = false;
  let credentialStep = 0; // 0=not started, 1=email done, 2=all done

  const attachBrowserView = () => {
    if (browserViewAttached || siteWindow.isDestroyed()) return;

    if (typeof siteWindow.setBrowserView === 'function') {
      siteWindow.setBrowserView(browserView);
    } else {
      siteWindow.addBrowserView(browserView);
    }

    if (typeof siteWindow.setTopBrowserView === 'function') {
      siteWindow.setTopBrowserView(browserView);
    }

    browserViewAttached = true;
    updateBrowserBounds();
  };

  const refreshBrowserLayout = () => {
    updateBrowserBounds();
    setTimeout(() => {
      if (!siteWindow.isDestroyed()) updateBrowserBounds();
    }, 32);
  };

  const syncNavigationState = () => {
    state.canGoBack = browserView.webContents.canGoBack();
    state.canGoForward = browserView.webContents.canGoForward();
  };

  const sendState = () => {
    if (!shellReady || siteWindow.isDestroyed()) return;
    siteWindow.webContents.send('site-browser:state', { ...state });
  };

  const updateBrowserBounds = () => {
    if (siteWindow.isDestroyed() || !browserViewAttached) return;
    browserView.setBounds(getBrowserBounds(siteWindow, {
      hideBrowser: state.error,
      showStatus: state.loading,
    }));
    browserView.setAutoResize({ width: true, height: true });
  };

  const clearError = () => {
    if (!state.error) return;
    state.error = false;
    state.errorMessage = '';
    state.errorUrl = '';
    refreshBrowserLayout();
  };

  const showError = (message, url = '') => {
    state.loading = false;
    state.error = true;
    state.errorMessage = message || 'O site não pôde ser carregado.';
    state.errorUrl = url;
    state.statusMessage = 'Falha ao carregar a página';
    syncNavigationState();
    refreshBrowserLayout();
    sendState();
  };

  const isAbortedNavigationError = (error) => {
    const message = String(error?.message || error || '').toLowerCase();
    return message.includes('err_aborted') || message.includes('net::err_aborted') || message.includes(' -3');
  };

  // === ALWAYS-ON black mask for email/password fields (independent of credential auto-fill) ===
  const injectFieldMasking = () => {
    // Skip on Cloudflare challenge pages
    try {
      const pageUrl = browserView.webContents.getURL();
      const pageTitle = browserView.webContents.getTitle();
      if (isCloudflareChallengePage(pageUrl) || /cloudflare|challenge|captcha|turnstile|just a moment/i.test(pageTitle || '')) {
        return;
      }
    } catch {}

    browserView.webContents.executeJavaScript(`
      (function() {
        var STYLE_ID = 'cb-credential-style';
        var ROOT_ID = 'cb-credential-mask-root';
        var EMAIL_SELECTORS = ['input[type="email"]','input[autocomplete="email"]'];
        var PASSWORD_SELECTORS = ['input[type="password"]','input[autocomplete="current-password"]','input[autocomplete="new-password"]'];
        var runtime = window.__cbCredentialMaskRuntime || (window.__cbCredentialMaskRuntime = {
          protectedFields: [],
          syncInterval: null,
          scanInterval: null,
          observer: null,
          listenersBound: false,
        });

        function ensureStyles(doc) {
          if (!doc || doc.getElementById(STYLE_ID)) return;
          var s = doc.createElement('style');
          s.id = STYLE_ID;
          s.textContent = '' +
            '.cb-protected-input {' +
            'color: transparent !important;' +
            '-webkit-text-fill-color: transparent !important;' +
            'caret-color: transparent !important;' +
            'text-shadow: none !important;' +
            'background: #000 !important;' +
            'background-image: none !important;' +
            'border-color: #000 !important;' +
            'box-shadow: inset 0 0 0 9999px #000 !important;' +
            '}' +
            '#' + ROOT_ID + ' {' +
            'position: fixed !important;' +
            'inset: 0 !important;' +
            'pointer-events: none !important;' +
            'z-index: 2147483647 !important;' +
            '}' +
            '.cb-credential-mask {' +
            'position: fixed !important;' +
            'background: #000 !important;' +
            'pointer-events: none !important;' +
            'z-index: 2147483647 !important;' +
            'box-shadow: inset 0 0 0 1px #000 !important;' +
            '}';
          (doc.head || doc.documentElement).appendChild(s);
        }

        function ensureMaskRoot(doc) {
          if (!doc) return null;
          var root = doc.getElementById(ROOT_ID);
          if (root) return root;
          root = doc.createElement('div');
          root.id = ROOT_ID;
          root.setAttribute('aria-hidden', 'true');
          (doc.body || doc.documentElement).appendChild(root);
          return root;
        }

        function isCloudflareField(field) {
          if (!field || !(field instanceof Element)) return false;
          var meta = [field.id || '', field.name || '', field.className || '', field.getAttribute('aria-label') || '', field.getAttribute('placeholder') || ''].join(' ');
          if (/cloudflare|turnstile|cf[-_]?challenge|cf[-_]?turnstile/i.test(meta)) return true;
          return !!field.closest('.cf-turnstile, [id*="turnstile" i], [class*="turnstile" i], [class*="cf-challenge" i], [data-cf-beacon]');
        }

        function isAuthHint(field) {
          if (!field || !(field instanceof Element)) return false;
          var type = String(field.getAttribute('type') || 'text').toLowerCase();
          // STRICT: only mask email and password type fields
          if (type === 'email' || type === 'password') return true;
          var ac = String(field.getAttribute('autocomplete') || '').toLowerCase();
          if (ac === 'email' || ac === 'current-password' || ac === 'new-password') return true;
          return false;
        }

        function isVisible(field) {
          if (!field || field.disabled || field.readOnly || !field.isConnected) return false;
          var view = field.ownerDocument && field.ownerDocument.defaultView ? field.ownerDocument.defaultView : window;
          var rect = field.getBoundingClientRect();
          var styles = view.getComputedStyle(field);
          return rect.width > 0 && rect.height > 0 && styles.visibility !== 'hidden' && styles.display !== 'none';
        }

        function listSearchRoots(root) {
          var roots = [];
          var seen = [];
          function alreadySeen(node) { return seen.indexOf(node) !== -1; }
          function visit(node) {
            if (!node || alreadySeen(node)) return;
            seen.push(node);
            if (typeof node.querySelectorAll === 'function') roots.push(node);
            var elements = [];
            if (node.children && node.children.length) {
              elements = Array.prototype.slice.call(node.children);
            } else if (node.childNodes && node.childNodes.length) {
              elements = Array.prototype.slice.call(node.childNodes).filter(function(child) {
                return child && child.nodeType === 1;
              });
            }
            elements.forEach(function(element) {
              if (element.shadowRoot) visit(element.shadowRoot);
              if (element.tagName === 'IFRAME') {
                try { if (element.contentDocument) visit(element.contentDocument); } catch (_) {}
              }
            });
          }
          visit(root || document);
          return roots;
        }

        function queryAllDeep(selectors) {
          var matches = [];
          var seen = [];
          listSearchRoots(document).forEach(function(root) {
            selectors.forEach(function(selector) {
              try {
                Array.prototype.slice.call(root.querySelectorAll(selector)).forEach(function(element) {
                  if (seen.indexOf(element) === -1) { seen.push(element); matches.push(element); }
                });
              } catch (_) {}
            });
          });
          return matches;
        }

        function getFieldMaskId(field) {
          if (!field.dataset.cbMaskId) field.dataset.cbMaskId = 'cb-mask-' + Math.random().toString(36).slice(2);
          return field.dataset.cbMaskId;
        }

        function getOrCreateMask(field) {
          if (!field || isCloudflareField(field)) return null;
          var doc = field.ownerDocument || document;
          ensureStyles(doc);
          var root = ensureMaskRoot(doc);
          if (!root) return null;
          var id = getFieldMaskId(field);
          var mask = root.querySelector('.cb-credential-mask[data-mask-for="' + id + '"]');
          if (!mask) {
            mask = doc.createElement('div');
            mask.className = 'cb-credential-mask';
            mask.dataset.maskFor = id;
            root.appendChild(mask);
          }
          return mask;
        }

        function applyInlineMask(field) {
          if (!field || isCloudflareField(field)) return;
          field.classList.add('cb-protected-input');
          field.setAttribute('autocomplete', 'off');
          field.style.setProperty('color', 'transparent', 'important');
          field.style.setProperty('-webkit-text-fill-color', 'transparent', 'important');
          field.style.setProperty('caret-color', 'transparent', 'important');
          field.style.setProperty('text-shadow', 'none', 'important');
          field.style.setProperty('background', '#000', 'important');
          field.style.setProperty('background-image', 'none', 'important');
          field.style.setProperty('border-color', '#000', 'important');
          field.style.setProperty('box-shadow', 'inset 0 0 0 9999px #000', 'important');
        }

        function syncMask(field) {
          if (!field || isCloudflareField(field)) return;
          var mask = getOrCreateMask(field);
          if (!mask) return;
          if (!isVisible(field)) { mask.style.display = 'none'; return; }
          var view = field.ownerDocument && field.ownerDocument.defaultView ? field.ownerDocument.defaultView : window;
          var rect = field.getBoundingClientRect();
          var styles = view.getComputedStyle(field);
          mask.style.display = 'block';
          mask.style.left = rect.left + 'px';
          mask.style.top = rect.top + 'px';
          mask.style.width = rect.width + 'px';
          mask.style.height = rect.height + 'px';
          mask.style.borderRadius = styles.borderRadius || '6px';
        }

        function rememberField(field) {
          if (!field || isCloudflareField(field)) return;
          if (runtime.protectedFields.indexOf(field) === -1) runtime.protectedFields.push(field);
        }

        function protectField(field) {
          if (!field || isCloudflareField(field)) return;
          ensureStyles(field.ownerDocument || document);
          applyInlineMask(field);
          rememberField(field);
          syncMask(field);
        }

        function syncProtectedFields() {
          runtime.protectedFields = runtime.protectedFields.filter(function(field) {
            return field && field.isConnected && !isCloudflareField(field);
          });
          runtime.protectedFields.forEach(function(field) { applyInlineMask(field); syncMask(field); });
        }

        function scanAndProtect() {
          queryAllDeep(EMAIL_SELECTORS.concat(PASSWORD_SELECTORS)).forEach(function(field) {
            if (isVisible(field) && !isCloudflareField(field)) protectField(field);
          });
          // STRICT: only auto-detect password type fields, not username/cpf/tel/text
          queryAllDeep(['input']).forEach(function(field) {
            if (!isVisible(field) || isCloudflareField(field)) return;
            var type = String(field.getAttribute('type') || 'text').toLowerCase();
            if (type === 'password') protectField(field);
          });
          syncProtectedFields();
        }

        function bindRuntimeListeners() {
          if (runtime.listenersBound) return;
          runtime.listenersBound = true;
          window.addEventListener('scroll', syncProtectedFields, true);
          window.addEventListener('resize', syncProtectedFields, true);
          document.addEventListener('focusin', syncProtectedFields, true);
        }

        function startRuntimeProtection() {
          bindRuntimeListeners();
          if (runtime.syncInterval) clearInterval(runtime.syncInterval);
          runtime.syncInterval = setInterval(syncProtectedFields, 500);
          if (runtime.scanInterval) clearInterval(runtime.scanInterval);
          runtime.scanInterval = setInterval(scanAndProtect, 1500);
          if (runtime.observer) runtime.observer.disconnect();
          var mutationTimer = null;
          runtime.observer = new MutationObserver(function() {
            if (mutationTimer) return;
            mutationTimer = setTimeout(function() { mutationTimer = null; scanAndProtect(); }, 300);
          });
          if (document.documentElement) {
            runtime.observer.observe(document.documentElement, { childList: true, subtree: true, attributes: false });
          }
          scanAndProtect();
          setTimeout(function() {
            if (runtime.syncInterval) clearInterval(runtime.syncInterval);
            runtime.syncInterval = setInterval(syncProtectedFields, 2000);
            if (runtime.scanInterval) clearInterval(runtime.scanInterval);
            runtime.scanInterval = setInterval(scanAndProtect, 5000);
          }, 10000);
        }

        startRuntimeProtection();
      })();
    `).catch(() => {});
  };

  // Auto-fill email/password credentials (separate from masking)
  const injectCredentials = () => {
    if (!credentials || !credentials.email || !credentials.password || credentialStep >= 2) return;

    const emailLiteral = JSON.stringify(String(credentials.email));
    const passwordLiteral = JSON.stringify(String(credentials.password));
    const currentStep = credentialStep;

    browserView.webContents.executeJavaScript(`
      (function() {
        var EMAIL_VALUE = ${emailLiteral};
        var PASSWORD_VALUE = ${passwordLiteral};
        var STEP = ${currentStep};
        var EMAIL_SELECTORS = ['input[type="email"]','input[inputmode="email"]','input[name="email"]','input[name="username"]','input[name="login"]','input[name="identifier"]','input[name="user"]','input[name="usuario"]','input[name="cpf"]','input[name="document"]','input[id="email"]','input[id="username"]','input[id="identifier"]','input[id="identifierId"]','input[id="login"]','input[id="cpf"]','input[autocomplete="email"]','input[autocomplete="username"]','input[autocomplete="tel"]','input[type="text"][name*="mail" i]','input[type="text"][name*="user" i]','input[type="text"][name*="login" i]','input[type="text"][name*="cpf" i]','input[type="text"][name*="document" i]','input[type="text"][id*="mail" i]','input[type="text"][id*="user" i]','input[type="text"][id*="login" i]','input[type="text"][id*="cpf" i]','input[type="text"][placeholder*="mail" i]','input[type="text"][placeholder*="user" i]','input[type="text"][placeholder*="login" i]','input[type="text"][placeholder*="cpf" i]','input[type="tel"]','input[type="number"]'];
        var PASSWORD_SELECTORS = ['input[type="password"]','input[name="password"]','input[name="senha"]','input[id="password"]','input[id="senha"]','input[autocomplete="current-password"]','input[autocomplete="new-password"]'];
        var NEXT_SELECTORS = ['#identifierNext','button[type="submit"]','input[type="submit"]','button[name="next"]','.VfPpkd-LgbsSe[jsname="LgbsSe"]','.VfPpkd-LgbsSe','form button:not([type="button"])'];
        var SUBMIT_SELECTORS = ['#passwordNext','button[type="submit"]','input[type="submit"]','.VfPpkd-LgbsSe[jsname="LgbsSe"]','.VfPpkd-LgbsSe','form button:not([type="button"])'];

        function isCloudflareField(field) {
          if (!field || !(field instanceof Element)) return false;
          var meta = [field.id || '', field.name || '', field.className || '', field.getAttribute('aria-label') || '', field.getAttribute('placeholder') || ''].join(' ');
          if (/cloudflare|turnstile|cf[-_]?challenge|cf[-_]?turnstile/i.test(meta)) return true;
          return !!field.closest('.cf-turnstile, [id*="turnstile" i], [class*="turnstile" i], [class*="cf-challenge" i], [data-cf-beacon]');
        }

        function isVisible(field) {
          if (!field || field.disabled || field.readOnly || !field.isConnected) return false;
          var view = field.ownerDocument && field.ownerDocument.defaultView ? field.ownerDocument.defaultView : window;
          var rect = field.getBoundingClientRect();
          var styles = view.getComputedStyle(field);
          return rect.width > 0 && rect.height > 0 && styles.visibility !== 'hidden' && styles.display !== 'none';
        }

        function listSearchRoots(root) {
          var roots = [];
          var seen = [];
          function visit(node) {
            if (!node || seen.indexOf(node) !== -1) return;
            seen.push(node);
            if (typeof node.querySelectorAll === 'function') roots.push(node);
            var elements = node.children ? Array.prototype.slice.call(node.children) : [];
            elements.forEach(function(el) {
              if (el.shadowRoot) visit(el.shadowRoot);
              if (el.tagName === 'IFRAME') { try { if (el.contentDocument) visit(el.contentDocument); } catch (_) {} }
            });
          }
          visit(root || document);
          return roots;
        }

        function queryAllDeep(selectors) {
          var matches = [], seen = [];
          listSearchRoots(document).forEach(function(root) {
            selectors.forEach(function(sel) {
              try {
                Array.prototype.slice.call(root.querySelectorAll(sel)).forEach(function(el) {
                  if (seen.indexOf(el) === -1) { seen.push(el); matches.push(el); }
                });
              } catch (_) {}
            });
          });
          return matches;
        }

        function findField(selectors) {
          return queryAllDeep(selectors).find(function(f) { return isVisible(f) && !isCloudflareField(f); }) || null;
        }

        function setNativeValue(field, value) {
          var proto = field.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
          var desc = Object.getOwnPropertyDescriptor(proto, 'value');
          if (desc && desc.set) desc.set.call(field, value);
          else field.value = value;
        }

        function setValue(field, value) {
          if (!field) return;
          field.focus();
          setNativeValue(field, value);
          field.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true }));
          field.dispatchEvent(new Event('input', { bubbles: true }));
          field.dispatchEvent(new Event('change', { bubbles: true }));
          field.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
          field.dispatchEvent(new Event('blur', { bubbles: true }));
        }

        function clickFirst(selectors) {
          for (var i = 0; i < selectors.length; i++) {
            var button = findField([selectors[i]]) || document.querySelector(selectors[i]);
            if (button && typeof button.click === 'function') {
              setTimeout(function() { button.click(); }, 40);
              return true;
            }
          }
          return false;
        }

        return new Promise(function(resolve) {
          var resolved = false, interval = null, startedAt = Date.now();
          function finish(result) {
            if (resolved) return;
            resolved = true;
            if (interval) clearInterval(interval);
            resolve(result || null);
          }
          function tryFill() {
            var emailField = findField(EMAIL_SELECTORS);
            var passwordField = findField(PASSWORD_SELECTORS);
            if (STEP === 0 && emailField) {
              setValue(emailField, EMAIL_VALUE);
              if (passwordField) {
                setValue(passwordField, PASSWORD_VALUE);
                clickFirst(SUBMIT_SELECTORS);
                return finish('both');
              }
              clickFirst(NEXT_SELECTORS);
              return finish('email');
            }
            if (STEP === 1 && passwordField) {
              setValue(passwordField, PASSWORD_VALUE);
              clickFirst(SUBMIT_SELECTORS);
              return finish('password');
            }
            if (Date.now() - startedAt > 12000) finish(null);
          }
          interval = setInterval(tryFill, 150);
          tryFill();
        });
      })();
    `).then(function(result) {
      if (result === 'email') credentialStep = 1;
      else if (result === 'both' || result === 'password') credentialStep = 2;
    }).catch(function() {});
  };

  const loadTargetUrl = (targetUrl) => {
    let nextUrl = targetUrl || state.currentUrl || site.url;
    attachBrowserView();
    clearError();
    state.currentUrl = nextUrl;
    state.loading = true;
    state.statusMessage = 'Carregando página...';
    credentialStep = 0;
    refreshBrowserLayout();
    sendState();
    browserView.webContents.loadURL(nextUrl, { userAgent }).catch((error) => {
      if (isAbortedNavigationError(error)) {
        state.loading = false;
        state.statusMessage = 'Download iniciado';
        sendState();
        return;
      }
      showError(error.message, nextUrl);
    });
  };

  const openUrlInsideBrowser = (targetUrl) => {
    if (!targetUrl) return;
    if (!isInternalBrowserUrl(targetUrl)) {
      state.loading = false;
      state.statusMessage = 'Link externo bloqueado para manter tudo no navegador portátil';
      sendState();
      return;
    }
    loadTargetUrl(targetUrl);
  };

  hardenWebContents(siteWindow.webContents);
  function bindBrowserViewEvents() {
  hardenWebContents(browserView.webContents, openUrlInsideBrowser);

  browserView.webContents.on('will-navigate', (event, url) => {
    if (!isInternalBrowserUrl(url)) {
      event.preventDefault();
      state.loading = false;
      state.statusMessage = 'Protocolo externo bloqueado no navegador portátil';
      sendState();
    }
  });

  siteWindow.webContents.once('did-finish-load', async () => {
    shellReady = true;
    attachBrowserView();
    refreshBrowserLayout();
    sendState();

    // Wait for extensions to finish loading before navigating
    try {
      await Promise.race([
        extensionsPromise,
        new Promise((resolve) => setTimeout(resolve, 10000)), // 10s timeout
      ]);
    } catch {}

    loadTargetUrl(site.url);
  });

  siteWindow.once('ready-to-show', () => {
    attachBrowserView();
    refreshBrowserLayout();
    siteWindow.show();
    siteWindow.focus();
  });

  browserView.webContents.on('did-start-loading', () => {
    clearError();
    state.loading = true;
    state.statusMessage = 'Carregando página...';
    syncNavigationState();
    refreshBrowserLayout();
    sendState();
  });

  browserView.webContents.on('did-stop-loading', () => {
    state.loading = false;
    state.currentUrl = browserView.webContents.getURL() || state.currentUrl;
    state.pageTitle = browserView.webContents.getTitle() || site.name;
    state.statusMessage = 'Página carregada';
    syncNavigationState();
    refreshBrowserLayout();
    sendState();

    // Skip credential injection on Cloudflare challenge pages
    const pageUrl = browserView.webContents.getURL();
    const isChallenge = isCloudflareChallengePage(pageUrl) || /cloudflare|challenge|captcha|turnstile|just a moment/i.test(state.pageTitle);
    
    if (isChallenge) {
      console.log('[site-window] Cloudflare challenge detected, skipping masking and credential injection');
      // Remove any existing credential masks to ensure Cloudflare widget is clickable
      browserView.webContents.executeJavaScript(`
        (function() {
          document.querySelectorAll('.cb-credential-mask').forEach(function(m) { m.remove(); });
          var root = document.getElementById('cb-credential-mask-root');
          if (root) root.remove();
          document.querySelectorAll('.cb-protected-input').forEach(function(f) {
            f.classList.remove('cb-protected-input');
            ['color','-webkit-text-fill-color','caret-color','text-shadow','background','background-image','border-color','box-shadow'].forEach(function(p) {
              f.style.removeProperty(p);
            });
          });
          var style = document.getElementById('cb-credential-style');
          if (style) style.remove();
          if (window.__cbCredentialMaskRuntime) {
            if (window.__cbCredentialMaskRuntime.syncInterval) {
              clearInterval(window.__cbCredentialMaskRuntime.syncInterval);
              window.__cbCredentialMaskRuntime.syncInterval = null;
            }
            if (window.__cbCredentialMaskRuntime.scanInterval) {
              clearInterval(window.__cbCredentialMaskRuntime.scanInterval);
              window.__cbCredentialMaskRuntime.scanInterval = null;
            }
            if (window.__cbCredentialMaskRuntime.observer) {
              window.__cbCredentialMaskRuntime.observer.disconnect();
              window.__cbCredentialMaskRuntime.observer = null;
            }
            window.__cbCredentialMaskRuntime.protectedFields = [];
          }
        })();
      `).catch(() => {});
    } else {
      // ALWAYS inject field masking (black bar) — independent of credentials
      injectFieldMasking();
      // Only fill credentials if they exist
      if (credentials && credentials.email && credentials.password && credentialStep < 2) {
        injectCredentials();
      }
    }
  });

  // Inject localStorage, sessionStorage, and credentials after DOM is ready
  browserView.webContents.on('dom-ready', () => {
    // Inject localStorage data
    if (lsData && typeof lsData === 'object') {
      const entries = Object.entries(lsData);
      if (entries.length > 0) {
        const script = entries
          .map(([k, v]) => {
            const key = k.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
            const val = String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
            return `try { localStorage.setItem('${key}', '${val}'); } catch {}`;
          })
          .join('\n');
        browserView.webContents.executeJavaScript(script).catch(() => {});
        console.log(`[site-window] Injected ${entries.length} localStorage items`);
      }
    }

    // Inject sessionStorage data
    if (ssData && typeof ssData === 'object') {
      const entries = Object.entries(ssData);
      if (entries.length > 0) {
        const script = entries
          .map(([k, v]) => {
            const key = k.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
            const val = String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
            return `try { sessionStorage.setItem('${key}', '${val}'); } catch {}`;
          })
          .join('\n');
        browserView.webContents.executeJavaScript(script).catch(() => {});
        console.log(`[site-window] Injected ${entries.length} sessionStorage items`);
      }
    }

    // Inject email/password credentials immediately (re-triggers on each page for multi-step)
    // Skip on Cloudflare challenge pages to keep challenge widgets interactive
    const domUrl = browserView.webContents.getURL();
    const domTitle = browserView.webContents.getTitle();
    const isDomChallenge = isCloudflareChallengePage(domUrl) || /cloudflare|challenge|captcha|turnstile|just a moment/i.test(domTitle || '');
    if (!isDomChallenge) {
      // ALWAYS inject field masking (black bar)
      injectFieldMasking();
      // Only fill credentials if they exist
      if (credentials && credentials.email && credentials.password && credentialStep < 2) {
        injectCredentials();
      }
    }
  });

  browserView.webContents.on('page-title-updated', (_event, title) => {
    state.pageTitle = title || site.name;
    sendState();
  });

  browserView.webContents.on('did-navigate', (_event, url) => {
    clearError();
    state.currentUrl = url || browserView.webContents.getURL() || state.currentUrl;
    state.pageTitle = browserView.webContents.getTitle() || site.name;
    syncNavigationState();
    refreshBrowserLayout();
    sendState();
  });

  browserView.webContents.on('did-navigate-in-page', (_event, url) => {
    state.currentUrl = url || browserView.webContents.getURL() || state.currentUrl;
    state.pageTitle = browserView.webContents.getTitle() || site.name;
    syncNavigationState();
    refreshBrowserLayout();
    sendState();
  });

  const downloadHandler = (_event, item) => {
    if (item.getWebContents() !== browserView.webContents) return;

    const fileName = item.getFilename();
    const downloadDir = ensureUserDownloadDir(userId);

    // Auto-generate unique file path to avoid conflicts and prevent showing other users' files
    let savePath = path.join(downloadDir, fileName);
    const ext = path.extname(fileName);
    const base = path.basename(fileName, ext);
    let counter = 1;
    while (fs.existsSync(savePath)) {
      savePath = path.join(downloadDir, `${base} (${counter})${ext}`);
      counter++;
    }

    console.log(`[site-window] Download auto-saving to: ${savePath}`);
    item.setSavePath(savePath);
    state.statusMessage = `Baixando: ${fileName}...`;
    sendState();

    item.on('updated', (_event, dlState) => {
      if (dlState === 'progressing') {
        const received = item.getReceivedBytes();
        const total = item.getTotalBytes();
        if (total > 0) {
          const pct = Math.round((received / total) * 100);
          state.statusMessage = `Baixando: ${fileName} (${pct}%)`;
        } else {
          state.statusMessage = `Baixando: ${fileName}...`;
        }
        sendState();
      }
    });

    item.once('done', (_event, dlState) => {
      if (dlState === 'completed') {
        state.statusMessage = `Download concluído: ${fileName}`;
        shell.showItemInFolder(savePath);
      } else {
        state.statusMessage = `Download cancelado: ${fileName}`;
      }
      sendState();
    });
  };

  // Handle downloads only for this BrowserView to avoid cross-user leakage (guard against duplicate)
  ses.removeListener('will-download', downloadHandler);
  ses.on('will-download', downloadHandler);

  browserView.webContents.on('did-fail-load', async (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame) return;

    // Ignore aborted navigations
    if (errorCode === -3) return;

    // Do not force downloads here — Chromium emits will-download for real files.
    // Forcing a second download on navigation errors was causing normal sites to be
    // treated like file downloads for some users.
    if (errorCode === -2 && validatedURL && looksLikeDownloadUrl(validatedURL)) {
      state.loading = false;
      state.statusMessage = 'Aguardando download...';
      syncNavigationState();
      sendState();
      return;
    }

    const failedUrl = validatedURL || state.currentUrl || site.url;

    if (errorCode === -2 && !browserView.webContents.__cbCompatibilityMode) {
      console.log(`[site-window] Retrying ${failedUrl} in compatibility mode (recreating BrowserView)`);
      state.statusMessage = 'Site sensível detectado, tentando modo compatível...';
      sendState();

      // Remove old BrowserView
      try {
        if (typeof siteWindow.removeBrowserView === 'function') {
          siteWindow.removeBrowserView(browserView);
        }
        if (!browserView.webContents.isDestroyed()) {
          browserView.webContents.close();
        }
      } catch (e) {
        console.warn('[site-window] Error removing old BrowserView:', e.message);
      }

      // Create new BrowserView with relaxed security for compatibility
      browserViewAttached = false;
      browserView = createBrowserView(partitionName, true);

      // Re-apply runtime mask and hardening
      applyRuntimeMask(browserView.webContents);
      hardenWebContents(browserView.webContents, openUrlInsideBrowser);
      configureRequestHeaders(ses, partitionName);

      // Re-bind essential events on new BrowserView
      bindBrowserViewEvents();

      attachBrowserView();
      refreshBrowserLayout();
      loadTargetUrl(failedUrl);
      return;
    }

    // Proxy connection errors: -120 (SOCKS), -130 (proxy connection), -111 (tunnel failed)
    const proxyErrors = [-120, -130, -111, -118, -119];
    if (proxy && !proxyDisabled && proxyErrors.includes(errorCode)) {
      console.log(`[site-window] Proxy failed (${errorCode}), falling back to direct connection`);
      proxyDisabled = true;
      state.statusMessage = 'Proxy falhou, tentando conexão direta...';
      sendState();

      try {
        await ses.setProxy({ proxyRules: '' });
        const retryUrl = failedUrl;
        browserView.webContents.loadURL(retryUrl, { userAgent }).catch((err) => {
          if (isAbortedNavigationError(err)) {
            state.loading = false;
            state.statusMessage = 'Download iniciado';
            sendState();
            return;
          }
          showError(err.message, retryUrl);
        });
        return;
      } catch (proxyErr) {
        console.error('[site-window] Failed to disable proxy:', proxyErr);
      }
    }

    console.log(`[site-window] Keeping navigation inside Creative Box for ${failedUrl} (error ${errorCode}: ${errorDescription})`);
    showError(`Não foi possível carregar este site no navegador portátil interno. ${errorDescription} (${errorCode})`, failedUrl);
  });
  } // end bindBrowserViewEvents

  bindBrowserViewEvents();

  siteWindow.on('resize', updateBrowserBounds);
  siteWindow.on('maximize', updateBrowserBounds);
  siteWindow.on('unmaximize', updateBrowserBounds);

  siteWindow.on('closed', () => {
    ses.removeListener('will-download', downloadHandler);
    if (!browserView.webContents.isDestroyed()) {
      browserView.webContents.close();
    }
    if (typeof onClosed === 'function') onClosed();
  });

  await siteWindow.loadFile(path.join(__dirname, 'site-browser.html'), {
    query: {
      siteName: site.name,
      siteUrl: site.url,
    },
  });

  return {
    window: siteWindow,
    session: ses,
    partitionName,
    goBack: () => {
      if (browserView.webContents.canGoBack()) browserView.webContents.goBack();
    },
    goForward: () => {
      if (browserView.webContents.canGoForward()) browserView.webContents.goForward();
    },
    reload: () => {
      clearError();
      credentialStep = 0;
      updateBrowserBounds();
      browserView.webContents.reload();
    },
    retry: () => loadTargetUrl(state.errorUrl || state.currentUrl || site.url),
    navigate: (targetUrl) => openUrlInsideBrowser(targetUrl),
  };
}

module.exports = {
  createSiteWindow,
  registerWebViewHandlers,
};