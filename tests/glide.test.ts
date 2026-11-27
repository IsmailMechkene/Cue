import { describe, expect, it } from 'vitest';
import { at, dist, settled, step } from '../src/windows/overlay/glide';

const FRAME = 1 / 60;

function fly(from: { x: number; y: number }, goal: { x: number; y: number }, maxFrames = 300) {
  const g = at(from);
  const path: number[] = [];
  let frames = 0;
  while (!settled(g, goal) && frames < maxFrames) {
    step(g, goal, FRAME);
    path.push(dist(from, g.pos));
    frames++;
  }
  return { g, frames, path };
}

describe('glide', () => {
  it('settles on the goal in well under a second', () => {
    const goal = { x: 1200, y: 640 };
    const { g, frames } = fly({ x: 100, y: 100 }, goal);
    expect(settled(g, goal)).toBe(true);
    expect(frames * FRAME).toBeLessThan(0.9);
  });

  it('eases in: the first frame covers far less than an even share of the way', () => {
    const { path } = fly({ x: 0, y: 0 }, { x: 1000, y: 0 });
    expect(path[0]).toBeLessThan(1000 / path.length / 2);
  });

  it('barely overshoots', () => {
    const from = { x: 0, y: 0 };
    const goal = { x: 1000, y: 0 };
    const { path } = fly(from, goal);
    expect(Math.max(...path)).toBeLessThan(1000 * 1.01);
  });

  it('bends toward a goal that moves mid-flight without jumping', () => {
    const g = at({ x: 0, y: 0 });
    for (let i = 0; i < 10; i++) step(g, { x: 800, y: 0 }, FRAME);
    const before = { ...g.pos };
    step(g, { x: 0, y: 800 }, FRAME);
    expect(dist(before, g.pos)).toBeLessThan(80);
  });

  it('a long stalled frame does not teleport it', () => {
    const g = at({ x: 0, y: 0 });
    step(g, { x: 1000, y: 0 }, 2);
    expect(g.pos.x).toBeLessThan(1000);
    expect(Number.isFinite(g.pos.x)).toBe(true);
  });
});
