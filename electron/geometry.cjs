// Pure rectangle maths shared by targeting and guides. No Electron imports (unit-tested).

/** @typedef {import('../src/types').Rect} Rect */

/**
 * A point in the model's (downscaled) screenshot → a small rect in physical pixels.
 * `capture` is the snapshot's `region` (or `display.bounds` without one) + `scale`
 * (see docs/03-contracts/protocol.md): image px = (physical px - region origin) × scale.
 * @param {{x: number, y: number}} pt
 * @param {{ display: { bounds: Rect }, region?: Rect | null, scale: number }} capture
 * @param {number} [size] side of the rect drawn around a bare point, physical px
 * @returns {Rect}
 */
function imagePointToPhysical(pt, capture, size = 32) {
  const scale = capture.scale > 0 ? capture.scale : 1;
  const bounds = capture.region ?? capture.display.bounds;
  const x = bounds.x + pt.x / scale;
  const y = bounds.y + pt.y / scale;
  return { x: Math.round(x - size / 2), y: Math.round(y - size / 2), width: size, height: size };
}

/**
 * True when `pt` is inside `rect` (same coordinate space), with some slack for near-misses.
 * @param {{x: number, y: number}} pt
 * @param {Rect} rect
 */
function hit(pt, rect, slack = 4) {
  return (
    pt.x >= rect.x - slack && pt.x <= rect.x + rect.width + slack && pt.y >= rect.y - slack && pt.y <= rect.y + rect.height + slack
  );
}

/**
 * The island window's bounds: `size` centred horizontally on the display, flush with its top
 * edge. Everything is in DIPs (Electron screen coordinates), so negative origins and per-display
 * scaling need no conversion. The window is narrowed if the display is smaller than `size`.
 * @param {Rect} display display.bounds
 * @param {{width: number, height: number}} size
 * @returns {Rect}
 */
function topCentre(display, size) {
  const width = Math.min(size.width, display.width);
  const height = Math.min(size.height, display.height);
  return { x: Math.round(display.x + (display.width - width) / 2), y: display.y, width, height };
}

/**
 * True when `pt` is inside `rect` (no slack; right and bottom edges excluded).
 * @param {{x: number, y: number}} pt
 * @param {Rect | null | undefined} rect
 */
function inside(pt, rect) {
  return Boolean(rect) && pt.x >= rect.x && pt.y >= rect.y && pt.x < rect.x + rect.width && pt.y < rect.y + rect.height;
}

module.exports = { imagePointToPhysical, hit, topCentre, inside };
