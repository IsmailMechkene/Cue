import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { imagePointToPhysical, hit } = require('../electron/geometry.cjs');

describe('imagePointToPhysical', () => {
  it('maps a downscaled screenshot point back to physical pixels', () => {
    // 3840-wide display sent to the model at 1568 px: scale = 1568 / 3840
    const capture = { display: { bounds: { x: 0, y: 0, width: 3840, height: 2160 } }, scale: 1568 / 3840 };
    expect(imagePointToPhysical({ x: 784, y: 441 }, capture, 20)).toEqual({ x: 1910, y: 1070, width: 20, height: 20 });
  });

  it('adds the display origin, including negative ones (monitor left of primary)', () => {
    const capture = { display: { bounds: { x: -1920, y: -200, width: 1920, height: 1080 } }, scale: 0.5 };
    expect(imagePointToPhysical({ x: 100, y: 50 }, capture, 10)).toEqual({ x: -1725, y: -105, width: 10, height: 10 });
  });

  it('maps from the snapshot region when the image is cropped to the app', () => {
    const capture = { display: { bounds: { x: 0, y: 0, width: 3840, height: 2160 } }, region: { x: 600, y: 300, width: 1500, height: 900 }, scale: 1 };
    expect(imagePointToPhysical({ x: 100, y: 50 }, capture, 10)).toEqual({ x: 695, y: 345, width: 10, height: 10 });
  });

  it('treats a zero scale as 1', () => {
    const capture = { display: { bounds: { x: 0, y: 0, width: 100, height: 100 } }, scale: 0 };
    expect(imagePointToPhysical({ x: 50, y: 50 }, capture, 2)).toEqual({ x: 49, y: 49, width: 2, height: 2 });
  });
});

describe('hit', () => {
  const rect = { x: 100, y: 100, width: 50, height: 20 };

  it('is true inside and on the edge', () => {
    expect(hit({ x: 125, y: 110 }, rect)).toBe(true);
    expect(hit({ x: 150, y: 120 }, rect)).toBe(true);
  });

  it('allows a little slack', () => {
    expect(hit({ x: 97, y: 98 }, rect)).toBe(true);
    expect(hit({ x: 97, y: 98 }, rect, 0)).toBe(false);
  });

  it('is false well outside', () => {
    expect(hit({ x: 200, y: 110 }, rect)).toBe(false);
  });
});

describe('close-up (zoom) points', () => {
  it('map back through the close-up region, including on a left-hand monitor', () => {
    const zoom = { display: { bounds: { x: -1500, y: 200, width: 400, height: 400 } }, scale: 1 };
    // Centre of a 32 px square around (120, 40) in the close-up.
    const r = imagePointToPhysical({ x: 120, y: 40 }, zoom);
    expect({ x: r.x + r.width / 2, y: r.y + r.height / 2 }).toEqual({ x: -1380, y: 240 });
  });
});
