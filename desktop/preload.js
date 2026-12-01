// MUC: the only desktop function the app page gets: the window size preset (Settings > General).
// main.js checks the sender and the value; nothing else of Electron or Node.js is exposed.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mucDesktop', {
  getWindowSize: () => ipcRenderer.invoke('muc:get-window-size'),
  setWindowSize: (size) => ipcRenderer.invoke('muc:set-window-size', String(size)),
});
