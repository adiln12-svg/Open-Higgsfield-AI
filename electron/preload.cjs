// The only bridge between the page and the Mac app: update checks.
// The page gets these three functions and nothing else from the computer.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('vantageDesktop', {
    onUpdate(callback) {
        ipcRenderer.on('update:state', (_event, state) => callback(state));
        ipcRenderer.send('update:ready');
    },
    installUpdate: () => ipcRenderer.invoke('update:install'),
    openReleasePage: () => ipcRenderer.invoke('update:open-page'),
});
