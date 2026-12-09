const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('gg', {
  state: () => ipcRenderer.invoke('state'),
  printers: () => ipcRenderer.invoke('printers'),
  login: (email, password) => ipcRenderer.invoke('login', email, password),
  logout: () => ipcRenderer.invoke('logout'),
  saveSettings: (s) => ipcRenderer.invoke('save-settings', s),
  setAutoAccept: (v) => ipcRenderer.invoke('auto-accept', v),
  testPrint: () => ipcRenderer.invoke('test-print'),
  accept: (id) => ipcRenderer.invoke('accept', id),
  reject: (id) => ipcRenderer.invoke('reject', id),
  printOrder: (id) => ipcRenderer.invoke('print-order', id),
  installUpdate: () => ipcRenderer.invoke('install-update'),
  onState: (fn) => ipcRenderer.on('state', (_e, s) => fn(s)),
  onRing: (fn) => ipcRenderer.on('ring', () => fn()),
})
