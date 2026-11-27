// Main window ⇄ island morph. The two are separate windows that can't draw outside their own
// bounds, so the shape that travels between them is drawn on the cursor overlay of the display
// involved (transparent, click-through, above everything). The handoff:
//
//   start()  → overlay draws the shape exactly over the leaving surface, replies "ready"
//   caller   hides the leaving surface (the shape covers it, so nothing changes on screen)
//   go()     → overlay animates the shape to the destination, replies "done"
//   caller   shows the destination in exactly that spot
//   clear()  → overlay drops the shape once the destination has painted
//
//   main → overlay:  overlay:morph {id, phase: 'start' | 'go' | 'clear', from?, to?, …}
//   overlay → main:  overlay:morph-event {id, kind: 'ready' | 'done'}
const { ipcMain } = require('electron');
const overlay = require('./overlay.cjs');

/** Matches MORPH_MS in src/windows/overlay/MorphLayer.tsx. */
const MORPH_MS = 420;
const READY_TIMEOUT_MS = 300;

let seq = 0;
/** @type {Map<number, {ready: () => void, done: () => void}>} */
const waiting = new Map();

ipcMain.on('overlay:morph-event', (e, msg) => {
  if (!overlay.isOverlay(require('electron').BrowserWindow.fromWebContents(e.sender))) return;
  const w = waiting.get(msg?.id);
  if (msg?.kind === 'ready') w?.ready();
  if (msg?.kind === 'done') w?.done();
});

const withTimeout = (promise, ms) => Promise.race([promise, new Promise((r) => setTimeout(r, ms))]);

/**
 * Starts a morph on `display`'s overlay. Rects are screen DIPs. `fromLook` / `toLook` pick the
 * surface: 'window' (main window: surface, dot grid, edge), 'panel' (island panel), 'notch'.
 * Returns null when no overlay can draw it (paused, display gone): the caller just swaps.
 * `image` is a snapshot of the main window (JPEG data URL): the shape wears it at the window's
 * end, so the window itself seems to shrink into the notch and grow back out of it.
 * @param {{ display: Electron.Display, from: Electron.Rectangle, to: Electron.Rectangle,
 *           fromRadius: number, toRadius: number, fromLook: string, toLook: string, image?: string }} opts
 */
function start({ display, from, to, fromRadius, toRadius, fromLook, toLook, image }) {
  const win = overlay.forDisplay(display.id);
  if (!win) return null;
  const id = ++seq;
  const local = (r) => ({ x: r.x - display.bounds.x, y: r.y - display.bounds.y, width: r.width, height: r.height });
  let readyFn;
  let doneFn;
  const ready = new Promise((r) => (readyFn = r));
  const done = new Promise((r) => (doneFn = r));
  waiting.set(id, { ready: readyFn, done: doneFn });
  const send = (payload) => !win.isDestroyed() && win.webContents.send('overlay:morph', { id, ...payload });
  send({ phase: 'start', from: local(from), to: local(to), fromRadius, toRadius, fromLook, toLook, image, ms: MORPH_MS });
  return {
    /** The shape is on screen over the leaving surface. */
    ready: withTimeout(ready, READY_TIMEOUT_MS),
    go() {
      send({ phase: 'go' });
      return withTimeout(done, MORPH_MS + 250);
    },
    clear() {
      waiting.delete(id);
      send({ phase: 'clear' });
    },
  };
}

module.exports = { start, MORPH_MS };
