import { describe, expect, it } from 'vitest';
import { buildStroke, reached, rng } from '../src/windows/main/pages/chat/brush';

/** A fake SVGPathElement: an L shape, 100 right then 100 down (one sharp corner in the middle). */
function lPath() {
  return {
    getTotalLength: () => 200,
    getPointAtLength: (d: number) => (d <= 100 ? { x: 20 + d, y: 40 } : { x: 120, y: 40 + (d - 100) }),
  } as unknown as SVGPathElement;
}

describe('doodle brush', () => {
  const { points, length } = buildStroke(lPath(), rng(7));

  it('runs from 0 to 1 in time and only forwards', () => {
    expect(points[0].t).toBe(0);
    expect(points.at(-1)!.t).toBeCloseTo(1);
    for (let i = 1; i < points.length; i++) expect(points[i].t).toBeGreaterThanOrEqual(points[i - 1].t);
  });

  it('flicks a little past the end of the shape', () => {
    expect(length).toBeGreaterThan(200 * 0.94 + 5);
  });

  it('tapers at both ends and is fuller in between', () => {
    const mid = Math.max(...points.map((p) => p.w));
    expect(points[0].w).toBeLessThan(mid * 0.5);
    expect(points.at(-1)!.w).toBeLessThan(mid * 0.5);
  });

  it('slows into the sharp corner and is fuller there', () => {
    // Time per unit of length: around the corner vs on the first straight.
    const pace = (from: number, to: number) => {
      const a = points.find((p) => p.s >= from)!;
      const b = points.find((p) => p.s >= to)!;
      return (b.t - a.t) / (b.s - a.s);
    };
    const corner = points.reduce((best, p) => (p.turn > best.turn ? p : best));
    expect(corner.turn).toBeGreaterThan(0.5);
    expect(pace(corner.s - 4, corner.s + 4)).toBeGreaterThan(pace(40, 60) * 1.5);
    const straight = points.find((p) => p.s >= 50)!;
    expect(corner.w).toBeGreaterThan(straight.w);
  });

  it('finds the last point the tip has passed', () => {
    expect(reached(points, 0)).toBe(0);
    expect(reached(points, 1)).toBe(points.length - 1);
    const i = reached(points, 0.5);
    expect(points[i].t).toBeLessThanOrEqual(0.5);
    expect(points[i + 1].t).toBeGreaterThan(0.5);
  });

  it('wobbles differently on every run', () => {
    const other = buildStroke(lPath(), rng(8)).points;
    expect(other[40].x).not.toBeCloseTo(points[40].x, 3);
  });
});
