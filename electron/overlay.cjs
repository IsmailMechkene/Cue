// Cue's cursor on screen: one transparent, click-through, always-on-top window per display.
// Main pushes three things to them:
//   overlay:init     {displayId, bounds}            once per window (and on display changes)
//   overlay:pointer  {x, y} | null                   ~60 Hz, local DIPs; null = pointer on another display
//   cursor:state     CursorSnapshot                  every state change (from state.cjs)
// Targets in the snapshot stay in screen DIPs; each overlay subtracts its own origin.
const { screen } = require('electron');
const { buildWindow } = require('./windows.cjs');

const FOLLOW_MS = 16;

/** @type {Map<number, Electron.BrowserWindow>} display id → overlay */
const overlays = new Map();
let followTimer;
let last = { x: NaN, y: NaN };
let lastDisplayId = null;
/** @type {import('../src/types').CursorSnapshot | null} */
let lastSnapshot = null;
let visible = true;

/** @type {WeakMap<Electron.BrowserWindow, {displayId: number, bounds: Electron.Rectangle}>} */
const inits = new WeakMap();

function sendInit(win, display) {
  const info = { displayId: display.id, bounds: display.bounds };
  inits.set(win, info);
  win.webContents.send('overlay:init', info);
}

/** The display an overlay covers, for an overlay that asks (it may have missed overlay:init). */
function initFor(win) {
  return inits.get(win) ?? null;
}

/**
 * Shows an overlay and keeps it out of screenshots (WDA_EXCLUDEFROMCAPTURE), so the sidecar's
 * snapshot shows the app, not Cue's cursor and captions. Windows only honours the display
 * affinity on a shown window, so it is set again after every show.
 */
function showOverlay(win) {
  win.showInactive();
  win.setContentProtection(true);
}

function createFor(display) {
  const { x, y, width, height } = display.bounds;
  const win = buildWindow('overlay', { x, y, width, height });
  // No { forward: true }: on Windows that installs a system-wide low-level mouse hook on this
  // process's UI thread, so every click on the screen waited whenever main was busy.
  win.setIgnoreMouseEvents(true);
  // Above full-screen apps and the taskbar.
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.webContents.on('did-finish-load', () => {
    // Windows can resize a new window that spans a DPI boundary; pin it to the display.
    win.setBounds(display.bounds);
    sendInit(win, display);
    if (lastSnapshot) win.webContents.send('cursor:state', lastSnapshot);
    last = { x: NaN, y: NaN };
    if (visible) showOverlay(win);
  });
  overlays.set(display.id, win);
  return win;
}

/** Makes the overlay set match the current displays. */
function sync() {
  const displays = screen.getAllDisplays();
  const ids = new Set(displays.map((d) => d.id));
  for (const [id, win] of overlays) {
    if (!ids.has(id)) {
      overlays.delete(id);
      if (!win.isDestroyed()) win.destroy();
    }
  }
  for (const d of displays) {
    const win = overlays.get(d.id);
    if (!win || win.isDestroyed()) createFor(d);
    else {
      win.setBounds(d.bounds);
      sendInit(win, d);
    }
  }
}

function tick() {
  const p = screen.getCursorScreenPoint();
  if (p.x === last.x && p.y === last.y) return;
  last = p;
  const display = screen.getDisplayNearestPoint(p);
  if (display.id !== lastDisplayId) {
    // Tell the overlay we left that the pointer is gone, so it stops drawing the idle cursor.
    overlays.get(lastDisplayId)?.webContents.send('overlay:pointer', null);
    lastDisplayId = display.id;
  }
  updateHit(p);
  // Companions (the island) hit-test the same pointer. Over one of them the idle triangle hides:
  // it would draw on top of Cue's own panel and flicker as the windows trade places.
  let overCompanion = false;
  for (const fn of pointerListeners) overCompanion = fn(p) || overCompanion;
  const win = overlays.get(display.id);
  if (!win || win.isDestroyed()) return;
  win.webContents.send('overlay:pointer', overCompanion ? null : { x: p.x - display.bounds.x, y: p.y - display.bounds.y });
}

/** @type {((p: Electron.Point) => boolean)[]} return true while the pointer is over that surface */
const pointerListeners = [];

/** The ~60 Hz pointer poll, shared: `fn` runs on every move with the pointer in screen DIPs. */
function onPointer(fn) {
  pointerListeners.push(fn);
}

/** Re-sends the pointer on the next poll even if it hasn't moved (a companion's shape changed). */
function refreshPointer() {
  last = { x: NaN, y: NaN };
}

function createOverlays() {
  sync();
  screen.on('display-added', sync);
  screen.on('display-removed', sync);
  screen.on('display-metrics-changed', sync);
  clearInterval(followTimer);
  followTimer = setInterval(tick, FOLLOW_MS);
  clearInterval(onTopTimer);
  onTopTimer = setInterval(keepOnTop, ON_TOP_MS);
}

/**
 * Remembers the latest snapshot so an overlay that (re)loads starts in the right state.
 * The snapshot itself reaches overlays through ipc.broadcast like every other window.
 */
function setState(snapshot) {
  lastSnapshot = snapshot;
  keepOnTop();
}

/** Sends to every overlay (and nowhere else). */
function send(channel, payload) {
  for (const win of overlays.values()) if (!win.isDestroyed()) win.webContents.send(channel, payload);
}

let overBubble = false;
/** @type {WeakMap<Electron.BrowserWindow, {x: number, y: number, width: number, height: number}>} local DIPs */
const hitRects = new WeakMap();
/** @type {WeakSet<Electron.BrowserWindow>} overlays currently taking the mouse */
const takingMouse = new WeakSet();

/**
 * Overlays ignore the mouse except while the pointer is over a guide bubble. The page reports
 * where its bubble is, and the pointer poll (tick) hit-tests it here.
 */
function setHitRect(win, rect) {
  if (!isOverlay(win)) return;
  if (rect) hitRects.set(win, rect);
  else hitRects.delete(win);
  updateHit(screen.getCursorScreenPoint());
}

function updateHit(p) {
  let over = false;
  for (const win of overlays.values()) {
    if (win.isDestroyed()) continue;
    const rect = hitRects.get(win);
    const info = inits.get(win);
    let inside = false;
    if (rect && info && visible) {
      const x = p.x - info.bounds.x;
      const y = p.y - info.bounds.y;
      inside = x >= rect.x && y >= rect.y && x < rect.x + rect.width && y < rect.y + rect.height;
    }
    over ||= inside;
    if (inside === takingMouse.has(win)) continue;
    if (inside) takingMouse.add(win);
    else takingMouse.delete(win);
    win.setIgnoreMouseEvents(!inside);
  }
  overBubble = over;
}

// The overlays are transparent layered windows, and setContentProtection doesn't keep those out
// of screen captures. So they are hidden for the instant the sidecar grabs the screen.
const CAPTURE_SETTLE_MS = 50;
let captureHolds = 0;

/**
 * Hides every overlay so a screenshot shows only the apps. Resolves once they're off screen
 * with a function that shows them again (safe to call more than once).
 * @returns {Promise<() => void>}
 */
async function hideForCapture() {
  const wins = [...(visible ? overlays.values() : []), ...companions].filter((w) => !w.isDestroyed() && w.isVisible());
  if (wins.length === 0) return () => {};
  captureHolds++;
  // The page hides its content and answers once a blank frame is on screen. The window itself
  // stays shown: hiding and re-showing a topmost window can close the menu the user just opened.
  await Promise.all(wins.map((win) => askToHide(win)));
  await new Promise((resolve) => setTimeout(resolve, CAPTURE_SETTLE_MS));
  let restored = false;
  return () => {
    if (restored) return;
    restored = true;
    captureHolds = Math.max(0, captureHolds - 1);
    if (captureHolds === 0) {
      send('overlay:capture', false);
      for (const w of companions) if (!w.isDestroyed()) w.webContents.send('overlay:capture', false);
    }
  };
}

/**
 * Other always-on-top Cue windows (the island). They blank themselves for screenshots like the
 * overlays, and keepOnTop raises them right after the overlays, so this one place owns the z-order.
 */
const companions = new Set();

/** @param {Electron.BrowserWindow} win */
function addCompanion(win) {
  companions.add(win);
  win.on('closed', () => companions.delete(win));
}

/** @type {Map<number, () => void>} webContents id → resolve, for overlay:capture-ready */
const captureWaits = new Map();
const CAPTURE_ACK_TIMEOUT_MS = 150;

function askToHide(win) {
  return new Promise((resolve) => {
    const id = win.webContents.id;
    const done = () => {
      clearTimeout(timer);
      captureWaits.delete(id);
      resolve();
    };
    const timer = setTimeout(done, CAPTURE_ACK_TIMEOUT_MS);
    captureWaits.set(id, done);
    win.webContents.send('overlay:capture', true);
  });
}

/** From ipc.cjs: an overlay has painted a blank frame. */
function captureReady(webContentsId) {
  captureWaits.get(webContentsId)?.();
}

// Windows puts the newest always-on-top window above the older ones, so a panel, dialog or
// menu opened after Cue would cover the cursor. Claim the top again, often and on every change.
// (Windows' own shell UI - Start, notification centre, tray flyouts - sits in a band ordinary
// apps can't go above.)
const ON_TOP_MS = 400;
let onTopTimer;

function keepOnTop() {
  const wins = [...(visible ? overlays.values() : []), ...companions];
  for (const win of wins) {
    if (win.isDestroyed() || !win.isVisible()) continue;
    win.setAlwaysOnTop(true, 'screen-saver');
    win.moveTop();
  }
}

/** Hides every overlay (Pause) or shows them again. */
function setVisible(show) {
  visible = show;
  for (const win of overlays.values()) {
    if (win.isDestroyed()) continue;
    if (show) showOverlay(win);
    else win.hide();
  }
  if (show) last = { x: NaN, y: NaN };
}

/** The overlay on a display, if it is up and showing (not paused): where a morph can be drawn. */
function forDisplay(displayId) {
  const win = overlays.get(displayId);
  return visible && win && !win.isDestroyed() && win.isVisible() ? win : null;
}

/** The overlay windows, for checks like "is this BrowserWindow an overlay". */
function isOverlay(win) {
  for (const w of overlays.values()) if (w === win) return true;
  return false;
}

/** True while the pointer is over Cue's guide bubble: clicks there are Cue's, not the app's. */
const isOverBubble = () => overBubble;

module.exports = {
  createOverlays,
  setState,
  setVisible,
  setHitRect,
  isOverBubble,
  isOverlay,
  forDisplay,
  initFor,
  hideForCapture,
  captureReady,
  addCompanion,
  onPointer,
  refreshPointer,
  send,
};
