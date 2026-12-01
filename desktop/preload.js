// MUC: the only desktop functions the app page gets: the window size preset (Settings > General)
// and the administrator prompt that unlocks the licence details (Settings > About).
// main.js checks the sender and the values; nothing else of Electron or Node.js is exposed.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mucDesktop', {
  getWindowSize: () => ipcRenderer.invoke('muc:get-window-size'),
  setWindowSize: (size) => ipcRenderer.invoke('muc:set-window-size', String(size)),
  unlockLicences: () => ipcRenderer.invoke('muc:unlock-licences'),
});
