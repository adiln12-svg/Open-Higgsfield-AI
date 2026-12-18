// The only bridge between the page and the Mac app: updates, logs and library copies.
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
    // Library: copies of your results kept on this Mac.
    saveToLibrary: (url) => ipcRenderer.invoke('library:save', url),
    libraryIndex: () => ipcRenderer.invoke('library:index'),
    removeFromLibrary: (url) => ipcRenderer.invoke('library:remove', url),
    openLibraryFolder: () => ipcRenderer.invoke('library:open-folder'),
    onMainError(callback) {
        ipcRenderer.on('log:main-error', (_event, entry) => callback(entry));
    },
});
