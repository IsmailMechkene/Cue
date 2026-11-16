// Coordinate conversion between the sidecar (physical pixels, per-monitor DPI aware) and
// Electron (DIPs). Getting this wrong gives off-by-N pointing on scaled or mixed-DPI setups,
// so every rect crossing the boundary goes through here.
const { screen } = require('electron');

/** @typedef {import('../src/types').Rect} Rect */

/**
 * Physical screen pixels → DIPs. On Windows Electron does the per-monitor mapping itself.
 * @param {Rect} rect
 * @returns {Rect}
 */
function toDip(rect) {
  if (process.platform === 'win32') return screen.screenToDipRect(null, rect);
  return rect;
}

/**
 * DIPs → physical screen pixels.
 * @param {Rect} rect
 * @returns {Rect}
 */
function toPhysical(rect) {
  if (process.platform === 'win32') return screen.dipToScreenRect(null, rect);
  return rect;
}

/** @param {{x: number, y: number}} point */
function pointToPhysical(point) {
  if (process.platform === 'win32') return screen.dipToScreenPoint(point);
  return point;
}

/**
 * A point in the model's (downscaled) screenshot → a small rect in physical pixels.
 * `capture` is the snapshot's `display` + `scale` (see docs/protocol.md).
 * @param {{x: number, y: number}} pt
 * @param {{ display: { bounds: Rect }, scale: number }} capture
 * @param {number} [size] side of the rect drawn around a bare point, physical px
 * @returns {Rect}
 */
function imagePointToPhysical(pt, capture, size = 32) {
  const { bounds } = capture.display;
  const x = bounds.x + pt.x / capture.scale;
  const y = bounds.y + pt.y / capture.scale;
  return { x: Math.round(x - size / 2), y: Math.round(y - size / 2), width: size, height: size };
}

/**
 * True when (x, y) in physical pixels is inside `rect` (physical), with some slack.
 * @param {{x: number, y: number}} pt
 * @param {Rect} rect
 */
function hit(pt, rect, slack = 4) {
  return (
    pt.x >= rect.x - slack && pt.x <= rect.x + rect.width + slack && pt.y >= rect.y - slack && pt.y <= rect.y + rect.height + slack
  );
}

module.exports = { toDip, toPhysical, pointToPhysical, imagePointToPhysical, hit };
