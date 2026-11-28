// Pure view logic for the island (unit-tested): its sizes, which layout it shows, what the live
// card says, and the rects reported to the main process (electron/island.cjs) for hover and hit
// testing. All values are window-local DIPs.
import type { CursorSnapshot, CursorState, IslandRects, Rect } from '../../types';

/** Mirrors WINDOW_SIZE in electron/island.cjs. Everything hangs from `top`, the idle notch's top edge. */
export const ISLAND = {
  window: { width: 980, height: 640 },
  top: 4,
  /** The idle notch: a small capsule with Cue's triangle in it. */
  sliver: { width: 30, height: 10 },
  /** The live card before it has measured its content. */
  pill: { width: 200, height: 36 },
  /** The live card grows with its text up to this width. */
  liveMaxWidth: 460,
  panel: { width: 540, height: 410 },
  wide: { width: 820, height: 520 },
  /** Extra room around the sliver / live card that still counts as hovering it. */
  hoverPad: { x: 30, y: 16 },
} as const;

export type IslandLayout = 'idle' | 'status' | 'panel' | 'wide';

export type StatusKind = 'listening' | 'dictating' | 'thinking' | 'speaking' | 'pointing' | 'notFound' | 'guide';

/**
 * What the live card shows: a short label, and the words that matter right now.
 * The island is your side of the conversation (what you say, what you asked, what Cue is
 * looking at, guide progress); what Cue says shows at the cursor, next to what it points at.
 * Nothing is shown in both places.
 */
export interface IslandStatus {
  kind: StatusKind;
  label: string;
  /** listening / dictating: what you've said so far. Otherwise the question being answered. */
  text?: string;
  /** guide: 0-based step and step count, for the progress bar. */
  step?: { index: number; total: number };
  /** Cue is looking at the screen (thinking, or checking a guide step). */
  busy?: boolean;
}

/** How many characters of a live transcript fit on the card's one line. */
const TRANSCRIPT_CHARS = 64;

/** The end of `text`, so the newest words of a long transcript stay in view. */
export function tail(text: string, max = TRANSCRIPT_CHARS): string {
  const t = text.trim();
  if (t.length <= max) return t;
  const cut = t.slice(-(max - 1));
  const space = cut.indexOf(' ');
  return `…${space > 0 && space < 12 ? cut.slice(space + 1) : cut}`;
}

export interface StatusContext {
  /** The question being answered (the chat's pending or latest question). */
  question?: string;
  /** Settings → Captions. Off: the cursor shows no answer text, so the island shows it instead. */
  captions?: boolean;
}

/** What the live card shows for a cursor snapshot, or null when the island is idle. */
export function statusFor(snap: CursorSnapshot, ctx: StatusContext = {}): IslandStatus | null {
  const asked = ctx.question?.trim() ? tail(ctx.question, 90) : undefined;
  // With captions on the answer is at the cursor; the island keeps your question.
  const said = ctx.captions === false ? snap.caption?.trim() || asked : asked;
  switch (snap.state) {
    case 'listening':
      return { kind: 'listening', label: 'Listening', text: snap.transcript ? tail(snap.transcript) : undefined };
    case 'dictating':
      return { kind: 'dictating', label: 'Dictating', text: snap.transcript ? tail(snap.transcript) : undefined };
    case 'thinking':
      return { kind: 'thinking', label: snap.app ? `Looking at ${snap.app}` : 'Thinking', text: snap.transcript ? tail(snap.transcript, 90) : asked, busy: true };
    case 'speaking':
      return { kind: 'speaking', label: 'Speaking', text: said };
    case 'pointing':
      return { kind: 'pointing', label: 'Pointing', text: said };
    case 'notFound':
      return { kind: 'notFound', label: 'Not found', text: said };
    case 'guide':
      return {
        kind: 'guide',
        label: snap.step ? `Step ${snap.step.index + 1} of ${snap.step.total}` : 'Guide',
        // The goal; the step itself is in the bubble at the cursor.
        text: asked,
        step: snap.step,
        busy: Boolean(snap.checking),
      };
    default:
      return null;
  }
}

/** The panel wins over the live card; the live card wins over the idle sliver. */
export function layoutFor(open: boolean, wide: boolean, status: IslandStatus | null): IslandLayout {
  if (open) return wide ? 'wide' : 'panel';
  return status ? 'status' : 'idle';
}

/** A box of `size` centred in the window, `top` DIPs from its top edge. */
export function centred(size: { width: number; height: number }, top: number = ISLAND.top): Rect {
  return { x: (ISLAND.window.width - size.width) / 2, y: top, width: size.width, height: size.height };
}

function padded(r: Rect, pad: { x: number; y: number }): Rect {
  return { x: r.x - pad.x, y: Math.max(0, r.y - pad.y), width: r.width + pad.x * 2, height: r.y + r.height + pad.y - Math.max(0, r.y - pad.y) };
}

/**
 * Hover and hit rects for a layout. The sliver and live card never take clicks (they sit over
 * browser tabs and title bars); the open panel does. `chips` is the measured chip row, if shown;
 * `live` the measured live card (its size follows its text).
 */
export function islandRects(layout: IslandLayout, chips: Rect | null = null, live: Rect | null = null): IslandRects {
  const hit: Rect[] = [];
  let hover: Rect;
  if (layout === 'panel' || layout === 'wide') {
    hover = centred(layout === 'wide' ? ISLAND.wide : ISLAND.panel);
    hit.push(hover);
  } else if (layout === 'status') {
    hover = padded(live ?? centred(ISLAND.pill), ISLAND.hoverPad);
  } else {
    hover = padded(centred(ISLAND.sliver), ISLAND.hoverPad);
  }
  if (chips && layout !== 'panel' && layout !== 'wide') hit.push(chips);
  return { hover, hit };
}

/** States that end with an answer the user may want to clear or see again. */
const ANSWERED: CursorState[] = ['speaking', 'pointing', 'notFound'];

/** True when the cursor just finished answering: offer the actions under the island. */
export function offersClear(prev: CursorState, next: CursorState): boolean {
  return next === 'idle' && ANSWERED.includes(prev);
}

/** How long the actions under the island stay without being hovered or focused. */
export const CHIP_TIMEOUT_MS = 8000;
