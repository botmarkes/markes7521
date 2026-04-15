const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: () => true,
  siteBrowser: {
    goBack: () => ipcRenderer.send('site-browser:go-back'),
    goForward: () => ipcRenderer.send('site-browser:go-forward'),
    reload: () => ipcRenderer.send('site-browser:reload'),
    retry: () => ipcRenderer.send('site-browser:retry'),
    navigate: (url) => ipcRenderer.send('site-browser:navigate', url),
    onStateChange: (callback) => {
      const handler = (_event, state) => callback(state);
      ipcRenderer.on('site-browser:state', handler);
      return () => ipcRenderer.removeListener('site-browser:state', handler);
    },
  },
});
