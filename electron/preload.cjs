// Exposes a small API to the renderer as window.cue (see src/electron.d.ts).
const { contextBridge, ipcRenderer } = require('electron');

// Window re-show handshake (main.cjs → showWhenPainted). The main process shows the window
// at opacity 0; once a fresh frame is painted we tell it to reveal the window.
// Hover from before the window was hidden (e.g. on the – / ✕ button) is also suppressed
// until the pointer actually moves, via html.no-hover (see global.css).
//
// Mac-style open/close: html.win-enter / html.win-exit scale the window from / into the tray
// icon (--win-origin, html.win-to-tray), or zoom from the centre when there is no tray icon.
// The styles live with .main-window--standalone in MainWindow.css; EXIT_MS matches them.
const EXIT_MS = 260;
let exitTimer;

function setOrigin(origin) {
  const root = document.documentElement;
  if (origin) root.style.setProperty('--win-origin', `${origin.x}px ${origin.y}px`);
  else root.style.removeProperty('--win-origin');
  root.classList.toggle('win-to-tray', Boolean(origin));
}

ipcRenderer.on('window:will-show', (_event, origin) => {
  const root = document.documentElement;
  clearTimeout(exitTimer);
  setOrigin(origin);
  root.classList.remove('win-exit');
  root.classList.add('no-hover', 'win-enter');
  window.addEventListener('pointermove', () => root.classList.remove('no-hover'), { once: true });
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      ipcRenderer.send('window:painted');
      // Dropping the start state runs the enter transition.
      requestAnimationFrame(() => root.classList.remove('win-enter'));
    }),
  );
});

ipcRenderer.on('window:will-hide', (_event, origin) => {
  setOrigin(origin);
  const done = () => {
    clearTimeout(exitTimer);
    frame?.removeEventListener('transitionend', onEnd);
    ipcRenderer.send('window:hide-ready');
  };
  const onEnd = (e) => {
    if (e.target === frame && e.propertyName === 'opacity') done();
  };
  const frame = document.querySelector('.main-window--standalone');
  frame?.addEventListener('transitionend', onEnd);
  document.documentElement.classList.add('win-exit');
  clearTimeout(exitTimer);
  exitTimer = setTimeout(done, EXIT_MS + 60);
});

/** Subscribes to a main → renderer channel; returns the unsubscribe function. */
function subscribe(channel, callback) {
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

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
    getVersion: () => ipcRenderer.invoke('app:version'),
    getPaused: () => ipcRenderer.invoke('app:get-paused'),
    setPaused: (paused) => ipcRenderer.send('app:set-paused', paused),
    onPausedChange: (callback) => subscribe('app:paused', callback),
  },
  updates: {
    status: () => ipcRenderer.invoke('updates:status'),
    onChange: (callback) => subscribe('updates:changed', callback),
    check: () => ipcRenderer.send('updates:check'),
    install: () => ipcRenderer.send('updates:install'),
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    /** Merges a partial update; resolves with the full, validated settings. */
    set: (patch) => ipcRenderer.invoke('settings:set', patch),
    onChange: (callback) => subscribe('settings:changed', callback),
  },
  history: {
    list: () => ipcRenderer.invoke('history:list'),
    clear: () => ipcRenderer.send('history:clear'),
    onChange: (callback) => subscribe('history:changed', callback),
  },
  theme: {
    /** 'system' | 'light' | 'dark', shared by every window (nativeTheme.themeSource). */
    get: () => ipcRenderer.invoke('theme:get'),
    set: (source) => ipcRenderer.send('theme:set', source),
  },
  cursor: {
    /** Current CursorSnapshot (electron/state.cjs). */
    get: () => ipcRenderer.invoke('cursor:get'),
    onState: (callback) => subscribe('cursor:state', callback),
    /** Mic level 0..1 while listening, ~30 Hz. */
    onLevel: (callback) => subscribe('cursor:level', callback),
  },
  overlay: {
    onInit: (callback) => subscribe('overlay:init', callback),
    /** The same info, asked for: overlay:init may be sent before the page subscribes. */
    getInit: () => ipcRenderer.invoke('overlay:get-init'),
    /** true: hide everything for a screenshot, then call captureReady(); false: show again. */
    onCapture: (callback) => subscribe('overlay:capture', callback),
    captureReady: () => ipcRenderer.send('overlay:capture-ready'),
    /** Pointer position in this overlay's local DIPs, or null when it's on another display. */
    onPointer: (callback) => subscribe('overlay:pointer', callback),
    /** Lets the overlay take clicks while the pointer is over a guide bubble. */
    setInteractive: (interactive) => ipcRenderer.send('overlay:interactive', Boolean(interactive)),
  },
  guide: {
    /** 'next' | 'stop' | 'confirm', from the guide bubble and the confirm banner. */
    action: (kind) => ipcRenderer.send('guide:action', kind),
  },
  chat: {
    get: () => ipcRenderer.invoke('chat:get'),
    onChange: (callback) => subscribe('chat:changed', callback),
    /** Typed question; the answer arrives through onChange and on screen. */
    ask: (question) => ipcRenderer.send('chat:ask', question),
    /** Mic button: starts talking, or stops and sends if already listening. */
    talk: () => ipcRenderer.send('chat:talk'),
    newChat: () => ipcRenderer.send('chat:new'),
    open: (chatId) => ipcRenderer.send('chat:open', chatId),
    replay: () => ipcRenderer.send('chat:replay'),
  },
  guides: {
    list: () => ipcRenderer.invoke('guides:list'),
    onChange: (callback) => subscribe('guides:changed', callback),
    run: (id) => ipcRenderer.send('guides:run', id),
    remove: (id) => ipcRenderer.send('guides:remove', id),
  },
  // Only used by the hidden audio window (src/windows/audio/AudioWorker.tsx).
  audio: {
    onCommand: (callback) => subscribe('audio:command', callback),
    chunk: (pcm) => ipcRenderer.send('audio:chunk', pcm),
    level: (level) => ipcRenderer.send('audio:level', level),
    event: (name, data) => ipcRenderer.send('audio:event', name, data),
  },
  onboarding: {
    /** Opens the mic for a moment: {ok} or {ok: false, code: 'denied' | 'no-device' | 'failed' | 'timeout'}. */
    testMic: () => ipcRenderer.invoke('onboarding:test-mic'),
    openMicSettings: () => ipcRenderer.send('onboarding:open-mic-settings'),
    done: () => ipcRenderer.send('onboarding:done'),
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
