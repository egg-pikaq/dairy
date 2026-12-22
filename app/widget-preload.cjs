const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('desktopTasks',{onUpdate:callback=>ipcRenderer.on('desktop-tasks:update',(_event,snapshot)=>callback(snapshot))});
