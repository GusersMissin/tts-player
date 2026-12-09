const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tts', {
  synthesize: (text) => ipcRenderer.invoke('tts', text),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (s) => ipcRenderer.invoke('settings:set', s),
  systemVoices: () => ipcRenderer.invoke('system:voices'),
  downloadModel: () => ipcRenderer.invoke('supertonic:download'),
  deleteModel: () => ipcRenderer.invoke('supertonic:delete'),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  onModelProgress: (cb) => ipcRenderer.on('supertonic:progress', (_e, p) => cb(p)),
});
