// Where a bubble goes next to an anchor (the target, or Cue's triangle) so that it stays on
// the display and never covers the anchor. Pure, so it's unit-tested (tests/placement.test.ts).

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface Size {
  width: number;
  height: number;
}
export type Side = 'below' | 'above' | 'right' | 'left';
export interface Placement {
  x: number;
  y: number;
  side: Side;
}

/** Space kept from the display edges. */
export const EDGE = 8;
/** Space between the anchor and the bubble. */
export const GAP = 8;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, Math.max(min, max)));

/**
 * Tries below, above, right, then left of the anchor. Along the free axis the bubble slides to
 * stay on screen; the first side where it fits entirely wins. If none fits (a huge bubble on a
 * small display), it goes below and is clamped into the display.
 */
export function placeBubble(anchor: Box, size: Size, area: Size, order: Side[] = ['below', 'above', 'right', 'left']): Placement {
  const maxX = area.width - EDGE - size.width;
  const maxY = area.height - EDGE - size.height;
  const fitsX = (x: number) => x >= EDGE && x <= maxX;
  const fitsY = (y: number) => y >= EDGE && y <= maxY;

  for (const side of order) {
    if (side === 'below' || side === 'above') {
      const y = side === 'below' ? anchor.y + anchor.height + GAP : anchor.y - GAP - size.height;
      const x = clamp(anchor.x, EDGE, maxX);
      if (fitsY(y) && fitsX(x)) return { x, y, side };
    } else {
      const x = side === 'right' ? anchor.x + anchor.width + GAP : anchor.x - GAP - size.width;
      const y = clamp(anchor.y, EDGE, maxY);
      if (fitsX(x) && fitsY(y)) return { x, y, side };
    }
  }
  return { x: clamp(anchor.x, EDGE, maxX), y: clamp(anchor.y + anchor.height + GAP, EDGE, maxY), side: 'below' };
}

/** Keeps a point (Cue's triangle) inside the display. */
export function clampPoint(p: { x: number; y: number }, size: number, area: Size) {
  return { x: clamp(p.x, 0, area.width - size), y: clamp(p.y, 0, area.height - size) };
}
