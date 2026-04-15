/* ═══════════════════════════════════════════════
   CreativeBox Browser v3 — Controller Script
   ═══════════════════════════════════════════════ */

(function () {
  'use strict';

  // ── Parse params ──
  const params = new URLSearchParams(window.location.search);
  const siteName = params.get('siteName') || 'Site';
  const siteUrl = params.get('siteUrl') || '';

  // ── DOM refs (matching new HTML element IDs) ──
  const $ = (id) => document.getElementById(id);
  const btnBack = $('back-btn');
  const btnForward = $('forward-btn');
  const btnReload = $('reload-btn');
  const btnRetry = $('btn-retry');
  const urlText = $('url-text');
  const tabTitle = $('tab-title');
  const activeTab = $('active-tab');
  const statusbar = $('statusbar');
  const statusText = $('status-text');
  const errorOverlay = $('error-overlay');
  const errorDesc = $('error-desc');
  const errorUrl = $('error-url');

  // ── Helpers ──
  function showStatus(visible, message) {
    if (statusbar) statusbar.dataset.visible = visible ? 'true' : 'false';
    if (message && statusText) statusText.textContent = message;
  }

  function showError(visible, message, url) {
    if (errorOverlay) errorOverlay.dataset.visible = visible ? 'true' : 'false';
    if (message && errorDesc) errorDesc.textContent = message;
    if (errorUrl) errorUrl.textContent = url || '';
  }

  function formatUrl(raw) {
    try {
      var u = new URL(raw);
      return u.hostname + (u.pathname === '/' ? '' : u.pathname);
    } catch (e) {
      return raw || '';
    }
  }

  // ── State sync ──
  function applyState(state) {
    state = state || {};

    var title = state.pageTitle || siteName;
    var url = state.currentUrl || siteUrl;

    if (tabTitle) tabTitle.textContent = title;
    document.title = title + ' — CreativeBox';
    if (urlText) urlText.textContent = formatUrl(url);

    if (btnBack) btnBack.disabled = !state.canGoBack;
    if (btnForward) btnForward.disabled = !state.canGoForward;

    if (state.loading) {
      if (activeTab) activeTab.classList.add('loading');
      showStatus(true, state.statusMessage || 'Carregando...');
    } else {
      if (activeTab) activeTab.classList.remove('loading');
      showStatus(false, 'Pronto');
    }

    showError(
      Boolean(state.error),
      state.errorMessage || 'O site não respondeu.',
      state.errorUrl || url
    );
  }

  // ── Initial state ──
  document.title = siteName + ' — CreativeBox';
  if (tabTitle) tabTitle.textContent = siteName;
  if (urlText) urlText.textContent = formatUrl(siteUrl);

  // ── Events ──
  if (btnBack) {
    btnBack.addEventListener('click', function () {
      if (window.electronAPI && window.electronAPI.siteBrowser) {
        window.electronAPI.siteBrowser.goBack();
      }
    });
  }

  if (btnForward) {
    btnForward.addEventListener('click', function () {
      if (window.electronAPI && window.electronAPI.siteBrowser) {
        window.electronAPI.siteBrowser.goForward();
      }
    });
  }

  if (btnReload) {
    btnReload.addEventListener('click', function () {
      showError(false);
      if (activeTab) activeTab.classList.add('loading');
      showStatus(true, 'Atualizando...');
      if (window.electronAPI && window.electronAPI.siteBrowser) {
        window.electronAPI.siteBrowser.reload();
      }
    });
  }

  if (btnRetry) {
    btnRetry.addEventListener('click', function () {
      showError(false);
      if (activeTab) activeTab.classList.add('loading');
      showStatus(true, 'Tentando novamente...');
      if (window.electronAPI && window.electronAPI.siteBrowser) {
        window.electronAPI.siteBrowser.retry();
      }
    });
  }

  // ── Realtime state from Electron ──
  var cleanup = null;
  if (window.electronAPI && window.electronAPI.siteBrowser && window.electronAPI.siteBrowser.onStateChange) {
    cleanup = window.electronAPI.siteBrowser.onStateChange(function (state) {
      applyState(state);
    });
  }

  window.addEventListener('beforeunload', function () {
    if (typeof cleanup === 'function') cleanup();
  });

  // ── Boot ──
  applyState({
    pageTitle: siteName,
    currentUrl: siteUrl,
    canGoBack: false,
    canGoForward: false,
    loading: true,
    error: false,
    statusMessage: 'Abrindo navegador...',
  });
})();
