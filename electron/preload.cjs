// Exposes a small API to the renderer as window.cue (see src/electron.d.ts).
const { contextBridge, ipcRenderer } = require('electron');

// Window re-show handshake (main.cjs → showWhenPainted). The main process shows the window
// at opacity 0; once a fresh frame is painted we tell it to reveal the window.
// Hover from before the window was hidden (e.g. on the – / ✕ button) is also suppressed
// until the pointer actually moves, via html.no-hover (see global.css).
ipcRenderer.on('window:will-show', () => {
  const root = document.documentElement;
  root.classList.add('no-hover');
  window.addEventListener('pointermove', () => root.classList.remove('no-hover'), { once: true });
  requestAnimationFrame(() => requestAnimationFrame(() => ipcRenderer.send('window:painted')));
});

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
  theme: {
    /** 'system' | 'light' | 'dark', shared by every window (nativeTheme.themeSource). */
    get: () => ipcRenderer.invoke('theme:get'),
    set: (source) => ipcRenderer.send('theme:set', source),
  },
  popover: {
    hide: () => ipcRenderer.send('popover:hide'),
    /** Fires each time the tray is about to show the popover. Returns an unsubscribe function. */
    onOpening: (callback) => {
      const listener = () => callback();
      ipcRenderer.on('popover:opening', listener);
      return () => ipcRenderer.removeListener('popover:opening', listener);
    },
    /** Tells the main process a fresh frame is painted, so the window can become visible. */
    ready: () => ipcRenderer.send('popover:ready'),
  },
});
