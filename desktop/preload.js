// The only desktop functions the app page gets: the window size preset (Settings > General), the
// administrator prompt that unlocks the licence details (Settings > About) and the subscription
// licence (Settings > Licence; the status itself comes from the engine).
// main.js checks the sender and the values; nothing else of Electron or Node.js is exposed.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mucDesktop', {
  getWindowSize: () => ipcRenderer.invoke('muc:get-window-size'),
  setWindowSize: (size) => ipcRenderer.invoke('muc:set-window-size', String(size)),
  unlockLicences: () => ipcRenderer.invoke('muc:unlock-licences'),
  activateLicense: (key) => ipcRenderer.invoke('muc:license-activate', String(key)),
  refreshLicense: () => ipcRenderer.invoke('muc:license-refresh'),
  deactivateLicense: () => ipcRenderer.invoke('muc:license-deactivate'),
});
