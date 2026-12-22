const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('dairy',Object.fromEntries(['status','setup','unlock','lock','list','get','save','trash','settings','configure','password','backup','export','preview','ask','cancel','openData','closeReady','taskList','taskAdd','taskUpdate','taskDelete'].map(k=>[k,(...args)=>ipcRenderer.invoke('dairy:'+k,...args)])));
contextBridge.exposeInMainWorld('lifecycle',{onLocked:fn=>ipcRenderer.on('dairy:locked',()=>fn()),onClosing:fn=>ipcRenderer.on('dairy:closing',()=>fn())});
