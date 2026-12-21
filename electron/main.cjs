const { app, BrowserWindow, nativeTheme, screen } = require('electron');
const { buildWindow } = require('./windows.cjs');
const { createTray } = require('./tray.cjs');
const { registerIpc, broadcast } = require('./ipc.cjs');
const store = require('./store.cjs');
const overlay = require('./overlay.cjs');
const island = require('./island.cjs');
const morph = require('./morph.cjs');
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
 * Cue is the main window or the island, never both, and in the taskbar or the tray, never both:
 * - window open      → taskbar button, no tray icon, island hidden
 * - minimise / close → the window morphs into the island's notch (morph.cjs); tray icon shown
 * - tray click       → island panel (pinned); its expand button (or tray menu Open Cue) → the
 *                      island morphs back into the window, tray icon removed
 */
async function sendToTray({ animate = false } = {}) {
  if (!tray || tray.isDestroyed()) tray = createTray({ onClick: island.togglePinned, openMain, quit, pause });
  const win = windows.main;
  if (!win || win.isDestroyed() || !win.isVisible()) return island.setSuppressed(false);
  if (!animate || win.isMinimized()) {
    win.hide();
    island.setSuppressed(false);
    return;
  }
  if (win.__hiding) return;
  win.__hiding = true;

  const from = win.getBounds();
  const display = screen.getDisplayMatching(from);
  const anchor = morphAllowed() ? island.anchorRect(display) : null;
  const canMorph = anchor && island.islandDisplay()?.id === display.id && overlay.forDisplay(display.id);
  // The shape wears a snapshot of the window, so the window itself seems to shrink.
  const image = canMorph ? await snapshot(win) : undefined;
  const m = canMorph
    ? morph.start({ display, from, to: anchor.rect, fromRadius: windowRadius(win), toRadius: NOTCH_RADIUS, fromLook: 'window', toLook: anchor.look, image })
    : null;

  if (!m) {
    // No overlay to draw on (paused, reduced motion): the old collapse into the tray icon. The
    // renderer replies window:hide-ready (preload.cjs); the fallback hides it anyway.
    win.webContents.send('window:will-hide', trayOrigin(win));
    clearTimeout(win.__hideTimer);
    win.__hideTimer = setTimeout(() => finishHide(win), HIDE_FALLBACK_MS);
    return;
  }

  // The shape now covers the window pixel for pixel: hiding it changes nothing on screen.
  await m.ready;
  if (win.isDestroyed() || !win.__hiding) return m.clear(); // reopened meanwhile
  win.__hiding = false;
  win.hide();
  await m.go();
  island.setSuppressed(false);
  // One frame for the island's notch to be on screen under the shape, then drop the shape.
  setTimeout(() => m.clear(), 50);
}

function finishHide(win) {
  if (!win || win.isDestroyed() || !win.__hiding) return;
  win.__hiding = false;
  clearTimeout(win.__hideTimer);
  win.hide();
  island.setSuppressed(false);
}

// ---------------------------------------------------------------- morph helpers

/** --window-radius in tokens.css; square while maximised. */
const WINDOW_RADIUS = 14;
/** The notch is 10px tall and fully round. */
const NOTCH_RADIUS = 5;
/** The island panel's --island-radius. */
const PANEL_RADIUS = 20;
/** The window's last snapshot (taken as it collapses), reused to grow it back out of the island. */
let lastShot = null;

/**
 * A JPEG of the window as it looks now, for the morph. JPEG encodes in a few ms where PNG takes
 * tens; the corners it fills in black are clipped by the shape's own rounding.
 */
async function snapshot(win) {
  try {
    const img = await win.webContents.capturePage();
    if (img.isEmpty()) return undefined;
    const b = win.getBounds();
    lastShot = { url: `data:image/jpeg;base64,${img.toJPEG(88).toString('base64')}`, width: b.width, height: b.height };
    return lastShot.url;
  } catch {
    return undefined;
  }
}

const windowRadius = (win) => (win.isMaximized() ? 0 : WINDOW_RADIUS);
const morphAllowed = () => !store.settings.get().reduceMotion;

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
// Longest we wait, after revealing, for the page to confirm frames are on screen.
const PRESENT_FALLBACK_MS = 120;
// Longest we wait for the collapse animation (260ms in MainWindow.css) before hiding anyway.
const HIDE_FALLBACK_MS = 400;

/**
 * Shows a transparent window without flashing its stale pre-hide frame: it is shown at
 * opacity 0, the preload replies `window:painted` after the next real paint, then it is
 * revealed (see electron/preload.cjs).
 */
/**
 * `holdUntil`: stay invisible (but shown, so it keeps rendering) until this settles. The morph
 * shows the window this way at the start of its flight: a hidden window's renderer drops its
 * picture, and the first frames after showing it again can be blank, so it must have redrawn
 * well before the shape lands and lets go.
 */
function showWhenPainted(win, show, { morphed = false, fadeIn = true, onReveal, holdUntil } = {}) {
  win.__hiding = false;
  clearTimeout(win.__hideTimer);
  win.setOpacity(0);
  win.__holdUntil = holdUntil ?? null;
  win.__holding = false;
  show();
  // Sent after show(): a window restored from minimised only has real bounds now. After a
  // morph the window appears where the shape landed and only its content fades in.
  win.webContents.send('window:will-show', morphed ? { morph: true, fadeIn } : trayOrigin(win));
  win.__onReveal = onReveal;
  clearTimeout(win.__revealTimer);
  win.__revealTimer = setTimeout(() => reveal(win), REVEAL_FALLBACK_MS);
}

function reveal(win) {
  if (!win || win.isDestroyed() || win.__holding) return;
  clearTimeout(win.__revealTimer);
  if (win.__holdUntil) {
    // Painted, but the morph's shape is still flying: reveal when it lands.
    const hold = win.__holdUntil;
    win.__holdUntil = null;
    win.__holding = true;
    hold.then(() => {
      win.__holding = false;
      reveal(win);
    });
    return;
  }
  win.setOpacity(1);
  if (!win.__onReveal) return;
  // Something is waiting to hand over to this window (the morph's shape). "Painted" only means
  // the page drew a frame; Windows puts it on screen a frame or two after the opacity change.
  // So ask the page for two more frames, and only then let go (or after a fallback).
  win.webContents.send('window:confirm-frame');
  clearTimeout(win.__presentTimer);
  win.__presentTimer = setTimeout(() => presented(win), PRESENT_FALLBACK_MS);
}

/** The window is visibly on screen now: run what was waiting for it. */
function presented(win) {
  if (!win || win.isDestroyed()) return;
  clearTimeout(win.__presentTimer);
  const done = win.__onReveal;
  win.__onReveal = undefined;
  done?.();
}

function getMainWindow() {
  let win = windows.main;
  if (!win || win.isDestroyed()) {
    win = createWindow('main', { showWhenReady: false });
    // First appearance goes through the same reveal as every later one (subtle zoom in).
    win.once('ready-to-show', () => {
      win.__ready = true;
      island.setSuppressed(true);
      showWhenPainted(win, () => win.show());
    });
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
  }
  return win;
}

let opening = false;

async function openMain() {
  const win = getMainWindow();
  removeTray();
  // Still loading (first open): ready-to-show reveals it and hides the island.
  if (!win.__ready) return;
  if (win.isVisible() && !win.__hiding) {
    island.setSuppressed(true);
    win.focus();
    return;
  }
  if (opening) return;
  opening = true;
  try {
    // Grows out of the island (its open panel, or the notch) into the window's own rect.
    const to = win.isMinimized() ? win.getNormalBounds() : win.getBounds();
    const display = screen.getDisplayMatching(to);
    const anchor = morphAllowed() && !island.isSuppressed() ? island.anchorRect() : null;
    // The window's last picture, if it still has that size and nothing it shows has changed
    // since: it then appears with its content already showing instead of fading it in.
    const image = lastShot && !lastShot.stale && lastShot.width === to.width && lastShot.height === to.height ? lastShot.url : undefined;
    const m =
      anchor && island.islandDisplay()?.id === display.id
        ? morph.start({
            display,
            from: anchor.rect,
            to,
            fromRadius: anchor.look === 'panel' ? PANEL_RADIUS : NOTCH_RADIUS,
            toRadius: windowRadius(win),
            fromLook: anchor.look,
            toLook: 'window',
            image,
          })
        : null;
    if (m) await m.ready; // the shape now covers the island, so hiding it changes nothing
    island.setSuppressed(true);
    const flight = m ? m.go() : Promise.resolve();
    // Shown invisibly right away, so it has the whole flight to draw itself; revealed when the
    // shape lands (holdUntil), and the shape fades once the window is really on screen.
    showWhenPainted(
      win,
      () => {
        // Minimised by Windows (not our button): restore() both un-minimises and shows it.
        if (win.isMinimized()) win.restore();
        else if (m) win.showInactive();
        else win.show();
      },
      { morphed: Boolean(m), fadeIn: !(m && image), onReveal: () => m?.clear(), holdUntil: m ? flight : undefined },
    );
    await flight;
    win.focus();
  } finally {
    opening = false;
  }
}

function quit() {
  isQuitting = true;
  app.quit();
}

// ---------------------------------------------------------------- pause

// One flag for the whole app. While paused the talk key is ignored (state.cjs) and the
// tray menu, island and sidebar show "Resume".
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
  island.setCursor(snap);
  broadcast('cursor:state', snap);
});

// Every process of this app, so the sidecar snapshots the app *behind* Cue's own windows.
const cuePids = () => [...new Set([process.pid, ...app.getAppMetrics().map((m) => m.pid)])];

const pipeline = createPipeline({ cursor, isPaused: () => paused, cuePids });
const guide = createGuide({ cursor, pipeline });
/** @type {ReturnType<typeof setupHotkey> | undefined} */
let hotkey;

pipeline.on('chat', (chat) => {
  broadcast('chat:changed', chat);
  // The window's snapshot no longer matches what it would show.
  if (lastShot) lastShot.stale = true;
});
// Mic level only matters to the overlays (Listening waveform) and the island's meter.
pipeline.on('level', (level) => {
  overlay.send('cursor:level', level);
  island.send('cursor:level', level);
});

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
  if (lastShot) lastShot.stale = true;
  if ('theme' in changed) applyTheme(s.theme);
  if ('openAtLogin' in changed) applyLoginItem(s.openAtLogin);
});

registerIpc({
  windows,
  isTrayMode: () => trayMode,
  sendToTray,
  finishHide,
  reveal,
  presented,
  openMain,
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
    startCore();
    if (!store.state.get('firstRunDone')) showOnboarding();
    else if (startHidden) sendToTray();
    else getMainWindow();
  } else if (route === 'overlay' || route === 'island') {
    // dev:overlay / dev:island run the whole cursor (overlays, island, audio, sidecar, pipeline)
    // without the main window.
    startCore();
  } else {
    // dev:<route> scripts open a single surface on its own.
    createWindow(route);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(route);
  });
});

/** Overlays, the island, the hidden audio window, the sidecar and the talk key. */
function startCore() {
  overlay.createOverlays();
  island.createIsland();
  audio.createAudio();
  sidecar.start();
  // Ctrl twice: the island's Ask box, or the main window while it is open (the island is hidden).
  const openPrompt = () => {
    if (island.openPrompt() === false) openMain();
  };
  hotkey = setupHotkey({ pipeline, cursor, isPaused: () => paused, openPrompt });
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










