const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('monsterOven', {
  startEngine: () => ipcRenderer.invoke('engine:start'),
  version: () => ipcRenderer.invoke('version'),
  language: () => ipcRenderer.invoke('language:now'),
  chooseLanguage: (language) => ipcRenderer.invoke('language:choose', language),
});
