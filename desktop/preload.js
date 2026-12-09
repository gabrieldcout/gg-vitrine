const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('gg', {
  state: () => ipcRenderer.invoke('state'),
  printers: () => ipcRenderer.invoke('printers'),
  login: (email, password) => ipcRenderer.invoke('login', email, password),
  logout: () => ipcRenderer.invoke('logout'),
  saveSettings: (s) => ipcRenderer.invoke('save-settings', s),
  testPrint: () => ipcRenderer.invoke('test-print'),
  onState: (fn) => ipcRenderer.on('state', (_e, s) => fn(s)),
})
