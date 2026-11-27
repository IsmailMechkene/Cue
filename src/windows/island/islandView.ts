// Pure view logic for the island (unit-tested): its sizes, which layout it shows, what the
// status pill says, and the rects reported to the main process (electron/island.cjs) for
// hover and hit testing. All values are window-local DIPs.
import type { CursorSnapshot, CursorState, IslandRects, Rect } from '../../types';

/** Mirrors WINDOW_SIZE in electron/island.cjs and the --island-* sizes in tokens.css. */
export const ISLAND = {
  window: { width: 880, height: 560 },
  sliver: { width: 60, height: 7, top: 4 },
  pill: { width: 156, height: 34 },
  panel: { width: 540, height: 410 },
  wide: { width: 820, height: 520 },
  /** Extra room around the sliver / pill that still counts as hovering it. */
  hoverPad: { x: 30, y: 16 },
} as const;

export type IslandLayout = 'idle' | 'status' | 'panel' | 'wide';

export type StatusKind = 'listening' | 'dictating' | 'thinking' | 'speaking' | 'pointing' | 'notFound' | 'guide';
export interface IslandStatus { kind: StatusKind; label: string; }

/** What the status pill shows for a cursor snapshot, or null when the island is idle. */
export function statusFor(snap: CursorSnapshot): IslandStatus | null {
  switch (snap.state) {
    case 'listening':
      return { kind: 'listening', label: 'Listening' };
    case 'dictating':
      return { kind: 'dictating', label: 'Dictating' };
    case 'thinking':
      return { kind: 'thinking', label: 'Thinking' };
    case 'speaking':
      return { kind: 'speaking', label: 'Speaking' };
    case 'pointing':
      return { kind: 'pointing', label: 'Pointing' };
    case 'notFound':
      return { kind: 'notFound', label: 'Not found' };
    case 'guide':
      return { kind: 'guide', label: snap.step ? `Step ${snap.step.index + 1} of ${snap.step.total}` : 'Guide' };
    default:
      return null;
  }
}

/** The panel wins over the status pill; the status pill wins over the idle sliver. */
export function layoutFor(open: boolean, wide: boolean, status: IslandStatus | null): IslandLayout {
  if (open) return wide ? 'wide' : 'panel';
  return status ? 'status' : 'idle';
}

/** A box of `size` centred in the window, `top` DIPs from its top edge. */
export function centred(size: { width: number; height: number }, top = 0): Rect {
  return { x: (ISLAND.window.width - size.width) / 2, y: top, width: size.width, height: size.height };
}

function padded(r: Rect, pad: { x: number; y: number }): Rect {
  return { x: r.x - pad.x, y: Math.max(0, r.y - pad.y), width: r.width + pad.x * 2, height: r.y + r.height + pad.y - Math.max(0, r.y - pad.y) };
}

/**
 * Hover and hit rects for a layout. The sliver and pill never take clicks (they sit over browser
 * tabs and title bars); the open panel does. `chips` is the measured chip row, if shown.
 */
export function islandRects(layout: IslandLayout, chips: Rect | null = null): IslandRects {
  const hit: Rect[] = [];
  let hover: Rect;
  if (layout === 'panel' || layout === 'wide') {
    hover = centred(layout === 'wide' ? ISLAND.wide : ISLAND.panel);
    hit.push(hover);
  } else if (layout === 'status') {
    hover = padded(centred(ISLAND.pill), ISLAND.hoverPad);
  } else {
    hover = padded(centred(ISLAND.sliver, ISLAND.sliver.top), ISLAND.hoverPad);
  }
  if (chips && layout !== 'panel' && layout !== 'wide') hit.push(chips);
  return { hover, hit };
}

/** States that end with an answer the user may want to clear (the "× Clear" chip). */
const ANSWERED: CursorState[] = ['speaking', 'pointing', 'notFound'];

/** True when the cursor just finished answering: offer the Clear chip. */
export function offersClear(prev: CursorState, next: CursorState): boolean {
  return next === 'idle' && ANSWERED.includes(prev);
}

/** How long the Clear chip stays without being hovered or focused. */
export const CHIP_TIMEOUT_MS = 8000;
