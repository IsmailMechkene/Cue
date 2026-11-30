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

// Morph from the island (electron/morph.cjs): the window appears exactly where the shape landed.
// The shape wore the window's snapshot, so it shows at once; if the snapshot was stale (fadeIn),
// only the content fades in (html.win-morph-in → removed).
ipcRenderer.on('window:will-show', (_event, origin) => {
  const root = document.documentElement;
  clearTimeout(exitTimer);
  const morphed = Boolean(origin?.morph);
  setOrigin(morphed ? null : origin);
  root.classList.remove('win-exit');
  // Arriving with its own snapshot already on the shape: nothing to fade in.
  if (!morphed) root.classList.add('win-enter');
  else if (origin.fadeIn !== false) root.classList.add('win-morph-in');
  root.classList.add('no-hover');
  window.addEventListener('pointermove', () => root.classList.remove('no-hover'), { once: true });
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      ipcRenderer.send('window:painted');
      // Dropping the start state runs the enter transition.
      requestAnimationFrame(() => root.classList.remove('win-enter', 'win-morph-in'));
    }),
  );
});

// Revealed (opacity 1): two more frames, so the window is really on screen before the morph's
// shape over it is let go (main.cjs → presented).
ipcRenderer.on('window:confirm-frame', () => {
  requestAnimationFrame(() => requestAnimationFrame(() => ipcRenderer.send('window:frame-confirmed')));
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
    /** Shows (or creates) the main window and closes the island panel. */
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
    previewVoice: (voice) => ipcRenderer.send('settings:preview-voice', voice),
    voices: () => ipcRenderer.invoke('settings:voices'),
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
    onDwell: (callback) => subscribe('overlay:dwell', callback),
    /** Where the guide bubble is (local DIPs), or null: the overlay takes clicks only there. */
    setHitRect: (rect) => ipcRenderer.send('overlay:hit-rect', rect ?? null),
    /** Main window ⇄ island morph steps (electron/morph.cjs). */
    onMorph: (callback) => subscribe('overlay:morph', callback),
    morphEvent: (id, kind) => ipcRenderer.send('overlay:morph-event', { id, kind }),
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
    /** Cue says a step's text aloud (its own voice); hush() stops it. Both ignored mid-question. */
    narrate: (text) => ipcRenderer.send('onboarding:narrate', text),
    hush: () => ipcRenderer.send('onboarding:hush'),
  },
  island: {
    /** {open, pinned}: whether the panel is showing and whether it holds focus. */
    getModel: () => ipcRenderer.invoke('island:get-model'),
    onModel: (callback) => subscribe('island:model', callback),
    /** The pointer rests on the notch; the panel opens in a moment. */
    onPeek: (callback) => subscribe('island:peek', callback),
    /** true while the main window is open and the island is hidden. */
    onSuppressed: (callback) => subscribe('island:suppressed', callback),
    /** Ctrl twice: show the Ask tab and focus its box (the model change follows). */
    onPrompt: (callback) => subscribe('island:prompt', callback),
    /** Where the page is drawn (window-local DIPs): hover opens the panel, hit takes clicks. */
    setRects: (rects) => ipcRenderer.send('island:rects', rects),
    /** Keep the panel open and give it focus (a click in a text box or dropdown). */
    pin: () => ipcRenderer.send('island:pin'),
    /** Close the panel (Escape, Open Cue). Focus goes back to the previous app. */
    dismiss: () => ipcRenderer.send('island:dismiss'),
    /** A fresh frame is on screen (after a model change), so a re-shown window can be revealed. */
    painted: () => ipcRenderer.send('island:painted'),
  },
});
