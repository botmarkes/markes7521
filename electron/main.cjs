const { app, BrowserWindow, ipcMain, Menu, session } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const { spawn } = require('child_process');
const path = require('path');
const os = require('os');
const { pathToFileURL } = require('url');
const { createSiteWindow, registerWebViewHandlers } = require('./site-window.cjs');
const { isPortableChromeAvailable, launchPortableChrome } = require('./portable-chrome.cjs');

// ─── Configuration Flags ────────────────────────────────────────────────────
// When true (default), always use the internal BrowserView engine.
// When false, allow portable/system Chrome if available.
const FORCE_INTERNAL_BROWSER = true;

// Disable GPU acceleration to prevent black screens
app.disableHardwareAcceleration();

let mainWindow;
const STARTUP_LOG_PATH = path.join(os.tmpdir(), 'creativebox-startup.log');

// Backend config
const SUPABASE_URL = 'https://golbxitqzygpwyofgvey.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdvbGJ4aXRxenlncHd5b2ZndmV5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU3ODExMDQsImV4cCI6MjA5MTM1NzEwNH0.h1pQhJAq8UFB_XJb3lwPQMAGGGI1s8wq7Ze4SC9nvNU';
const REMOTE_RENDERER_CONFIG_URL = `${SUPABASE_URL}/functions/v1/get-app-config`;
const REMOTE_RENDERER_FETCH_TIMEOUT_MS = 4000;

const siteWindows = new Map();
const loadedExtensions = new Map();

async function clearUserScopedSessions(userId) {
  if (!userId) return { cleared: 0 };

  const marker = `persist:cb-v2-user-${userId}-site-`;
  let cleared = 0;

  try {
    const partitions = session.getAllSessions();
    for (const ses of partitions) {
      const partitionName = typeof ses.getPartition === 'function' ? ses.getPartition() : '';
      if (!partitionName || !partitionName.startsWith(marker)) continue;
      await ses.clearStorageData();
      await ses.clearCache();
      cleared += 1;
    }
  } catch (error) {
    console.warn('[clear-user-scoped-sessions] Failed:', error?.message || error);
  }

  return { cleared };
}

function getSiteControllerBySender(sender) {
  const window = BrowserWindow.fromWebContents(sender);
  if (!window) return null;
  for (const controller of siteWindows.values()) {
    if (controller.window === window) return controller;
  }
  return null;
}

registerWebViewHandlers(app);

// ─── Logging ────────────────────────────────────────────────────────────────

function logStartup(message, extra) {
  const line = `[${new Date().toISOString()}] ${message}${extra ? ` ${extra}` : ''}\n`;
  try { fs.appendFileSync(STARTUP_LOG_PATH, line, 'utf8'); } catch {}
  console.log(line.trim());
}

process.on('uncaughtException', (error) => {
  logStartup('uncaughtException', error?.stack || error?.message || String(error));
});

process.on('unhandledRejection', (reason) => {
  logStartup('unhandledRejection', reason instanceof Error ? reason.stack || reason.message : String(reason));
});

// ─── Renderer file preparation ──────────────────────────────────────────────

function getDistPaths() {
  return {
    distDir: path.join(__dirname, '..', 'dist'),
    indexPath: path.join(__dirname, '..', 'dist', 'index.html'),
  };
}

function getRendererBuildSignature(distDir) {
  try {
    if (!fs.existsSync(distDir)) return 'missing';
    const hash = crypto.createHash('sha256');
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else {
          hash.update(path.relative(distDir, full));
          hash.update(fs.readFileSync(full));
        }
      }
    };
    walk(distDir);
    return hash.digest('hex').slice(0, 16);
  } catch {
    return 'error';
  }
}

function prepareRendererFiles() {
  const { distDir, indexPath } = getDistPaths();

  if (!app.isPackaged) {
    logStartup('dev-mode', indexPath);
    return { distDir, indexPath, source: 'dev' };
  }

  try {
    const sig = getRendererBuildSignature(distDir);
    const runtimeDir = path.join(app.getPath('userData'), `renderer-dist-${sig}`);
    const runtimeIndex = path.join(runtimeDir, 'index.html');

    if (!fs.existsSync(runtimeIndex)) {
      logStartup('copying-dist', `${distDir} -> ${runtimeDir}`);
      fs.rmSync(runtimeDir, { recursive: true, force: true });
      fs.mkdirSync(runtimeDir, { recursive: true });
      fs.cpSync(distDir, runtimeDir, { recursive: true, force: true });
    }

    // Cleanup old copies
    try {
      const activeBase = path.basename(runtimeDir);
      for (const entry of fs.readdirSync(app.getPath('userData'), { withFileTypes: true })) {
        if (entry.isDirectory() && entry.name.startsWith('renderer-dist-') && entry.name !== activeBase) {
          fs.rmSync(path.join(app.getPath('userData'), entry.name), { recursive: true, force: true });
        }
      }
    } catch {}

    logStartup('renderer-ready', runtimeIndex);
    return { distDir: runtimeDir, indexPath: runtimeIndex, source: `runtime:${sig}` };
  } catch (error) {
    logStartup('fallback-to-asar', error?.message || String(error));
    return { distDir, indexPath, source: 'asar-fallback' };
  }
}

// ─── Utilities ──────────────────────────────────────────────────────────────

function spawnDetached(command, args = []) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { detached: true, stdio: 'ignore' });
    child.once('error', reject);
    child.once('spawn', () => { child.unref(); resolve(); });
  });
}

async function openUrlInChrome(url) {
  // Open in a normal full Google Chrome window (with address bar, tabs, bookmarks)
  const chromeArgs = ['--new-window', `--window-size=1280,900`, url];

  if (process.platform === 'darwin') {
    await spawnDetached('open', ['-a', 'Google Chrome', '--args', ...chromeArgs]);
    return;
  }
  if (process.platform === 'win32') {
    const candidates = [
      process.env['PROGRAMFILES'] && `${process.env['PROGRAMFILES']}\\Google\\Chrome\\Application\\chrome.exe`,
      process.env['PROGRAMFILES(X86)'] && `${process.env['PROGRAMFILES(X86)']}\\Google\\Chrome\\Application\\chrome.exe`,
      process.env['LOCALAPPDATA'] && `${process.env['LOCALAPPDATA']}\\Google\\Chrome\\Application\\chrome.exe`,
    ].filter(Boolean);
    for (const exe of candidates) {
      if (fs.existsSync(exe)) { await spawnDetached(exe, chromeArgs); return; }
    }
    throw new Error('Google Chrome não encontrado.');
  }
  for (const cmd of ['google-chrome', 'google-chrome-stable', 'chromium-browser', 'chromium']) {
    try { await spawnDetached(cmd, chromeArgs); return; } catch {}
  }
  throw new Error('Google Chrome não encontrado.');
}

// All sites open inside the portable internal browser (BrowserView)
function shouldOpenInExternalChrome(_rawUrl) {
  return false;
}

function buildFatalHtml(title, message) {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="UTF-8"/><style>
    :root{color-scheme:dark}*{box-sizing:border-box}
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0a0a0a;color:#ededed;font-family:system-ui,sans-serif;padding:24px}
    .c{width:min(100%,560px);background:#141414;border:1px solid #333;border-radius:16px;padding:28px;text-align:center}
    .b{display:inline-block;padding:4px 12px;border-radius:999px;background:rgba(220,38,38,.12);color:#ef4444;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.08em}
    h1{font-size:1.25rem;margin:16px 0 8px}p{margin:0;color:#888;line-height:1.6;white-space:pre-wrap;font-size:13px}
  </style></head><body><div class="c"><div class="b">Creative Box</div><h1>${title}</h1><p>${message}</p>
  <p style="margin-top:16px;font-size:12px">Log: ${STARTUP_LOG_PATH}</p></div></body></html>`;
}

function isValidRemoteRendererUrl(value) {
  if (!value || typeof value !== 'string') return false;

  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:') return true;
    return !app.isPackaged && parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function appendCacheBust(url, value) {
  try {
    const parsed = new URL(url);
    parsed.searchParams.set('cb_shell', value);
    return parsed.toString();
  } catch {
    return url;
  }
}

async function fetchRemoteRendererConfig() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REMOTE_RENDERER_FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(REMOTE_RENDERER_CONFIG_URL, {
      headers: {
        apikey: SUPABASE_ANON_KEY,
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function resolveRendererTarget() {
  try {
    const remoteConfig = await fetchRemoteRendererConfig();
    const remoteRendererUrl = isValidRemoteRendererUrl(remoteConfig?.remoteRendererUrl)
      ? remoteConfig.remoteRendererUrl
      : null;

    if (remoteConfig?.useRemoteRenderer !== false && remoteRendererUrl) {
      logStartup('remote-renderer-enabled', remoteRendererUrl);
      return {
        indexPath: remoteRendererUrl,
        loadUrl: remoteRendererUrl,
        source: `remote:${remoteConfig?.version || 'cloud'}`,
      };
    }

    logStartup('remote-renderer-disabled', JSON.stringify({
      useRemoteRenderer: remoteConfig?.useRemoteRenderer,
      hasRemoteRendererUrl: Boolean(remoteRendererUrl),
    }));
  } catch (error) {
    logStartup('remote-renderer-fallback', error?.message || String(error));
  }

  const rendererFiles = prepareRendererFiles();
  return {
    ...rendererFiles,
    loadUrl: pathToFileURL(rendererFiles.indexPath).toString(),
  };
}

async function showFatalWindow(title, message) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    await mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(buildFatalHtml(title, message))}`);
    mainWindow.show();
  } catch {}
}

// ─── Admin Extensions ───────────────────────────────────────────────────────

function getExtensionsDir() {
  return path.join(app.getPath('userData'), 'admin-extensions');
}

function getSessionExtensionApi(ses) {
  const api = ses?.extensions ?? ses;

  return {
    loadExtension: typeof api?.loadExtension === 'function' ? api.loadExtension.bind(api) : null,
    removeExtension: typeof api?.removeExtension === 'function' ? api.removeExtension.bind(api) : null,
    getAllExtensions: typeof api?.getAllExtensions === 'function' ? api.getAllExtensions.bind(api) : null,
  };
}

async function listLoadedAdminExtensions(ses) {
  const { getAllExtensions } = getSessionExtensionApi(ses);
  if (!getAllExtensions) return [];

  try {
    const loaded = await Promise.resolve(getAllExtensions());
    const extensions = Array.isArray(loaded) ? loaded : Object.values(loaded || {});
    const baseDir = getExtensionsDir();

    return extensions.filter((ext) => typeof ext?.path === 'string' && ext.path.startsWith(baseDir));
  } catch {
    return [];
  }
}

async function downloadAndExtractExtension(downloadUrl, extensionId) {
  const extensionsDir = getExtensionsDir();
  await fs.promises.mkdir(extensionsDir, { recursive: true }).catch(() => {});
  const extDir = path.join(extensionsDir, extensionId);
  const zipPath = path.join(extensionsDir, `${extensionId}.zip`);
  const manifestPath = path.join(extDir, 'manifest.json');

  if (fs.existsSync(manifestPath)) return extDir;

  const response = await fetch(downloadUrl);
  if (!response.ok) throw new Error(`Download failed: ${response.status}`);
  await fs.promises.writeFile(zipPath, Buffer.from(await response.arrayBuffer()));
  await fs.promises.mkdir(extDir, { recursive: true });

  await new Promise((resolve, reject) => {
    const [cmd, args] = process.platform === 'win32'
      ? ['powershell', ['-Command', `Expand-Archive -Path "${zipPath}" -DestinationPath "${extDir}" -Force`]]
      : ['unzip', ['-o', zipPath, '-d', extDir]];
    const child = spawn(cmd, args, { stdio: 'ignore' });
    child.once('error', reject);
    child.once('close', (code) => code === 0 ? resolve() : reject(new Error(`Exit ${code}`)));
  });

  try { await fs.promises.unlink(zipPath); } catch {}

  if (!fs.existsSync(manifestPath)) {
    const entries = await fs.promises.readdir(extDir, { withFileTypes: true });
    const subDir = entries.find(e => e.isDirectory());
    if (subDir) {
      const subManifest = path.join(extDir, subDir.name, 'manifest.json');
      if (fs.existsSync(subManifest)) {
        const subPath = path.join(extDir, subDir.name);
        for (const entry of await fs.promises.readdir(subPath)) {
          await fs.promises.rename(path.join(subPath, entry), path.join(extDir, entry));
        }
        await fs.promises.rmdir(subPath).catch(() => {});
      }
    }
  }

  return extDir;
}

async function fetchAndLoadAdminExtensions(ses, accessToken, partitionName, siteId) {
  try {
    const requestUrl = new URL(`${SUPABASE_URL}/functions/v1/get-extensions`);
    if (siteId) {
      requestUrl.searchParams.set('site_id', siteId);
    }

    console.log(`[extensions] Fetching extensions from: ${requestUrl.toString()}`);
    const response = await fetch(requestUrl, {
      headers: { 'Authorization': `Bearer ${accessToken}`, 'apikey': SUPABASE_ANON_KEY },
    });
    if (!response.ok) {
      console.warn(`[extensions] API returned ${response.status}: ${await response.text().catch(() => 'no body')}`);
      loadedExtensions.set(partitionName, []);
      return;
    }
    const { extensions = [] } = await response.json();
    console.log(`[extensions] API returned ${extensions.length} extension(s)`);

    if (extensions.length === 0) {
      loadedExtensions.set(partitionName, []);
      return;
    }

    const extensionApi = getSessionExtensionApi(ses);
    console.log(`[extensions] Extension API available: loadExtension=${!!extensionApi.loadExtension}, removeExtension=${!!extensionApi.removeExtension}, getAllExtensions=${!!extensionApi.getAllExtensions}`);

    if (!extensionApi.loadExtension) {
      console.error('[extensions] session.loadExtension is not available! Extensions cannot be loaded.');
      loadedExtensions.set(partitionName, []);
      return;
    }

    const preparedExtensions = [];

    for (const ext of extensions) {
      if (!ext.downloadUrl) {
        console.warn(`[extensions] ${ext.name}: no downloadUrl`);
        continue;
      }
      try {
        console.log(`[extensions] Downloading: ${ext.name} (${ext.id})`);
        const extDir = await downloadAndExtractExtension(ext.downloadUrl, ext.id);
        const manifestPath = path.join(extDir, 'manifest.json');
        if (fs.existsSync(manifestPath)) {
          const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
          console.log(`[extensions] ${ext.name}: manifest found (manifest_version: ${manifest.manifest_version}, name: ${manifest.name})`);
          preparedExtensions.push({ ...ext, extDir });
        } else {
          console.error(`[extensions] ${ext.name}: manifest.json NOT found at ${manifestPath}`);
          // List directory contents for debugging
          try {
            const contents = fs.readdirSync(extDir);
            console.log(`[extensions] ${ext.name}: directory contents: ${contents.join(', ')}`);
          } catch {}
        }
      } catch (err) {
        console.error(`[extensions] Failed to download/extract ${ext.name}:`, err.message);
      }
    }

    console.log(`[extensions] ${preparedExtensions.length} extension(s) prepared for loading`);

    const desiredPaths = new Set(preparedExtensions.map((ext) => ext.extDir));
    const currentlyLoaded = await listLoadedAdminExtensions(ses);
    const loadedByPath = new Map(currentlyLoaded.map((ext) => [ext.path, ext]));

    if (extensionApi.removeExtension) {
      for (const ext of currentlyLoaded) {
        if (desiredPaths.has(ext.path)) continue;

        try {
          await Promise.resolve(extensionApi.removeExtension(ext.id));
          console.log(`[extensions] Unloaded: ${ext.name || ext.id}`);
        } catch (err) {
          console.warn(`[extensions] Failed to unload ${ext.name || ext.id}:`, err.message);
        }
      }
    }

    const loaded = [];
    for (const ext of preparedExtensions) {
      if (loadedByPath.has(ext.extDir)) {
        const existingName = loadedByPath.get(ext.extDir)?.name || ext.name;
        console.log(`[extensions] Already loaded: ${existingName}`);
        loaded.push(existingName);
        continue;
      }

      try {
        console.log(`[extensions] Loading extension from: ${ext.extDir}`);
        const loadedExtension = await Promise.resolve(
          extensionApi.loadExtension(ext.extDir, { allowFileAccess: true })
        );
        console.log(`[extensions] ✅ Successfully loaded: ${loadedExtension?.name || ext.name} (id: ${loadedExtension?.id})`);
        loaded.push(loadedExtension?.name || ext.name);
      } catch (err) {
        console.error(`[extensions] ❌ Failed to load ${ext.name}:`, err.message, err.stack);
      }
    }

    loadedExtensions.set(partitionName, loaded);
    console.log(`[extensions] Final loaded extensions for ${partitionName}: [${loaded.join(', ')}]`);
  } catch (err) {
    console.error('[extensions] Unexpected error:', err.message, err.stack);
    loadedExtensions.set(partitionName, []);
  }
}

// ─── Window creation ────────────────────────────────────────────────────────

async function createWindow() {
  let rendererTarget = await resolveRendererTarget();

  logStartup('createWindow', JSON.stringify({
    isPackaged: app.isPackaged,
    source: rendererTarget.source,
    indexPath: rendererTarget.indexPath,
  }));

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: 'Creative Box',
    icon: path.join(__dirname, '..', 'public', 'pwa-512x512.png'),
    backgroundColor: '#0a0a0a',
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false,
      allowRunningInsecureContent: true,
        preload: path.join(__dirname, 'preload.cjs'),
    },
    autoHideMenuBar: true,
  });

  Menu.setApplicationMenu(null);

  if (rendererTarget.source.startsWith('remote:')) {
    try {
      await mainWindow.webContents.session.clearCache();
      await mainWindow.webContents.session.clearStorageData({ storages: ['serviceworkers'] });
      rendererTarget = {
        ...rendererTarget,
        loadUrl: appendCacheBust(rendererTarget.loadUrl, `${Date.now()}`),
      };
      logStartup('remote-renderer-cache-busted', rendererTarget.loadUrl);
    } catch (error) {
      logStartup('remote-renderer-cache-bust-failed', error?.message || String(error));
    }
  }

  let windowShown = false;
  const showWindow = () => {
    if (!mainWindow || mainWindow.isDestroyed() || windowShown) return;
    windowShown = true;
    mainWindow.show();
  };

  mainWindow.webContents.on('did-finish-load', () => {
    logStartup('did-finish-load');
    showWindow();
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    if (errorCode === -3) return;
    logStartup('did-fail-load', JSON.stringify({ errorCode, errorDescription, validatedURL }));
    showWindow();
    void showFatalWindow('Falha ao abrir', `Código: ${errorCode}\n${errorDescription}\nURL: ${validatedURL || rendererTarget.indexPath}`);
  });

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    logStartup('render-process-gone', JSON.stringify(details));
    showWindow();
    void showFatalWindow('Processo gráfico encerrado', `Motivo: ${details.reason || 'desconhecido'}\nCódigo: ${details.exitCode ?? '?'}`);
  });

  mainWindow.webContents.on('unresponsive', () => {
    console.error('[main-window] Renderer unresponsive');
  });

  mainWindow.webContents.on('console-message', (_event, level, message, line, sourceId) => {
    console.log(`[renderer:${level}] ${message} (${sourceId}:${line})`);
  });

  if (rendererTarget.source.startsWith('runtime:') || rendererTarget.source === 'asar-fallback' || rendererTarget.source === 'dev') {
    if (!fs.existsSync(rendererTarget.indexPath)) {
      logStartup('missing-index', rendererTarget.indexPath);
      showWindow();
      void showFatalWindow('Build ausente', `Arquivo não encontrado: ${rendererTarget.indexPath}\nOrigem: ${rendererTarget.source}`);
      return;
    }
  }

  mainWindow.loadURL(rendererTarget.loadUrl).catch((error) => {
    logStartup('loadURL-error', error?.message || String(error));
    showWindow();
    void showFatalWindow('Falha ao carregar', `${error.message || String(error)}\nOrigem: ${rendererTarget.source}`);
  });

  mainWindow.once('ready-to-show', showWindow);
  setTimeout(showWindow, 3000);

  mainWindow.on('closed', () => {
    mainWindow = null;
    for (const [, controller] of siteWindows) {
      if (!controller.window.isDestroyed()) controller.window.close();
    }
    siteWindows.clear();
  });
}

// ─── IPC Handlers ───────────────────────────────────────────────────────────

ipcMain.handle('open-site', async (event, { siteId, accessToken, userId, targetUrl }) => {
  try {
    if (!userId) {
      return { success: false, error: 'Sessão do usuário não identificada.' };
    }

    // Key by userId+siteId to isolate windows per user (prevents cross-user window reuse on same machine)
    const windowKey = `${userId}-${siteId}`;
    if (siteWindows.has(windowKey)) {
      const existing = siteWindows.get(windowKey);
      if (!existing.window.isDestroyed()) {
        if (targetUrl && typeof existing.navigate === 'function') {
          existing.navigate(targetUrl);
        }
        existing.window.focus();
        return { success: true, reused: true };
      }
      siteWindows.delete(windowKey);
    }

    const response = await fetch(`${SUPABASE_URL}/functions/v1/get-sites?site_id=${siteId}`, {
      headers: { 'Authorization': `Bearer ${accessToken}`, 'apikey': SUPABASE_ANON_KEY },
    });

    if (!response.ok) return { success: false, error: `API error: ${response.status}` };

    const data = await response.json();
    const { site, cookies, localStorage, sessionStorage, credentials, proxy, browserConfig } = data;
    const siteToOpen = targetUrl ? { ...site, url: targetUrl } : site;

    if (!siteToOpen?.url) return { success: false, error: 'Site URL not found' };

    // ── Portable Chrome mode ──
    if (!FORCE_INTERNAL_BROWSER && isPortableChromeAvailable()) {
      console.log('[open-site] Using portable Chrome for:', siteToOpen.name);
      const chromeController = launchPortableChrome({
        siteId, userId, site: siteToOpen, cookies, localStorage, sessionStorage, proxy,
        onClosed: () => siteWindows.delete(windowKey),
      });
      const controller = {
        window: { isDestroyed: () => false, close: () => chromeController.kill(), focus: () => {} },
        navigate: chromeController.navigate,
        userId,
        goBack: () => {},
        goForward: () => {},
        reload: () => {},
        retry: () => {},
      };
      siteWindows.set(windowKey, controller);
      return { success: true, siteName: site.name, engine: 'portable-chrome' };
    }

    // ── Fallback: internal BrowserView ──
    const siteController = await createSiteWindow({
      siteId, userId, site: siteToOpen, cookies, localStorage, sessionStorage, credentials, proxy, browserConfig,
      onClosed: () => siteWindows.delete(windowKey),
      loadExtensions: async (ses, partitionName) => {
        await fetchAndLoadAdminExtensions(ses, accessToken, partitionName, siteId);
      },
    });

    siteController.userId = userId;
    siteWindows.set(windowKey, siteController);
    return { success: true, siteName: site.name, engine: 'browserview' };
  } catch (err) {
    console.error('[open-site] Error:', err);
    return { success: false, error: String(err) };
  }
});

ipcMain.handle('is-electron', () => true);
ipcMain.handle('get-browser-engine', () => {
  const chromeAvailable = !FORCE_INTERNAL_BROWSER && isPortableChromeAvailable();
  return {
    engine: chromeAvailable ? 'portable-chrome' : 'browserview',
    chromePath: chromeAvailable ? require('./portable-chrome.cjs').getChromePath() : null,
  };
});

ipcMain.handle('close-all-sites', () => {
  for (const [id, controller] of siteWindows) {
    if (!controller.window.isDestroyed()) controller.window.close();
    siteWindows.delete(id);
  }
  return { success: true };
});

ipcMain.on('site-browser:go-back', (event) => getSiteControllerBySender(event.sender)?.goBack());
ipcMain.on('site-browser:go-forward', (event) => getSiteControllerBySender(event.sender)?.goForward());
ipcMain.on('site-browser:reload', (event) => getSiteControllerBySender(event.sender)?.reload());
ipcMain.on('site-browser:retry', (event) => getSiteControllerBySender(event.sender)?.retry());
ipcMain.on('site-browser:navigate', (event, url) => getSiteControllerBySender(event.sender)?.navigate(url));

ipcMain.handle('clear-extension-cache', async () => {
  try {
    loadedExtensions.clear();
    const extDir = getExtensionsDir();
    await fs.promises.rm(extDir, { recursive: true, force: true });
    return { success: true };
  } catch (err) {
    return { success: false, error: String(err) };
  }
});

ipcMain.handle('clear-user-cache', async (_event, { userId }) => {
  try {
    if (!userId) return { success: false, error: 'No userId' };
    let cleared = 0;
    for (const [, controller] of siteWindows) {
      if (controller.userId === userId) {
        const ses = controller.window?.webContents?.session;
        if (ses) { await ses.clearStorageData(); await ses.clearCache(); cleared++; }
      }
    }

    const partitionResult = await clearUserScopedSessions(userId);
    return { success: true, cleared: cleared + partitionResult.cleared };
  } catch (err) {
    return { success: false, error: String(err) };
  }
});

// ─── App lifecycle ──────────────────────────────────────────────────────────

app.whenReady().then(createWindow);
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
