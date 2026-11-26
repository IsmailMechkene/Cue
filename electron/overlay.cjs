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
  win.setIgnoreMouseEvents(true, { forward: true });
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
  const win = overlays.get(display.id);
  if (!win || win.isDestroyed()) return;
  win.webContents.send('overlay:pointer', { x: p.x - display.bounds.x, y: p.y - display.bounds.y });
}

function createOverlays() {
  sync();
  screen.on('display-added', sync);
  screen.on('display-removed', sync);
  screen.on('display-metrics-changed', sync);
  clearInterval(followTimer);
  followTimer = setInterval(tick, FOLLOW_MS);
}

/**
 * Remembers the latest snapshot so an overlay that (re)loads starts in the right state.
 * The snapshot itself reaches overlays through ipc.broadcast like every other window.
 */
function setState(snapshot) {
  lastSnapshot = snapshot;
}

/** Sends to every overlay (and nowhere else). */
function send(channel, payload) {
  for (const win of overlays.values()) if (!win.isDestroyed()) win.webContents.send(channel, payload);
}

let overBubble = false;

/** Overlays ignore the mouse except while the pointer is over a guide bubble. */
function setInteractive(win, interactive) {
  if (!isOverlay(win)) return;
  overBubble = Boolean(interactive);
  // forward: true keeps mousemove flowing to the page, so it can see the pointer enter the bubble.
  win.setIgnoreMouseEvents(!interactive, { forward: true });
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

function destroyOverlays() {
  clearInterval(followTimer);
  screen.off('display-added', sync);
  screen.off('display-removed', sync);
  screen.off('display-metrics-changed', sync);
  for (const win of overlays.values()) if (!win.isDestroyed()) win.destroy();
  overlays.clear();
}

/** The overlay windows, for checks like "is this BrowserWindow an overlay". */
function isOverlay(win) {
  for (const w of overlays.values()) if (w === win) return true;
  return false;
}

/** True while the pointer is over Cue's guide bubble: clicks there are Cue's, not the app's. */
const isOverBubble = () => overBubble;

module.exports = { createOverlays, destroyOverlays, setState, setVisible, setInteractive, isOverBubble, isOverlay, initFor, send };
