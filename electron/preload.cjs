// Exposes a small API to the renderer as window.cue (see src/electron.d.ts).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('cue', {
  window: {
    minimize: () => ipcRenderer.send('window:minimize'),
    toggleMaximize: () => ipcRenderer.send('window:toggle-maximize'),
    close: () => ipcRenderer.send('window:close'),
    /** Calls back with true/false whenever the window is maximised or restored. Returns an unsubscribe function. */
    onMaximizedChange: (callback) => {
      const listener = (_event, maximized) => callback(maximized);
      ipcRenderer.on('window:maximized', listener);
      return () => ipcRenderer.removeListener('window:maximized', listener);
    },
  },
  app: {
    /** Shows (or creates) the main window and hides the popover. */
    openMain: () => ipcRenderer.send('app:open-main'),
  },
  popover: {
    hide: () => ipcRenderer.send('popover:hide'),
  },
});
