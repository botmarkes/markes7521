const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  openSite: (siteId, accessToken, userId, targetUrl) => ipcRenderer.invoke('open-site', { siteId, accessToken, userId, targetUrl }),
  isElectron: () => ipcRenderer.invoke('is-electron'),
  closeAllSites: () => ipcRenderer.invoke('close-all-sites'),
  clearExtensionCache: () => ipcRenderer.invoke('clear-extension-cache'),
  clearUserCache: (userId) => ipcRenderer.invoke('clear-user-cache', { userId }),
  getBrowserEngine: () => ipcRenderer.invoke('get-browser-engine'),
});
