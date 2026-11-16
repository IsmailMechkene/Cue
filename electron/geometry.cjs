// Pure rectangle maths shared by targeting and guides. No Electron imports (unit-tested).

/** @typedef {import('../src/types').Rect} Rect */

/**
 * A point in the model's (downscaled) screenshot → a small rect in physical pixels.
 * `capture` is the snapshot's `display` + `scale` (see docs/protocol.md): image px = physical px × scale.
 * @param {{x: number, y: number}} pt
 * @param {{ display: { bounds: Rect }, scale: number }} capture
 * @param {number} [size] side of the rect drawn around a bare point, physical px
 * @returns {Rect}
 */
function imagePointToPhysical(pt, capture, size = 32) {
  const scale = capture.scale > 0 ? capture.scale : 1;
  const { bounds } = capture.display;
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

module.exports = { imagePointToPhysical, hit };
