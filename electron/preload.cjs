// The only bridge between the page and the Mac app: updates and logs.
// The page gets these functions and nothing else from the computer.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('vantageDesktop', {
    version: ipcRenderer.sendSync('app:version'),
    onUpdate(callback) {
        ipcRenderer.on('update:state', (_event, state) => callback(state));
        ipcRenderer.send('update:ready');
    },
    installUpdate: () => ipcRenderer.invoke('update:install'),
    openReleasePage: () => ipcRenderer.invoke('update:open-page'),
    // Logs: each entry is also appended to files on this Mac.
    writeLog: (kind, entry) => ipcRenderer.send('log:write', kind, entry),
    openLogFolder: () => ipcRenderer.invoke('log:open-folder'),
    onMainError(callback) {
        ipcRenderer.on('log:main-error', (_event, entry) => callback(entry));
    },
});
