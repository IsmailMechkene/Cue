// The island: Cue's top-centre surface (src/windows/island). One small transparent window,
// always on top, centred on the top edge of the display the pointer is on.
//
// It is click-through like the cursor overlays (no { forward: true }; see overlay.cjs). The
// overlays' pointer poll (overlay.onPointer) hit-tests the rects the page reports, in
// window-local DIPs:
//   hover  where resting the pointer opens the panel (idle sliver + margin, or the open panel)
//   hit    what takes clicks (the open panel, the Clear chip). Empty while idle, so the sliver
//          never steals a click from the browser tab or title bar under it.
// overlay.cjs also keeps it above the cursor overlays and blanks it for screenshots.
//
// Open/close/pin logic lives in islandModel.cjs; this file applies it to the window. Buttons work
// without focus. Only a text box or dropdown pins the panel (the page asks), or Ctrl twice, or the
// tray: pinned = focusable + focused, so typing works. The window that had focus is remembered
// first (sidecar foreground_window) and gets it back when the panel closes (sidecar
// focus_window). Without the sidecar, hiding and re-showing the island makes Windows pick one.
//
// Main pushes:  island:model {open, pinned}  ·  island:prompt (Ctrl twice: Ask tab)  ·  cursor:level
// Page sends:   island:rects {hover, hit[]}  ·  island:pin  ·  island:dismiss  ·  island:painted
const { screen } = require('electron');
const { buildWindow } = require('./windows.cjs');
const { createIslandModel, REST_MS } = require('./islandModel.cjs');
const { topCentre, inside } = require('./geometry.cjs');
const overlay = require('./overlay.cjs');
const sidecar = require('./sidecar.cjs');
const audio = require('./audio.cjs');

/** Big enough for the widest state (Settings, 820 × 520) plus its shadow (--island-shadow reaches
 * ~70px past the sides and ~100px below). Click-through outside the panel, so the extra costs nothing. */
const WINDOW_SIZE = { width: 980, height: 640 };
const REVEAL_FALLBACK_MS = 150;
// Windows can refuse focus (foreground lock). A pinned panel without focus would never get the
// blur that closes it, so after this long it becomes a hover panel again.
const FOCUS_CHECK_MS = 400;
// A tray click first blurs (and closes) the pinned panel; that same click must not reopen it.
const TRAY_REOPEN_GUARD_MS = 250;
/** The idle notch in window-local DIPs: mirrors ISLAND.top / ISLAND.sliver in islandView.ts. */
const NOTCH = { width: 30, height: 10, top: 4 };

/** @type {Electron.BrowserWindow | undefined} */
let win;
/** @type {Electron.Display | undefined} */
let display;
/** @type {import('../src/types').IslandRects} */
let rects = { hover: null, hit: [] };
let takingMouse = false;
let cursorIdle = true;
let refocusPending = false;
let blurredAt = 0;
let focusCheck;
/** The window that had focus before the panel took it (HWND), to give it back. */
let previousHwnd = 0;
let pinToken = 0;
/** Hidden while the main window is open: Cue is one or the other, never both (morph.cjs). */
let suppressed = false;

const model = createIslandModel({
  onChange: applyModel,
  onPeek: (peeking) => {
    send('island:peek', peeking);
    // Cue's cursor turns into a ring that fills while the pointer rests (0 = back to the triangle).
    overlay.send('overlay:dwell', peeking ? REST_MS : 0);
  },
});
let wasOpen = false;

const alive = () => Boolean(win && !win.isDestroyed());

function send(channel, payload) {
  if (alive()) win.webContents.send(channel, payload);
}

const ownHwnd = () => Number(win.getNativeWindowHandle().readBigUInt64LE(0));

function applyModel(state) {
  send('island:model', state);
  if (state.open && !wasOpen && !suppressed) audio.sfx('island-open');
  wasOpen = state.open;
  if (!alive()) return;
  clearTimeout(focusCheck);
  const token = ++pinToken;
  if (state.pinned) {
    takeFocus(token);
    return;
  }
  const hadFocus = win.isFocused();
  win.setFocusable(false);
  if (hadFocus) giveFocusBack();
}

async function takeFocus(token) {
  // Remember who had focus (a few ms through the sidecar) before taking it.
  const prev = await sidecar.call('foreground_window', {}, { timeout: 300 }).catch(() => null);
  if (token !== pinToken || !alive()) return;
  if (prev?.hwnd && prev.hwnd !== ownHwnd()) previousHwnd = prev.hwnd;
  win.setFocusable(true);
  win.focus();
  // Opened by a keyboard shortcut, Windows won't let Cue take the foreground: the sidecar
  // (whose hook saw the keys) brings it forward instead, with one retry if Windows refuses.
  // The focus check only starts once it has answered, so a slow reply can't unpin the panel.
  for (let attempt = 0; attempt < 2 && !win.isFocused(); attempt++) {
    const r = await sidecar.call('focus_window', { hwnd: ownHwnd() }, { timeout: 1000 }).catch(() => null);
    if (token !== pinToken || !alive()) return;
    if (r?.ok) break;
  }
  focusCheck = setTimeout(() => {
    if (alive() && model.get().pinned && !win.isFocused()) model.unpin();
  }, FOCUS_CHECK_MS);
}

/** Back to the window the user was in before the panel took focus. */
function giveFocusBack() {
  const hwnd = previousHwnd;
  previousHwnd = 0;
  if (!hwnd) return refocusPrevious();
  sidecar.call('focus_window', { hwnd }, { timeout: 1000 }).then(
    (r) => !r?.ok && refocusPrevious(),
    () => refocusPrevious(),
  );
}

/**
 * Fallback without the sidecar: hiding the focused window makes Windows activate another one.
 * It is re-shown inactive at opacity 0 and revealed once the page has painted the closed state
 * (island:painted), so the stale open frame never flashes.
 */
function refocusPrevious() {
  if (!alive()) return;
  win.setOpacity(0);
  win.hide();
  win.showInactive();
  // Re-assert click-through: nothing may take clicks while it is closed.
  takingMouse = false;
  win.setIgnoreMouseEvents(true);
  refocusPending = true;
  clearTimeout(win.__revealTimer);
  win.__revealTimer = setTimeout(reveal, REVEAL_FALLBACK_MS);
}

function reveal() {
  if (!alive() || !refocusPending) return;
  refocusPending = false;
  clearTimeout(win.__revealTimer);
  if (!suppressed) win.setOpacity(1);
}

/**
 * Hides the island while the main window is open (and shows it again once the window is gone).
 * It stays loaded and painted, just invisible and out of the way, so it comes back instantly.
 */
function setSuppressed(on) {
  suppressed = on;
  // The page hides the notch's triangle while away and pops it back in on return.
  send('island:suppressed', on);
  if (on) model.dismiss();
  if (!alive()) return;
  if (on) {
    takingMouse = false;
    win.setIgnoreMouseEvents(true);
    model.pointer(false);
  }
  win.setOpacity(on ? 0 : 1);
}

/**
 * Where the island is drawn now, in screen DIPs: the open panel (its hover rect) or the notch.
 * `on` moves an idle island to that display first, so a morph can land on its notch.
 * @param {Electron.Display} [on]
 */
function anchorRect(on) {
  if (!alive()) return null;
  if (on && (!display || on.id !== display.id) && !anchored()) place(on);
  const b = win.getBounds();
  const open = model.get().open && rects.hover;
  if (open) return { look: 'panel', rect: { x: b.x + rects.hover.x, y: b.y + rects.hover.y, width: rects.hover.width, height: rects.hover.height } };
  return { look: 'notch', rect: { x: b.x + (b.width - NOTCH.width) / 2, y: b.y + NOTCH.top, width: NOTCH.width, height: NOTCH.height } };
}

const islandDisplay = () => display;

/** Stays on one display while anything is showing; moves to the pointer's display when idle. */
const anchored = () => model.get().open || !cursorIdle || rects.hit.length > 0;

function place(d) {
  display = d;
  const bounds = topCentre(d.bounds, WINDOW_SIZE);
  win.setBounds(bounds);
  // Moving across a DPI boundary can rescale the window once more; pin it again.
  win.setBounds(bounds);
}

/**
 * Applies the pointer (screen DIPs) to hover and hit testing. Returns true while it is over a
 * part that takes clicks, so the overlay hides Cue's triangle there.
 */
function onPointer(p) {
  if (!alive() || !win.isVisible() || suppressed) return false;
  if (!anchored()) {
    const d = screen.getDisplayNearestPoint(p);
    if (!display || d.id !== display.id) place(d);
  }
  const origin = win.getBounds();
  const local = { x: p.x - origin.x, y: p.y - origin.y };
  model.pointer(inside(local, rects.hover));
  const overHit = rects.hit.some((r) => inside(local, r));
  if (overHit !== takingMouse) {
    takingMouse = overHit;
    win.setIgnoreMouseEvents(!overHit);
  }
  return overHit;
}

function onDisplaysChanged() {
  if (!alive()) return;
  const all = screen.getAllDisplays();
  // The display it was on is gone (or rescaled): start again on the pointer's display.
  const same = display && all.find((x) => x.id === display.id);
  place(same ?? screen.getDisplayNearestPoint(screen.getCursorScreenPoint()));
}

function createIsland() {
  if (alive()) return win;
  const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  win = buildWindow('island', topCentre(d.bounds, WINDOW_SIZE));
  display = d;
  win.setIgnoreMouseEvents(true);
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.on('blur', () => {
    if (!model.get().pinned) return;
    blurredAt = Date.now();
    // Focus left for a dropdown's own popup (pointer still on the panel): stay open as a hover
    // panel. A click in another app: close.
    const p = screen.getCursorScreenPoint();
    const origin = win.getBounds();
    if (inside({ x: p.x - origin.x, y: p.y - origin.y }, rects.hover)) model.unpin();
    else model.dismiss();
  });
  win.webContents.on('did-finish-load', () => {
    // Placed before the first show, so it never flashes at the top-left.
    place(d);
    send('island:model', model.get());
    if (suppressed) win.setOpacity(0);
    win.showInactive();
  });
  overlay.addCompanion(win);
  overlay.onPointer(onPointer);
  screen.on('display-added', onDisplaysChanged);
  screen.on('display-removed', onDisplaysChanged);
  screen.on('display-metrics-changed', onDisplaysChanged);
  return win;
}

/** From cursor:state. Listening, dictating and thinking take over the island (status pill). */
function setCursor(snap) {
  cursorIdle = snap.state === 'idle';
  model.setBusy(['listening', 'dictating', 'thinking'].includes(snap.state));
}

/** From the page: where it is drawn right now (window-local DIPs). */
function setRects(next) {
  rects = next;
  // Apply at once, not on the next pointer move: a closed panel must stop taking clicks now.
  onPointer(screen.getCursorScreenPoint());
  overlay.refreshPointer();
}

const isIsland = (w) => alive() && w === win;

module.exports = {
  createIsland,
  setCursor,
  setRects,
  reveal,
  isIsland,
  send,
  setSuppressed,
  isSuppressed: () => suppressed,
  anchorRect,
  islandDisplay,
  pin: () => !suppressed && model.pin(),
  /** Tray left-click. */
  togglePinned: () => {
    if (suppressed || Date.now() - blurredAt < TRAY_REOPEN_GUARD_MS) return;
    model.togglePinned();
  },
  dismiss: () => model.dismiss(),
  /** Ctrl twice: the Ask box, ready to type. Again closes it. */
  openPrompt: () => {
    if (suppressed) return false;
    const { open, pinned } = model.get();
    if (open && pinned) return model.dismiss();
    send('island:prompt');
    model.pin();
  },
  getModel: () => model.get(),
};
