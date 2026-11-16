// Coordinate conversion between the sidecar (physical pixels, per-monitor DPI aware) and
// Electron (DIPs). Getting this wrong gives off-by-N pointing on scaled or mixed-DPI setups,
// so every rect crossing the boundary goes through here.
const { screen } = require('electron');
const { imagePointToPhysical, hit } = require('./geometry.cjs');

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

module.exports = { toDip, toPhysical, pointToPhysical, imagePointToPhysical, hit };
