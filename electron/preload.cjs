// Preload for the main window: exposes a tiny bridge so app.js can talk to Electron.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('skyBridge', {
  send: (msg) => ipcRenderer.send('sky-msg', msg),
  on: (handler) => ipcRenderer.on('sky-msg', (_event, msg) => handler(msg)),
});