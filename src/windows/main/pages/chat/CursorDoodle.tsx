import { useCallback, useEffect, useRef, useState } from 'react';
import { CueTriangle } from '../../../../components/icons';
import { useSettings } from '../../../../hooks/useSettings';
import { DOODLES, DOODLE_BOX, type Doodle } from './doodles';

/** The cursor's tip (TRIANGLE_PATH starts at 5, 3.5 of 24) at this size, so the line comes out of it. */
const CURSOR = 18;
const TIP = { x: (5 / 24) * CURSOR, y: (3.5 / 24) * CURSOR };

/** First doodle after the new chat has sat untouched this long; then now and then, a few times. */
const FIRST_MS = 6000;
const AGAIN_MS: [number, number] = [45000, 90000];
const MAX_PER_VISIT = 3;
/** Drawing speed (box px per ms), clamped to a comfortable range. */
const SPEED = 0.26;
const DRAW_MS: [number, number] = [1300, 2400];
const HOLD_MS = 650;
const FADE_MS = 900;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const between = ([a, b]: [number, number]) => a + Math.random() * (b - a);
const clamp = (v: number, [a, b]: [number, number]) => Math.min(b, Math.max(a, v));

function useReducedMotion() {
  const [settings] = useSettings();
  const [os, setOs] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setOs(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return settings.reduceMotion || os;
}

/**
 * The new chat's easter egg: now and then Cue's triangle glides into the empty space, draws a
 * little glowing doodle with sparks trailing off its tip, taps once, and leaves while the
 * drawing fades. Rare on purpose (once after a few quiet seconds, then a couple of times a few
 * minutes apart); double-clicking the empty space draws one at once. Never with reduced
 * motion, while the window is in the background, or while you're typing.
 */
export function CursorDoodle({ busy = false }: { busy?: boolean }) {
  const reduced = useReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const sparksRef = useRef<SVGGElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const [doodle, setDoodle] = useState<Doodle | null>(null);
  const playing = useRef(false);
  const plays = useRef(0);
  const last = useRef<string | null>(null);
  const frame = useRef(0);
  const busyRef = useRef(busy);
  busyRef.current = busy;

  /**
   * Picks a doodle (never the same twice running) and starts it, if the stage has room. A
   * double-click (`byHand`) plays even past the visit's limit.
   */
  const play = useCallback((byHand = false) => {
    if (playing.current || reduced || (!byHand && document.hidden)) return;
    const stage = stageRef.current;
    if (!stage || stage.clientHeight < 120 || stage.clientWidth < 200) return;
    const options = DOODLES.filter((d) => d.name !== last.current);
    const next = options[Math.floor(Math.random() * options.length)];
    last.current = next.name;
    playing.current = true;
    plays.current++;
    setDoodle(next);
  }, [reduced]);

  // The schedule: a first one after a quiet spell, then a few more, far apart.
  useEffect(() => {
    if (reduced) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = (ms: number) => {
      timer = setTimeout(() => {
        if (plays.current >= MAX_PER_VISIT) return;
        // Typing or the window in the background: try again a little later instead.
        if (busyRef.current || document.hidden || !document.hasFocus()) return schedule(8000);
        play();
        schedule(between(AGAIN_MS));
      }, ms);
    };
    schedule(FIRST_MS);
    return () => clearTimeout(timer);
  }, [reduced, play]);

  // One run: draw (cursor on the tip, sparks off it), tap, fade away.
  useEffect(() => {
    const path = pathRef.current;
    const cursor = cursorRef.current;
    const sparks = sparksRef.current;
    if (!doodle || !path || !cursor || !sparks) return;
    const length = path.getTotalLength();
    const drawMs = clamp(length / SPEED, DRAW_MS);
    // The drawing keeps its aspect ratio inside the canvas (preserveAspectRatio meet): map box
    // units to canvas px with the same scale and centring.
    const rect = path.ownerSVGElement!.getBoundingClientRect();
    const scale = Math.min(rect.width / DOODLE_BOX.width, rect.height / DOODLE_BOX.height);
    const ox = (rect.width - DOODLE_BOX.width * scale) / 2;
    const oy = (rect.height - DOODLE_BOX.height * scale) / 2;
    const anims: Animation[] = [];
    let lastSpark = 0;
    let cancelled = false;

    const place = (x: number, y: number) => {
      cursor.style.transform = `translate(${ox + x * scale - TIP.x}px, ${oy + y * scale - TIP.y}px)`;
    };
    const spark = (x: number, y: number) => {
      const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      c.setAttribute('cx', String(x));
      c.setAttribute('cy', String(y));
      c.setAttribute('r', String(0.8 + Math.random() * 1.4));
      c.setAttribute('class', 'doodle__spark');
      sparks.appendChild(c);
      const dx = (Math.random() - 0.5) * 22;
      const dy = (Math.random() - 0.2) * 18;
      const a = c.animate(
        [
          { opacity: 0.95, transform: 'translate(0, 0)' },
          { opacity: 0, transform: `translate(${dx}px, ${dy}px)` },
        ],
        { duration: 500 + Math.random() * 400, easing: 'ease-out' },
      );
      a.onfinish = () => c.remove();
    };

    path.style.strokeDasharray = `${length}`;
    path.style.strokeDashoffset = `${length}`;
    const start0 = path.getPointAtLength(0);
    place(start0.x, start0.y);
    anims.push(cursor.animate([{ opacity: 0, scale: '0.6' }, { opacity: 1, scale: '1' }], { duration: 260, easing: 'ease-out', fill: 'forwards' }));

    const began = performance.now() + 280;
    const tick = (now: number) => {
      if (cancelled) return;
      const t = Math.min(1, Math.max(0, (now - began) / drawMs));
      const along = easeInOut(t) * length;
      path.style.strokeDashoffset = `${length - along}`;
      const p = path.getPointAtLength(along);
      place(p.x, p.y);
      if (t > 0 && t < 1 && now - lastSpark > 55) {
        lastSpark = now;
        spark(p.x, p.y);
      }
      if (t < 1) {
        frame.current = requestAnimationFrame(tick);
        return;
      }
      // Done: a tap, then the drawing fades and the cursor drifts off.
      anims.push(cursor.animate([{ scale: '1' }, { scale: '0.78' }, { scale: '1' }], { duration: 260, delay: 120, easing: 'ease-in-out' }));
      const fade = path.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, delay: HOLD_MS, easing: 'ease-in', fill: 'forwards' });
      const leave = cursor.animate(
        [
          { opacity: 1, translate: '0 0' },
          { opacity: 0, translate: '14px -10px' },
        ],
        { duration: 420, delay: HOLD_MS + 200, easing: 'ease-in', fill: 'forwards' },
      );
      anims.push(fade, leave);
      fade.onfinish = () => {
        playing.current = false;
        setDoodle(null);
      };
    };
    frame.current = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame.current);
      anims.forEach((a) => a.cancel());
      sparks.replaceChildren();
      playing.current = false;
    };
  }, [doodle]);

  return (
    <div ref={stageRef} className="doodle" onDoubleClick={() => play(true)} aria-hidden="true">
      {doodle && (
        <div className="doodle__canvas">
          <svg className="doodle__svg" viewBox={`0 0 ${DOODLE_BOX.width} ${DOODLE_BOX.height}`}>
            <path ref={pathRef} className="doodle__line" d={doodle.d} />
            <g ref={sparksRef} />
          </svg>
          <div ref={cursorRef} className="doodle__cursor">
            <CueTriangle size={CURSOR} />
          </div>
        </div>
      )}
    </div>
  );
}
