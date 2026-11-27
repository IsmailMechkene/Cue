import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MorphLook, MorphMessage, Rect } from '../../types';

/** Matches MORPH_MS in electron/morph.cjs (the main process sends the actual value). */
type Start = Extract<MorphMessage, { phase: 'start' }>;

/** One easing for every property, so the shape moves as one piece: quick off the mark, long settle. */
const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';

/** The surface each end of the morph wears, read from the island tokens so it matches exactly. */
function look(kind: MorphLook) {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  switch (kind) {
    case 'notch':
      return { background: v('--island-bg'), shadow: v('--island-sliver-shadow'), dots: 0 };
    case 'panel':
      return { background: v('--island-surface'), shadow: v('--island-shadow'), dots: 0 };
    default:
      // The main window: surface, faint dot grid, 1px edge.
      return { background: v('--island-surface'), shadow: `0 0 0 1px ${v('--island-line')}, 0 24px 60px -16px rgba(0, 0, 0, 0.6)`, dots: 1 };
  }
}

const box = (r: Rect, radius: number) => ({ left: `${r.x}px`, top: `${r.y}px`, width: `${r.width}px`, height: `${r.height}px`, borderRadius: `${radius}px` });

/**
 * The shape that travels between the main window and the island (electron/morph.cjs). It is
 * drawn over the leaving surface first, so hiding that surface changes nothing on screen; then
 * it flies to the destination, which appears in exactly the spot where it lands.
 */
export function MorphLayer() {
  const [morph, setMorph] = useState<Start | null>(null);
  const shapeRef = useRef<HTMLDivElement>(null);
  const dotsRef = useRef<HTMLDivElement>(null);
  const current = useRef<Start | null>(null);
  const running = useRef<Animation[]>([]);

  useEffect(
    () =>
      window.cue?.overlay.onMorph((msg) => {
        if (msg.phase === 'start') {
          running.current.forEach((a) => a.cancel());
          running.current = [];
          current.current = msg;
          setMorph(msg);
        } else if (msg.phase === 'go') {
          const m = current.current;
          const shape = shapeRef.current;
          if (!m || m.id !== msg.id || !shape) return window.cue?.overlay.morphEvent(msg.id, 'done');
          const a = look(m.fromLook);
          const b = look(m.toLook);
          const timing: KeyframeAnimationOptions = { duration: m.ms, easing: EASE, fill: 'forwards' };
          const move = shape.animate(
            [
              { ...box(m.from, m.fromRadius), backgroundColor: a.background, boxShadow: a.shadow },
              { ...box(m.to, m.toRadius), backgroundColor: b.background, boxShadow: b.shadow },
            ],
            timing,
          );
          const dots = dotsRef.current?.animate([{ opacity: a.dots }, { opacity: b.dots }], { ...timing, duration: m.ms * 0.6 });
          running.current = dots ? [move, dots] : [move];
          move.onfinish = () => window.cue?.overlay.morphEvent(m.id, 'done');
        } else if (msg.phase === 'clear') {
          if (current.current?.id !== msg.id) return;
          current.current = null;
          running.current = [];
          setMorph(null);
        }
      }),
    [],
  );

  // Drawn over the leaving surface: tell main once that frame is on screen.
  useLayoutEffect(() => {
    if (!morph) return;
    const id = morph.id;
    requestAnimationFrame(() => requestAnimationFrame(() => window.cue?.overlay.morphEvent(id, 'ready')));
  }, [morph]);

  if (!morph) return null;
  const a = look(morph.fromLook);
  return (
    <div
      ref={shapeRef}
      className="morph"
      style={{ ...box(morph.from, morph.fromRadius), backgroundColor: a.background, boxShadow: a.shadow }}
    >
      <div ref={dotsRef} className="morph__dots" style={{ opacity: a.dots }} />
    </div>
  );
}
