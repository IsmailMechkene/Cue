const { app, BrowserWindow, nativeTheme } = require('electron');
const { buildWindow } = require('./windows.cjs');
const { createTray, revealPopover } = require('./tray.cjs');
const { registerIpc, broadcast } = require('./ipc.cjs');
const store = require('./store.cjs');
const overlay = require('./overlay.cjs');
const { createCursorMachine } = require('./state.cjs');
const sidecar = require('./sidecar.cjs');
const audio = require('./audio.cjs');
const { createPipeline } = require('./pipeline.cjs');
const { createGuide } = require('./guide.cjs');
const { setupHotkey } = require('./hotkey.cjs');
const updater = require('./updater.cjs');

// Dev/test override so a run can't touch your real settings and history.
if (process.env.CUE_USER_DATA && !app.isPackaged) app.setPath('userData', process.env.CUE_USER_DATA);

const routeArg = process.argv.find((a) => a.startsWith('--route='));
const route = routeArg ? routeArg.split('=')[1] : 'main';
// Passed by the Windows login item: start in the tray instead of opening the window.
const HIDDEN_FLAG = '--hidden';
const startHidden = process.argv.includes(HIDDEN_FLAG);

/** @type {Record<string, Electron.BrowserWindow | undefined>} */
const windows = {};
let tray;
// True for a normal launch; dev:<route> scripts open a single window without tray behaviour.
let trayMode = false;
let isQuitting = false;

function createWindow(name, { showWhenReady = true } = {}) {
  const win = buildWindow(name);

  if (showWhenReady) win.once('ready-to-show', () => win.show());

  // Lets the renderer square off its corners while maximised.
  win.on('maximize', () => win.webContents.send('window:maximized', true));
  win.on('unmaximize', () => win.webContents.send('window:maximized', false));

  windows[name] = win;
  win.on('closed', () => {
    if (windows[name] === win) windows[name] = undefined;
  });

  return win;
}

/**
 * Cue is either in the taskbar or in the tray, never both:
 * - window open      → taskbar button, no tray icon
 * - minimise / close → window (and its taskbar button) hidden, tray icon shown
 * - tray click       → popover; popover "Open Cue" (or tray menu) → window again, tray icon removed
 */
function sendToTray({ animate = false } = {}) {
  // Tray first: it is where the window shrinks to.
  if (!tray || tray.isDestroyed()) tray = createTray({ getPopover, openMain, quit, pause });
  const win = windows.main;
  if (!win || win.isDestroyed() || !win.isVisible()) return;
  if (!animate || win.isMinimized()) {
    win.hide();
    return;
  }
  // Mac-style collapse: the renderer scales the window into the tray icon, then replies
  // window:hide-ready (see preload.cjs). The fallback hides it even if no reply comes.
  win.__hiding = true;
  win.webContents.send('window:will-hide', trayOrigin(win));
  clearTimeout(win.__hideTimer);
  win.__hideTimer = setTimeout(() => finishHide(win), HIDE_FALLBACK_MS);
}

function finishHide(win) {
  if (!win || win.isDestroyed() || !win.__hiding) return;
  win.__hiding = false;
  clearTimeout(win.__hideTimer);
  win.hide();
}

/**
 * Where the window collapses to and grows from: the point of the window closest to the tray
 * icon, in window coordinates. Clamped inside the window because content scaled toward a
 * point outside it would be clipped at the window edge.
 */
function trayOrigin(win) {
  if (!tray || tray.isDestroyed()) return null;
  const t = tray.getBounds();
  if (!t.width) return null;
  const w = win.getBounds();
  const clamp = (v, max) => Math.round(Math.min(Math.max(v, 0), max));
  return { x: clamp(t.x + t.width / 2 - w.x, w.width), y: clamp(t.y + t.height / 2 - w.y, w.height) };
}

function removeTray() {
  // Deferred: openMain can run from the tray's own context-menu click, and destroying a
  // Tray while Windows is still handling its menu causes flicker.
  setImmediate(() => {
    if (tray && !tray.isDestroyed()) tray.destroy();
    tray = undefined;
  });
}

// Longest we wait for the renderer's first fresh paint before revealing a window anyway.
const REVEAL_FALLBACK_MS = 150;
// Longest we wait for the collapse animation (260ms in MainWindow.css) before hiding anyway.
const HIDE_FALLBACK_MS = 400;

/**
 * Shows a transparent window without flashing its stale pre-hide frame: it is shown at
 * opacity 0, the preload replies `window:painted` after the next real paint, then it is
 * revealed (see electron/preload.cjs).
 */
function showWhenPainted(win, show) {
  win.__hiding = false;
  clearTimeout(win.__hideTimer);
  win.setOpacity(0);
  show();
  // Sent after show(): a window restored from minimised only has real bounds now.
  win.webContents.send('window:will-show', trayOrigin(win));
  clearTimeout(win.__revealTimer);
  win.__revealTimer = setTimeout(() => reveal(win), REVEAL_FALLBACK_MS);
}

function reveal(win) {
  if (!win || win.isDestroyed()) return;
  clearTimeout(win.__revealTimer);
  win.setOpacity(1);
}

function getMainWindow() {
  let win = windows.main;
  if (!win || win.isDestroyed()) {
    win = createWindow('main', { showWhenReady: false });
    // First appearance goes through the same reveal as every later one (subtle zoom in).
    win.once('ready-to-show', () => showWhenPainted(win, () => win.show()));
    // Only reached if Windows minimises it (Win+Down, clicking its taskbar button).
    // Windows already animated it, so it is hidden without ours.
    // Our own – button goes straight to sendToTray and never minimises.
    win.on('minimize', () => {
      if (trayMode) sendToTray();
    });
    win.on('close', (e) => {
      if (isQuitting || !trayMode) return;
      e.preventDefault();
      sendToTray({ animate: true });
    });
    // Never shown together with the popover.
    win.on('show', () => windows.popover?.hide());
  }
  return win;
}

function openMain() {
  windows.popover?.hide();
  const win = getMainWindow();
  showWhenPainted(win, () => {
    // Minimised by Windows (not our button): restore() both un-minimises and shows it.
    if (win.isMinimized()) win.restore();
    else win.show();
  });
  win.focus();
  removeTray();
}

/** Popover lives hidden in the background so the tray click shows it instantly. */
function getPopover() {
  let win = windows.popover;
  if (!win || win.isDestroyed()) {
    win = createWindow('popover', { showWhenReady: false });
    win.on('blur', () => win.hide());
    win.on('hide', () => {
      win.__lastHiddenAt = Date.now();
    });
  }
  return win;
}

function quit() {
  isQuitting = true;
  app.quit();
}

// ---------------------------------------------------------------- pause

// One flag for the whole app. While paused the talk key is ignored (state.cjs) and the
// tray menu and popover show "Resume".
let paused = false;
const pause = {
  get: () => paused,
  set(value) {
    if (paused === value) return;
    paused = value;
    if (paused) pipeline.cancel();
    overlay.setVisible(!paused);
    hotkey?.setPaused(paused);
    broadcast('app:paused', paused);
  },
};

// ---------------------------------------------------------------- cursor

// The one cursor state machine. Every window gets each snapshot; overlays draw it.
const cursor = createCursorMachine((snap) => {
  overlay.setState(snap);
  broadcast('cursor:state', snap);
});

// Every process of this app, so the sidecar snapshots the app *behind* Cue's own windows.
const cuePids = () => [...new Set([process.pid, ...app.getAppMetrics().map((m) => m.pid)])];

const pipeline = createPipeline({ cursor, isPaused: () => paused, cuePids });
const guide = createGuide({ cursor, pipeline });
/** @type {ReturnType<typeof setupHotkey> | undefined} */
let hotkey;

pipeline.on('chat', (chat) => broadcast('chat:changed', chat));
// Mic level only matters to the overlays (Listening waveform).
pipeline.on('level', (level) => overlay.send('cursor:level', level));

// ---------------------------------------------------------------- settings side effects

function applyTheme(source) {
  nativeTheme.themeSource = source;
  // Keep the pre-paint background of opaque windows in step (avoids a light/dark flash).
  const card = nativeTheme.shouldUseDarkColors ? '#1E1E1E' : '#FFFFFF';
  windows.onboarding?.setBackgroundColor(card);
}

function applyLoginItem(openAtLogin) {
  // In dev this would register electron.exe itself, so only the packaged app touches it.
  if (!app.isPackaged) return;
  app.setLoginItemSettings({ openAtLogin, args: [HIDDEN_FLAG] });
}

store.settings.onChange((s, changed) => {
  if ('theme' in changed) applyTheme(s.theme);
  if ('openAtLogin' in changed) applyLoginItem(s.openAtLogin);
});

registerIpc({
  windows,
  isTrayMode: () => trayMode,
  sendToTray,
  finishHide,
  reveal,
  openMain,
  revealPopover,
  pause,
  cursor,
  pipeline,
  guide,
  finishOnboarding,
});

// ---------------------------------------------------------------- first run

function showOnboarding() {
  const win = createWindow('onboarding');
  // Closing it with ✕ counts as done too: Cue shouldn't nag on every launch.
  win.on('closed', () => {
    if (!isQuitting && !win.__finished) finishOnboarding();
  });
}

function finishOnboarding() {
  if (!store.state.get('firstRunDone')) store.state.set('firstRunDone', true);
  const win = windows.onboarding;
  if (win && !win.isDestroyed()) {
    win.__finished = true;
    win.destroy();
  }
  if (trayMode) openMain();
}

// One Cue at a time: two would fight over the talk key and draw two cursors.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (trayMode) openMain();
  });
}

app.whenReady().then(() => {
  app.setAppUserModelId('app.cue');
  const settings = store.settings.get();
  applyTheme(settings.theme);
  applyLoginItem(settings.openAtLogin);

  if (route === 'main') {
    // Normal launch: main window in the taskbar; the tray icon appears once it's minimised.
    trayMode = true;
    getPopover();
    startCore();
    if (!store.state.get('firstRunDone')) showOnboarding();
    else if (startHidden) sendToTray();
    else getMainWindow();
  } else if (route === 'overlay') {
    // dev:overlay runs the whole cursor (overlays, audio, sidecar, pipeline) without the window.
    startCore();
  } else {
    // dev:<route> scripts open a single surface on its own.
    createWindow(route);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(route);
  });
});

/** Overlays, the hidden audio window, the sidecar and the talk key. */
function startCore() {
  overlay.createOverlays();
  audio.createAudio();
  sidecar.start();
  hotkey = setupHotkey({ pipeline, cursor, isPaused: () => paused });
  updater.setupUpdater((status) => broadcast('updates:changed', status));
}

app.on('before-quit', () => {
  isQuitting = true;
  hotkey?.dispose();
  sidecar.stop();
  store.flush();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
