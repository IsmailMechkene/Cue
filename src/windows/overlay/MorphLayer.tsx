import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MorphLook, MorphMessage, Rect } from '../../types';

type Start = Extract<MorphMessage, { phase: 'start' }>;

/** How long the shape takes to fade once the destination is on screen under it. */
const CLEAR_FADE_MS = 140;

/** One easing for the whole shape, so it moves as one piece: quick off the mark, long settle. */
const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';

/**
 * The surface each end of the morph wears, from the island tokens. Edges are what each surface
 * really draws (the window's 1px inner edge, the notch's hairline), never a large blurred
 * shadow: a blur would be repainted every frame on a full-screen window, and the real window
 * has none, so it would pop at the swap.
 */
function look(kind: MorphLook) {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  switch (kind) {
    case 'notch':
      return { background: v('--island-bg'), edge: `0 0 0 1px ${v('--island-edge')}`, dots: 0 };
    case 'panel':
      return { background: v('--island-surface'), edge: `0 0 0 1px ${v('--island-line')}`, dots: 0 };
    default:
      return { background: v('--island-surface'), edge: `inset 0 0 0 1px ${v('--island-line')}`, dots: 1 };
  }
}

const box = (r: Rect, radius: number) => ({ left: `${r.x}px`, top: `${r.y}px`, width: `${r.width}px`, height: `${r.height}px`, borderRadius: `${radius}px` });

/**
 * The shape that travels between the main window and the island (electron/morph.cjs). It is
 * drawn over the leaving surface first (wearing the window's snapshot at the window's end), so
 * hiding that surface changes nothing on screen; then it flies to the destination, which
 * appears in exactly the spot where it lands.
 */
export function MorphLayer() {
  const [morph, setMorph] = useState<Start | null>(null);
  const shapeRef = useRef<HTMLDivElement>(null);
  const dotsRef = useRef<HTMLDivElement>(null);
  const shotRef = useRef<HTMLImageElement>(null);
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
          const anims = [
            shape.animate(
              [
                { ...box(m.from, m.fromRadius), backgroundColor: a.background, boxShadow: a.edge },
                { ...box(m.to, m.toRadius), backgroundColor: b.background, boxShadow: b.edge },
              ],
              timing,
            ),
          ];
          const dots = dotsRef.current?.animate([{ opacity: a.dots }, { opacity: b.dots }], { ...timing, easing: 'linear', duration: m.ms * 0.5 });
          if (dots) anims.push(dots);
          // The window's own picture: gone in the first third when leaving it, in over the last
          // part when arriving, so the window appears with its content already showing.
          const shot = shotRef.current;
          if (shot) {
            const leaving = m.fromLook === 'window';
            anims.push(
              shot.animate(
                leaving
                  ? [{ opacity: 1 }, { opacity: 0, offset: 0.32 }, { opacity: 0 }]
                  : [{ opacity: 0 }, { opacity: 0, offset: 0.55 }, { opacity: 1 }],
                { duration: m.ms, easing: 'linear', fill: 'forwards' },
              ),
            );
          }
          running.current = anims;
          anims[0].onfinish = () => window.cue?.overlay.morphEvent(m.id, 'done');
        } else if (msg.phase === 'clear') {
          if (current.current?.id !== msg.id) return;
          // The destination is on screen under the shape, identical: fade the shape away rather
          // than drop it, so a destination a frame late still never leaves a gap.
          const shape = shapeRef.current;
          const drop = () => {
            if (current.current?.id !== msg.id) return;
            current.current = null;
            running.current = [];
            setMorph(null);
          };
          if (!shape) return drop();
          const fade = shape.animate([{ opacity: 1 }, { opacity: 0 }], { duration: CLEAR_FADE_MS, easing: 'ease-out', fill: 'forwards' });
          // Cancelled (with the rest) if a new morph starts on this same element meanwhile.
          running.current = [...running.current, fade];
          fade.onfinish = drop;
        }
      }),
    [],
  );

  // Drawn over the leaving surface (snapshot decoded first): tell main once that frame is up.
  useLayoutEffect(() => {
    if (!morph) return;
    const id = morph.id;
    const signal = () => requestAnimationFrame(() => requestAnimationFrame(() => window.cue?.overlay.morphEvent(id, 'ready')));
    const shot = shotRef.current;
    if (shot) shot.decode().then(signal, signal);
    else signal();
  }, [morph]);

  if (!morph) return null;
  const a = look(morph.fromLook);
  return (
    <div ref={shapeRef} className="morph" style={{ ...box(morph.from, morph.fromRadius), backgroundColor: a.background, boxShadow: a.edge }}>
      <div ref={dotsRef} className="morph__dots" style={{ opacity: a.dots }} />
      {morph.image && (
        <img ref={shotRef} className="morph__shot" src={morph.image} alt="" style={{ opacity: morph.fromLook === 'window' ? 1 : 0 }} />
      )}
    </div>
  );
}
