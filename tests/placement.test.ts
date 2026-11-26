import { describe, expect, it } from 'vitest';
import { clampPoint, EDGE, GAP, placeBubble, type Box } from '../src/windows/overlay/placement';

const area = { width: 1920, height: 1080 };
const bubble = { width: 260, height: 120 };

const overlaps = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const inside = (p: { x: number; y: number }) =>
  p.x >= EDGE && p.y >= EDGE && p.x + bubble.width <= area.width - EDGE && p.y + bubble.height <= area.height - EDGE;

describe('placeBubble', () => {
  it('goes below the anchor when there is room', () => {
    const anchor = { x: 100, y: 100, width: 80, height: 30 };
    expect(placeBubble(anchor, bubble, area)).toEqual({ x: 100, y: 100 + 30 + GAP, side: 'below' });
  });

  it('flips above near the bottom edge', () => {
    const anchor = { x: 100, y: 1000, width: 80, height: 30 };
    const p = placeBubble(anchor, bubble, area);
    expect(p.side).toBe('above');
    expect(p.y + bubble.height).toBe(1000 - GAP);
  });

  it('slides left instead of running off the right edge', () => {
    const anchor = { x: 1880, y: 100, width: 30, height: 30 };
    const p = placeBubble(anchor, bubble, area);
    expect(p.side).toBe('below');
    expect(p.x + bubble.width).toBe(area.width - EDGE);
  });

  it('goes beside a tall anchor that leaves no room above or below', () => {
    const anchor = { x: 200, y: 20, width: 100, height: 1040 };
    const p = placeBubble(anchor, bubble, area);
    expect(p.side).toBe('right');
    expect(p.x).toBe(300 + GAP);
  });

  it('uses the left side when the right one is full too', () => {
    const anchor = { x: 1700, y: 20, width: 200, height: 1040 };
    expect(placeBubble(anchor, bubble, area).side).toBe('left');
  });

  it('never covers the anchor and always stays on screen, wherever the anchor is', () => {
    for (let x = 0; x <= area.width; x += 160) {
      for (let y = 0; y <= area.height; y += 90) {
        const anchor = { x, y, width: 60, height: 24 };
        const p = placeBubble(anchor, bubble, area);
        expect(inside(p), `at ${x},${y}`).toBe(true);
        expect(overlaps({ ...p, ...bubble }, anchor), `at ${x},${y}`).toBe(false);
      }
    }
  });

  it('clamps a bubble bigger than the display instead of failing', () => {
    const p = placeBubble({ x: 10, y: 10, width: 10, height: 10 }, { width: 3000, height: 50 }, area);
    expect(p.x).toBe(EDGE);
  });
});

describe('clampPoint', () => {
  it('keeps the triangle on screen', () => {
    expect(clampPoint({ x: 1915, y: -4 }, 20, area)).toEqual({ x: 1900, y: 0 });
  });
});
