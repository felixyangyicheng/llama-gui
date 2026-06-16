const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    // Models
    scanModels: () => ipcRenderer.invoke('scan-models'),

    // Server
    getServerStatus: () => ipcRenderer.invoke('get-server-status'),
    startServer: (config) => ipcRenderer.invoke('start-server', config),
    stopServer: () => ipcRenderer.invoke('stop-server'),

    // Events from main process
    onServerLog: (callback) => {
        ipcRenderer.on('server-log', (_, line) => callback(line));
    },
    onServerStopped: (callback) => {
        ipcRenderer.on('server-stopped', () => callback());
    },
});
