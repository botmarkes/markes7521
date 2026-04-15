/**
 * Portable Chrome Launcher
 * 
 * Detects and launches a portable Google Chrome executable
 * with proper session isolation and cookie injection.
 * 
 * Expected folder structure (next to the app executable):
 *   chrome-portable/
 *     chrome.exe          (Windows)
 *     chrome              (Linux)
 *     Google Chrome.app/  (macOS)
 * 
 * The module creates per-user profile directories for session isolation
 * and injects cookies via a temporary Chrome extension.
 */

const { app } = require('electron');
const { execFile, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

// ─── Paths ──────────────────────────────────────────────────────────────────

function getAppRoot() {
  if (app.isPackaged) {
    return path.dirname(app.getPath('exe'));
  }
  return path.resolve(__dirname, '..');
}

function getResourcesDir() {
  if (app.isPackaged) {
    return path.join(path.dirname(app.getPath('exe')), 'resources');
  }
  return path.resolve(__dirname, '..');
}

/**
 * Detect bundled browser first, then system Chrome, then portable folder.
 */
function getChromePath() {
  // 1. Try bundled browser inside resources/browsers/ (like competitor apps)
  const bundledChrome = getBundledChromePath();
  if (bundledChrome) return bundledChrome;

  // 2. Try system-installed Chrome
  const systemChrome = getSystemChromePath();
  if (systemChrome) return systemChrome;

  // 3. Fall back to chrome-portable/ folder next to exe
  return getPortableChromePath();
}

function getBundledChromePath() {
  const resourcesDir = getResourcesDir();
  const browsersDir = path.join(resourcesDir, 'browsers');

  if (process.platform === 'win32') {
    const candidates = [
      path.join(browsersDir, 'chrome.exe'),
      path.join(browsersDir, 'chrome-win', 'chrome.exe'),
      path.join(browsersDir, 'chrome-win64', 'chrome.exe'),
      path.join(browsersDir, 'Chrome-bin', 'chrome.exe'),
      path.join(browsersDir, 'Application', 'chrome.exe'),
      path.join(browsersDir, 'Google Chrome', 'Application', 'chrome.exe'),
      path.join(browsersDir, 'chromium', 'chrome.exe'),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) {
        console.log(`[chrome] Found bundled browser: ${c}`);
        return c;
      }
    }
  } else if (process.platform === 'darwin') {
    const candidates = [
      path.join(browsersDir, 'Google Chrome.app', 'Contents', 'MacOS', 'Google Chrome'),
      path.join(browsersDir, 'Chromium.app', 'Contents', 'MacOS', 'Chromium'),
      path.join(browsersDir, 'chrome'),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) {
        console.log(`[chrome] Found bundled browser: ${c}`);
        return c;
      }
    }
  } else {
    const candidates = [
      path.join(browsersDir, 'chrome'),
      path.join(browsersDir, 'chromium'),
      path.join(browsersDir, 'google-chrome'),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) {
        console.log(`[chrome] Found bundled browser: ${c}`);
        return c;
      }
    }
  }

  // Also scan subdirectories one level deep for chrome.exe
  try {
    if (fs.existsSync(browsersDir)) {
      for (const entry of fs.readdirSync(browsersDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const exeName = process.platform === 'win32' ? 'chrome.exe' : 'chrome';
        const candidate = path.join(browsersDir, entry.name, exeName);
        if (fs.existsSync(candidate)) {
          console.log(`[chrome] Found bundled browser in subdirectory: ${candidate}`);
          return candidate;
        }
      }
    }
  } catch {}

  return null;
}

function getSystemChromePath() {
  if (process.platform === 'win32') {
    const candidates = [
      path.join(process.env['PROGRAMFILES'] || 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(process.env['LOCALAPPDATA'] || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    ];
    for (const c of candidates) {
      if (c && fs.existsSync(c)) return c;
    }
  } else if (process.platform === 'darwin') {
    const candidates = [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      path.join(process.env.HOME || '', 'Applications', 'Google Chrome.app', 'Contents', 'MacOS', 'Google Chrome'),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) return c;
    }
  } else {
    const candidates = [
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/snap/bin/chromium',
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) return c;
    }
  }
  return null;
}

function getPortableChromePath() {
  const root = getAppRoot();
  const chromeDir = path.join(root, 'chrome-portable');

  if (process.platform === 'win32') {
    const candidates = [
      path.join(chromeDir, 'chrome.exe'),
      path.join(chromeDir, 'App', 'Chrome-bin', 'chrome.exe'),
      path.join(chromeDir, 'Application', 'chrome.exe'),
      path.join(chromeDir, 'GoogleChromePortable.exe'),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) return c;
    }
  } else if (process.platform === 'darwin') {
    const candidates = [
      path.join(chromeDir, 'Google Chrome.app', 'Contents', 'MacOS', 'Google Chrome'),
      path.join(chromeDir, 'Chromium.app', 'Contents', 'MacOS', 'Chromium'),
      path.join(chromeDir, 'chrome'),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) return c;
    }
  } else {
    const candidates = [
      path.join(chromeDir, 'chrome'),
      path.join(chromeDir, 'chromium'),
      path.join(chromeDir, 'google-chrome'),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) return c;
    }
  }
  return null;
}

function isPortableChromeAvailable() {
  return !!getChromePath();
}

// ─── Profile & Cookie Injection ─────────────────────────────────────────────

function sanitize(value, fallback = 'default') {
  return String(value || '')
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '') || fallback;
}

function getUserProfileDir(userId, siteId) {
  const base = path.join(app.getPath('userData'), 'chrome-profiles');
  const dir = path.join(base, sanitize(userId, 'user'), sanitize(siteId, 'site'));
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * Creates a temporary Chrome extension that sets cookies on load.
 * Returns the path to the extension directory.
 */
function createCookieInjectorExtension(profileDir, cookies, targetUrl) {
  const extDir = path.join(profileDir, '_cb_cookie_ext');
  fs.mkdirSync(extDir, { recursive: true });

  // Parse target origin
  let targetOrigin = '*://*/*';
  try {
    const u = new URL(targetUrl);
    targetOrigin = `${u.protocol}//${u.hostname}/*`;
  } catch {}

  const manifest = {
    manifest_version: 3,
    name: 'CreativeBox Cookie Injector',
    version: '1.0',
    permissions: ['cookies'],
    host_permissions: ['<all_urls>'],
    background: {
      service_worker: 'background.js',
    },
  };

  // Build cookie-setting script
  const cookieEntries = Array.isArray(cookies) ? cookies : [];
  const cookieStatements = cookieEntries.map((c) => {
    const cookie = {
      url: targetUrl,
      name: c.name,
      value: c.value,
    };
    if (c.domain) cookie.domain = c.domain;
    if (c.path) cookie.path = c.path;
    if (c.secure !== undefined) cookie.secure = c.secure;
    if (c.httpOnly !== undefined) cookie.httpOnly = c.httpOnly;
    if (c.sameSite) cookie.sameSite = c.sameSite;
    if (c.expirationDate) cookie.expirationDate = c.expirationDate;
    return `chrome.cookies.set(${JSON.stringify(cookie)})`;
  });

  const backgroundJs = `
// CreativeBox Cookie Injector - auto-generated
async function injectCookies() {
  try {
    await Promise.allSettled([
      ${cookieStatements.join(',\n      ')}
    ]);
    console.log('[CB] ${cookieEntries.length} cookies injected');
  } catch (e) {
    console.error('[CB] Cookie injection error:', e);
  }
}
chrome.runtime.onInstalled.addListener(() => { injectCookies(); });
chrome.runtime.onStartup.addListener(() => { injectCookies(); });
injectCookies();
`;

  fs.writeFileSync(path.join(extDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  fs.writeFileSync(path.join(extDir, 'background.js'), backgroundJs);

  return extDir;
}

/**
 * Creates a temporary Chrome extension that injects localStorage/sessionStorage.
 */
function createStorageInjectorExtension(profileDir, lsData, ssData, targetUrl) {
  if ((!lsData || Object.keys(lsData).length === 0) && (!ssData || Object.keys(ssData).length === 0)) {
    return null;
  }

  const extDir = path.join(profileDir, '_cb_storage_ext');
  fs.mkdirSync(extDir, { recursive: true });

  let matchPattern = '<all_urls>';
  try {
    const u = new URL(targetUrl);
    matchPattern = `${u.protocol}//${u.hostname}/*`;
  } catch {}

  const manifest = {
    manifest_version: 3,
    name: 'CreativeBox Storage Injector',
    version: '1.0',
    content_scripts: [
      {
        matches: [matchPattern],
        js: ['content.js'],
        run_at: 'document_start',
      },
    ],
  };

  const contentJs = `
// CreativeBox Storage Injector - auto-generated
(function() {
  try {
    const ls = ${JSON.stringify(lsData || {})};
    for (const [k, v] of Object.entries(ls)) {
      try { localStorage.setItem(k, v); } catch {}
    }
  } catch {}
  try {
    const ss = ${JSON.stringify(ssData || {})};
    for (const [k, v] of Object.entries(ss)) {
      try { sessionStorage.setItem(k, v); } catch {}
    }
  } catch {}
})();
`;

  fs.writeFileSync(path.join(extDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  fs.writeFileSync(path.join(extDir, 'content.js'), contentJs);

  return extDir;
}

// ─── Launch ─────────────────────────────────────────────────────────────────

/**
 * Launch portable Chrome for a site.
 * 
 * @param {Object} options
 * @param {string} options.siteId
 * @param {string} options.userId
 * @param {Object} options.site - { name, url }
 * @param {Array}  options.cookies - Array of cookie objects
 * @param {Object} options.localStorage - key/value pairs
 * @param {Object} options.sessionStorage - key/value pairs
 * @param {Object} options.proxy - { host, port, type, account, password }
 * @param {Function} options.onClosed - callback when Chrome closes
 * @returns {{ process, profileDir, navigate, kill }}
 */
function launchPortableChrome({ siteId, userId, site, cookies, localStorage: lsData, sessionStorage: ssData, proxy, onClosed }) {
  const chromePath = getChromePath();
  if (!chromePath) {
    throw new Error('Chrome not found. Install Google Chrome or place it in the "chrome-portable" folder next to the app.');
  }

  const isSystemChrome = !!getSystemChromePath() && chromePath === getSystemChromePath();
  const targetUrl = site.url;

  // Always use isolated profile for session isolation and cookie injection
  const profileDir = getUserProfileDir(userId, siteId);

  // Build Chrome flags
  const args = [
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-default-apps',
    '--disable-sync',
    '--disable-blink-features=AutomationControlled',
    '--new-window',
    '--lang=pt-BR',
    `--window-size=1280,800`,
  ];

  // Collect extensions to load (cookies + storage injection)
  const extensionPaths = [];

  if (cookies && cookies.length > 0) {
    const cookieExtDir = createCookieInjectorExtension(profileDir, cookies, targetUrl);
    extensionPaths.push(cookieExtDir);
  }

  const storageExtDir = createStorageInjectorExtension(profileDir, lsData, ssData, targetUrl);
  if (storageExtDir) {
    extensionPaths.push(storageExtDir);
  }

  if (extensionPaths.length > 0) {
    args.push(`--load-extension=${extensionPaths.join(',')}`);
  }

  // Proxy configuration
  if (proxy && proxy.host && proxy.port) {
    const proxyType = (proxy.type || 'http').toLowerCase();
    const scheme = proxyType === 'socks5' ? 'socks5' : 'http';
    args.push(`--proxy-server=${scheme}://${proxy.host}:${proxy.port}`);
  }

  // Add the target URL as the last argument
  args.push(targetUrl);

  console.log(`[chrome] Launching ${isSystemChrome ? 'system' : 'portable'} Chrome: ${chromePath}`);
  console.log(`[chrome] Profile: ${profileDir}`);
  console.log(`[chrome] URL: ${targetUrl}`);

  const chromeProcess = spawn(chromePath, args, {
    detached: false,
    stdio: 'ignore',
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: undefined,
      ELECTRON_NO_ASAR: undefined,
    },
  });

  chromeProcess.on('error', (err) => {
    console.error('[chrome] Launch error:', err.message);
  });

  chromeProcess.on('exit', (code, signal) => {
    console.log(`[chrome] Exited: code=${code}, signal=${signal}`);
    if (typeof onClosed === 'function') onClosed();
  });

  return {
    process: chromeProcess,
    profileDir,
    navigate: (url) => {
      try {
        const navArgs = [`--user-data-dir=${profileDir}`, url];
        spawn(chromePath, navArgs, {
          detached: true,
          stdio: 'ignore',
        }).unref();
      } catch (err) {
        console.error('[chrome] Navigate error:', err.message);
      }
    },
    kill: () => {
      try {
        chromeProcess.kill();
      } catch {}
    },
  };
}

module.exports = {
  isPortableChromeAvailable,
  getChromePath,
  launchPortableChrome,
};
