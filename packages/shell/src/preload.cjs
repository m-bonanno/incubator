const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('monsterOven', {
  startEngine: () => ipcRenderer.invoke('engine:start'),
});
