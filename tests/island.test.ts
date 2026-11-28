import { describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';
import { ISLAND, centred, islandRects, layoutFor, offersClear, statusFor, tail } from '../src/windows/island/islandView';
import type { CursorSnapshot } from '../src/types';

const require = createRequire(import.meta.url);
const { createIslandModel, REST_MS, GRACE_MS } = require('../electron/islandModel.cjs');
const { topCentre, inside } = require('../electron/geometry.cjs');

function model() {
  vi.useFakeTimers();
  const changes: { open: boolean; pinned: boolean }[] = [];
  const m = createIslandModel({ onChange: (s: { open: boolean; pinned: boolean }) => changes.push(s) });
  return { m, changes };
}

describe('island model: hover', () => {
  it('peeks while the pointer rests, until the panel opens or the pointer leaves', () => {
    vi.useFakeTimers();
    const peeks: boolean[] = [];
    const m = createIslandModel({ onPeek: (p: boolean) => peeks.push(p) });
    m.pointer(true);
    expect(peeks).toEqual([true]);
    m.pointer(false); // a quick pass
    expect(peeks).toEqual([true, false]);
    m.pointer(true);
    vi.advanceTimersByTime(REST_MS);
    expect(peeks).toEqual([true, false, true, false]);
    expect(m.get().open).toBe(true);
  });

  it('opens only after the pointer rests for REST_MS', () => {
    const { m } = model();
    m.pointer(true);
    vi.advanceTimersByTime(REST_MS - 1);
    expect(m.get().open).toBe(false);
    vi.advanceTimersByTime(1);
    expect(m.get()).toEqual({ open: true, pinned: false });
  });

  it('a quick pass over the sliver never opens it', () => {
    const { m, changes } = model();
    m.pointer(true);
    vi.advanceTimersByTime(REST_MS / 2);
    m.pointer(false);
    vi.advanceTimersByTime(REST_MS * 4);
    expect(changes).toEqual([]);
  });

  it('closes GRACE_MS after the pointer leaves; re-entry cancels the close', () => {
    const { m } = model();
    m.pointer(true);
    vi.advanceTimersByTime(REST_MS);
    m.pointer(false);
    vi.advanceTimersByTime(GRACE_MS - 10);
    m.pointer(true); // crossed back in (e.g. the gap between pill and panel)
    vi.advanceTimersByTime(GRACE_MS * 3);
    expect(m.get().open).toBe(true);
    m.pointer(false);
    vi.advanceTimersByTime(GRACE_MS);
    expect(m.get().open).toBe(false);
  });

  it('ignores repeated polls with the same answer', () => {
    const { m, changes } = model();
    for (let i = 0; i < REST_MS / 50 + 5; i++) {
      m.pointer(true);
      vi.advanceTimersByTime(50);
    }
    expect(changes).toEqual([{ open: true, pinned: false }]);
  });
});

describe('island model: pin and dismiss', () => {
  it('a pinned panel stays open when the pointer leaves', () => {
    const { m } = model();
    m.pointer(true);
    vi.advanceTimersByTime(REST_MS);
    m.pin();
    m.pointer(false);
    vi.advanceTimersByTime(GRACE_MS * 5);
    expect(m.get()).toEqual({ open: true, pinned: true });
  });

  it('Escape while hovering stays closed until the pointer leaves and comes back', () => {
    const { m } = model();
    m.pointer(true);
    vi.advanceTimersByTime(REST_MS);
    m.dismiss();
    vi.advanceTimersByTime(REST_MS * 4);
    expect(m.get().open).toBe(false);
    m.pointer(false);
    m.pointer(true);
    vi.advanceTimersByTime(REST_MS);
    expect(m.get().open).toBe(true);
  });

  it('tray toggle opens pinned, then closes', () => {
    const { m } = model();
    m.togglePinned();
    expect(m.get()).toEqual({ open: true, pinned: true });
    m.togglePinned();
    expect(m.get()).toEqual({ open: false, pinned: false });
  });

  it('a pin Windows refused focus for falls back to a hover panel that closes on leave', () => {
    const { m } = model();
    m.togglePinned(); // tray click, pointer elsewhere
    m.unpin(); // island.cjs: focus() did not take
    expect(m.get()).toEqual({ open: true, pinned: false });
    vi.advanceTimersByTime(GRACE_MS);
    expect(m.get().open).toBe(false);
  });

  it('dismiss cancels a pending open', () => {
    const { m } = model();
    m.pointer(true);
    vi.advanceTimersByTime(REST_MS / 2);
    m.dismiss();
    vi.advanceTimersByTime(REST_MS);
    expect(m.get().open).toBe(false);
  });
});

describe('island model: voice takes over', () => {
  it('listening closes even a pinned panel and blocks hover-open until idle', () => {
    const { m } = model();
    m.pin();
    m.setBusy(true);
    expect(m.get()).toEqual({ open: false, pinned: false });
    m.pointer(false);
    m.pointer(true);
    vi.advanceTimersByTime(REST_MS * 2);
    expect(m.get().open).toBe(false);
    m.pin();
    expect(m.get().open).toBe(false);
    m.setBusy(false);
    m.pointer(false);
    m.pointer(true);
    vi.advanceTimersByTime(REST_MS);
    expect(m.get().open).toBe(true);
  });

  it('a talk press during the rest delay cancels the open', () => {
    const { m } = model();
    m.pointer(true);
    vi.advanceTimersByTime(REST_MS - 50);
    m.setBusy(true);
    vi.advanceTimersByTime(REST_MS);
    expect(m.get().open).toBe(false);
  });

  it('rapid busy flips emit no duplicate or stale states', () => {
    const { m, changes } = model();
    for (let i = 0; i < 10; i++) {
      m.setBusy(true);
      m.setBusy(false);
    }
    expect(changes).toEqual([]);
    expect(m.get()).toEqual({ open: false, pinned: false });
  });
});

describe('island placement', () => {
  const size = { width: 880, height: 560 };

  it('centres on the top edge of the primary display', () => {
    expect(topCentre({ x: 0, y: 0, width: 1920, height: 1080 }, size)).toEqual({ x: 520, y: 0, width: 880, height: 560 });
  });

  it('handles displays left of and above the primary (negative origins)', () => {
    expect(topCentre({ x: -1536, y: -200, width: 1536, height: 864 }, size)).toEqual({ x: -1208, y: -200, width: 880, height: 560 });
  });

  it('works in DIPs at 125% and 150% scaling (bounds already scaled by Electron)', () => {
    // 2560×1440 at 125% → 2048×1152 DIP; 1920×1080 at 150% → 1280×720 DIP.
    expect(topCentre({ x: 1920, y: 0, width: 2048, height: 1152 }, size).x).toBe(1920 + 584);
    expect(topCentre({ x: 0, y: 0, width: 1280, height: 720 }, size)).toEqual({ x: 200, y: 0, width: 880, height: 560 });
  });

  it('narrows to a display smaller than the window and rounds odd widths', () => {
    expect(topCentre({ x: 0, y: 0, width: 800, height: 500 }, size)).toEqual({ x: 0, y: 0, width: 800, height: 500 });
    expect(topCentre({ x: 0, y: 0, width: 1367, height: 768 }, size).x).toBe(244);
  });

  it('hit tests without slack', () => {
    const r = { x: 10, y: 0, width: 20, height: 10 };
    expect(inside({ x: 10, y: 0 }, r)).toBe(true);
    expect(inside({ x: 30, y: 5 }, r)).toBe(false);
    expect(inside({ x: 15, y: 5 }, null)).toBe(false);
  });
});

describe('island view', () => {
  const snap = (state: CursorSnapshot['state'], extra: Partial<CursorSnapshot> = {}): CursorSnapshot => ({ state, seq: 1, ...extra });

  it('labels each voice state, and shows nothing while idle', () => {
    expect(statusFor(snap('idle'))).toBeNull();
    expect(statusFor(snap('listening'))?.label).toBe('Listening');
    expect(statusFor(snap('thinking'))?.label).toBe('Thinking');
    expect(statusFor(snap('speaking'))?.label).toBe('Speaking');
    expect(statusFor(snap('guide', { step: { index: 1, total: 4 } }))?.label).toBe('Step 2 of 4');
  });

  it('the live card is your side: your words, the app Cue looks at, your question while it answers', () => {
    expect(statusFor(snap('listening', { transcript: 'how do I' }))?.text).toBe('how do I');
    const thinking = statusFor(snap('thinking', { transcript: 'How do I export?', app: 'Excel' }));
    expect(thinking?.label).toBe('Looking at Excel');
    expect(thinking?.text).toBe('How do I export?');
    expect(thinking?.busy).toBe(true);
    // The answer is at the cursor; the island keeps the question, never the same words twice.
    const ctx = { question: 'How do I export?', captions: true };
    expect(statusFor(snap('speaking', { caption: 'Click Export.' }), ctx)?.text).toBe('How do I export?');
    expect(statusFor(snap('notFound', { caption: "I can't see that here" }), ctx)?.text).toBe('How do I export?');
    // Captions off: the cursor shows no text, so the island shows the answer.
    expect(statusFor(snap('speaking', { caption: 'Click Export.' }), { ...ctx, captions: false })?.text).toBe('Click Export.');
    const step = statusFor(snap('guide', { step: { index: 0, total: 3 }, caption: 'Click File.', checking: true }), ctx);
    expect(step?.text).toBe('How do I export?'); // the goal; the step is in the bubble at the cursor
    expect(step?.step).toEqual({ index: 0, total: 3 });
    expect(step?.busy).toBe(true);
  });

  it('keeps the newest words of a long transcript, cut at a word', () => {
    expect(tail('short one')).toBe('short one');
    const long = 'how do I change the theme in visual studio code from the very beginning to the very end please';
    const t = tail(long, 40);
    expect(t.startsWith('…')).toBe(true);
    expect(t.length).toBeLessThanOrEqual(40);
    expect(long.endsWith(t.slice(1))).toBe(true);
    expect(t[1]).not.toBe(' ');
  });

  it('hover follows the measured live card', () => {
    const live = centred({ width: 400, height: 58 });
    const { hover, hit } = islandRects('status', null, live);
    expect(hit).toEqual([]);
    expect(hover!.width).toBe(400 + ISLAND.hoverPad.x * 2);
    expect(hover!.y + hover!.height).toBe(live.y + live.height + ISLAND.hoverPad.y);
  });

  it('everything hangs from the notch top, not the screen edge', () => {
    expect(islandRects('panel').hover!.y).toBe(ISLAND.top);
    expect(ISLAND.top).toBeGreaterThan(0);
  });

  it('panel wins over status, status over idle', () => {
    const status = statusFor(snap('thinking'));
    expect(layoutFor(true, false, status)).toBe('panel');
    expect(layoutFor(true, true, null)).toBe('wide');
    expect(layoutFor(false, true, status)).toBe('status');
    expect(layoutFor(false, false, null)).toBe('idle');
  });

  it('the idle sliver and status pill never take clicks', () => {
    for (const layout of ['idle', 'status'] as const) {
      const r = islandRects(layout);
      expect(r.hit).toEqual([]);
      expect(r.hover).not.toBeNull();
    }
  });

  it('the idle hover region covers the sliver and stays near the top centre', () => {
    const { hover } = islandRects('idle');
    const sliver = centred(ISLAND.sliver, ISLAND.sliver.top);
    expect(hover!.x).toBeLessThan(sliver.x);
    expect(hover!.x + hover!.width).toBeGreaterThan(sliver.x + sliver.width);
    expect(hover!.y).toBe(0);
    expect(hover!.height).toBeLessThan(40);
  });

  it('the open panel is one hover + hit region, the wide one is bigger', () => {
    const panel = islandRects('panel');
    expect(panel.hit).toEqual([panel.hover]);
    expect(panel.hover).toEqual(centred(ISLAND.panel));
    expect(islandRects('wide').hover!.width).toBe(ISLAND.wide.width);
  });

  it('chips take clicks only while the panel is closed', () => {
    const chips = { x: 400, y: 46, width: 80, height: 24 };
    expect(islandRects('idle', chips).hit).toEqual([chips]);
    expect(islandRects('panel', chips).hit).toEqual([centred(ISLAND.panel)]);
  });

  it('offers Clear only when an answer has just finished', () => {
    expect(offersClear('speaking', 'idle')).toBe(true);
    expect(offersClear('pointing', 'idle')).toBe(true);
    expect(offersClear('notFound', 'idle')).toBe(true);
    expect(offersClear('listening', 'idle')).toBe(false); // talk key released with nothing said
    expect(offersClear('speaking', 'listening')).toBe(false);
  });

  it('keeps the panel inside the island window', () => {
    for (const s of [ISLAND.panel, ISLAND.wide]) {
      expect(s.width).toBeLessThan(ISLAND.window.width);
      expect(s.height).toBeLessThan(ISLAND.window.height);
    }
  });
});
