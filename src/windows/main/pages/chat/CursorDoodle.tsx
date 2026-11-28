import { useCallback, useEffect, useRef, useState } from 'react';
import { CueTriangle } from '../../../../components/icons';
import { useSettings } from '../../../../hooks/useSettings';
import { DOODLES, DOODLE_BOX, type Doodle } from './doodles';
import { buildStroke, reached, rng, type BrushPoint } from './brush';

/** The cursor's tip (TRIANGLE_PATH starts at 5, 3.5 of 24) at this size, so the ink comes out of it. */
const CURSOR = 18;
const TIP = { x: (5 / 24) * CURSOR, y: (3.5 / 24) * CURSOR };

/** First doodle after the new chat has sat untouched this long; then now and then, a few times. */
const FIRST_MS = 6000;
const AGAIN_MS: [number, number] = [45000, 90000];
const MAX_PER_VISIT = 3;

// One run, in ms: appear, wind up (a small pull back), draw, settle, hold, dissolve tail-first.
const APPEAR_MS = 220;
const WINDUP_MS = 260;
/** Drawing time follows the stroke's length (box units per ms), within these bounds. */
const PACE = 0.2;
const DRAW_MS: [number, number] = [1500, 2700];
const HOLD_MS = 550;
const DISSOLVE_MS = 1100;
/** How much of the stroke behind the dissolving edge is still fading (box units). */
const DISSOLVE_SOFT = 46;

/**
 * Ink layers, back to front: two soft glows added on top of each other (so crossings glow
 * brighter, like light), the pink line, and a hot pale core. Width is × the stroke's width.
 */
const LAYERS = [
  { width: 4.6, alpha: 0.06, color: '255, 92, 140', add: true },
  { width: 2.4, alpha: 0.14, color: '255, 92, 140', add: true },
  { width: 1, alpha: 1, color: '255, 107, 147', add: false },
  { width: 0.34, alpha: 1, color: '255, 214, 226', add: false },
];
/**
 * The stroke is painted in short continuous runs of this many points, each at its own width and
 * fade: one path per run means no overlapping caps (beads) inside a run, and few draw calls.
 */
const RUN = 5;

const between = ([a, b]: [number, number]) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

interface Spark { x: number; y: number; vx: number; vy: number; born: number; life: number; size: number; spin: number; }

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
 * The new chat's easter egg: now and then Cue's triangle glides into the empty space and draws a
 * little doodle by hand: a brush stroke that thins where it's quick and fills out where it slows,
 * wobbles slightly and flicks off the end, in glowing ink with a hot core. The cursor winds up
 * before the first stroke, leans the way it moves, sheds sparks on sharp turns, and settles with a
 * wobble; then the ink dissolves from its tail like a comet while the cursor drifts off.
 * Rare on purpose; double-clicking the empty space draws one at once. Never with reduced motion,
 * while the window is in the background, or while you're typing.
 */
export function CursorDoodle({ busy = false }: { busy?: boolean }) {
  const reduced = useReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const [doodle, setDoodle] = useState<Doodle | null>(null);
  const playing = useRef(false);
  const plays = useRef(0);
  const last = useRef<string | null>(null);
  const busyRef = useRef(busy);
  busyRef.current = busy;

  /** Picks a doodle (never the same twice running) and starts it, if the stage has room. */
  const play = useCallback(
    (byHand = false) => {
      if (playing.current || reduced || (!byHand && document.hidden)) return;
      const stage = stageRef.current;
      if (!stage || stage.clientHeight < 120 || stage.clientWidth < 200) return;
      const options = DOODLES.filter((d) => d.name !== last.current);
      const next = options[Math.floor(Math.random() * options.length)];
      last.current = next.name;
      playing.current = true;
      plays.current++;
      setDoodle(next);
    },
    [reduced],
  );

  // The schedule: a first one after a quiet spell, then a few more, far apart.
  useEffect(() => {
    if (reduced) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = (ms: number) => {
      timer = setTimeout(() => {
        if (plays.current >= MAX_PER_VISIT) return;
        if (busyRef.current || document.hidden || !document.hasFocus()) return schedule(8000);
        play();
        schedule(between(AGAIN_MS));
      }, ms);
    };
    schedule(FIRST_MS);
    return () => clearTimeout(timer);
  }, [reduced, play]);

  // One run, all in one animation frame loop.
  useEffect(() => {
    const canvas = canvasRef.current;
    const path = pathRef.current;
    const cursor = cursorRef.current;
    const box = boxRef.current;
    if (!doodle || !canvas || !path || !cursor || !box) return;

    const { points, length } = buildStroke(path, rng((Math.random() * 2 ** 32) >>> 0));
    const drawMs = clamp(length / PACE, DRAW_MS[0], DRAW_MS[1]);

    // Canvas at device pixels; box units → canvas px with the same scale and centring as "meet".
    const rect = box.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const scale = Math.min(rect.width / DOODLE_BOX.width, rect.height / DOODLE_BOX.height);
    const ox = (rect.width - DOODLE_BOX.width * scale) / 2;
    const oy = (rect.height - DOODLE_BOX.height * scale) / 2;
    const X = (x: number) => ox + x * scale;
    const Y = (y: number) => oy + y * scale;
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const first = points[0];
    const ahead = points[Math.min(points.length - 1, 6)];
    const dirLen = Math.hypot(ahead.x - first.x, ahead.y - first.y) || 1;
    const back = { x: first.x - ((ahead.x - first.x) / dirLen) * 7, y: first.y - ((ahead.y - first.y) / dirLen) * 7 };

    const sparks: Spark[] = [];
    let lastTurnSpark = -1;
    let burst = false;
    let lean = 0;
    let prevTip = { x: first.x, y: first.y };
    let raf = 0;
    const t0 = performance.now();
    const drawFrom = APPEAR_MS + WINDUP_MS;
    const drawTo = drawFrom + drawMs;
    const dissolveFrom = drawTo + HOLD_MS;
    const end = dissolveFrom + DISSOLVE_MS;

    const emit = (p: { x: number; y: number }, count: number, now: number, force = 1) => {
      for (let k = 0; k < count; k++) {
        const a = Math.random() * Math.PI * 2;
        const v = (0.012 + Math.random() * 0.03) * force;
        sparks.push({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.008, born: now, life: 500 + Math.random() * 500, size: 1.4 + Math.random() * 2.2, spin: Math.random() * Math.PI });
      }
    };

    /** The stroke up to point \`upto\`; past the dissolving edge \`erase\` (box units, -1 = none) it fades out. */
    const strokeUpTo = (upto: number, erase: number) => {
      for (const layer of LAYERS) {
        ctx.globalCompositeOperation = layer.add ? 'lighter' : 'source-over';
        ctx.strokeStyle = `rgb(${layer.color})`;
        for (let from = 0; from < upto; from += RUN) {
          const to = Math.min(upto, from + RUN);
          const mid: BrushPoint = points[(from + to) >> 1];
          const fade = erase < 0 ? 1 : clamp((mid.s - erase) / DISSOLVE_SOFT, 0, 1);
          if (fade <= 0) continue;
          ctx.globalAlpha = layer.alpha * fade;
          ctx.lineWidth = Math.max(0.3, mid.w * layer.width * scale);
          ctx.beginPath();
          ctx.moveTo(X(points[from].x), Y(points[from].y));
          for (let i = from + 1; i <= to; i++) ctx.lineTo(X(points[i].x), Y(points[i].y));
          ctx.stroke();
        }
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    };

    const drawSparks = (now: number) => {
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgb(255, 214, 228)';
      ctx.lineWidth = 0.9;
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        const age = now - sp.born;
        if (age > sp.life) {
          sparks.splice(i, 1);
          continue;
        }
        const u = age / sp.life;
        const x = X(sp.x + sp.vx * age);
        const y = Y(sp.y + sp.vy * age + 0.000012 * age * age);
        const twinkle = 0.55 + 0.45 * Math.sin(age / 45 + sp.spin * 3);
        const r = sp.size * (1 - u * 0.6);
        ctx.globalAlpha = (1 - u) * twinkle;
        // A four-point twinkle: two thin crossing lines, slowly turning.
        const c = Math.cos(sp.spin + u);
        const s = Math.sin(sp.spin + u);
        ctx.beginPath();
        ctx.moveTo(x - c * r, y - s * r);
        ctx.lineTo(x + c * r, y + s * r);
        ctx.moveTo(x + s * r, y - c * r);
        ctx.lineTo(x - s * r, y + c * r);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    };

    const placeCursor = (x: number, y: number, rot: number, opacity: number, scaleBy = 1) => {
      cursor.style.opacity = String(opacity);
      cursor.style.transform = `translate(${X(x) - TIP.x}px, ${Y(y) - TIP.y}px) rotate(${rot}deg) scale(${scaleBy})`;
    };

    const frame = (now: number) => {
      const e = now - t0;
      ctx.clearRect(0, 0, rect.width, rect.height);

      if (e < drawFrom) {
        // Appear at the start, then a small pull back and in again: the wind-up.
        const appear = clamp(e / APPEAR_MS, 0, 1);
        const w = clamp((e - APPEAR_MS) / WINDUP_MS, 0, 1);
        const pull = Math.sin(w * Math.PI) * 0.9;
        placeCursor(first.x + (back.x - first.x) * pull, first.y + (back.y - first.y) * pull, -6 * pull, easeOut(appear), 0.7 + 0.3 * easeOut(appear));
      } else if (e < drawTo) {
        const t = (e - drawFrom) / drawMs;
        const i = reached(points, t);
        const a = points[i];
        const b = points[Math.min(points.length - 1, i + 1)];
        const f = b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 0;
        const tip = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
        strokeUpTo(i, -1);
        // The last bit up to the tip, so the line never lags the cursor.
        ctx.strokeStyle = 'rgb(255, 107, 147)';
        ctx.lineWidth = a.w * scale;
        ctx.beginPath();
        ctx.moveTo(X(a.x), Y(a.y));
        ctx.lineTo(X(tip.x), Y(tip.y));
        ctx.stroke();
        // Sparks off sharp turns (once per turn), and the odd one along the way.
        if (a.turn > 0.45 && i - lastTurnSpark > 12) {
          lastTurnSpark = i;
          emit(a, 3 + Math.round(a.turn * 3), now);
        } else if (Math.random() < 0.05) emit(a, 1, now, 0.6);
        // Lean the way it moves, smoothed, like a hand dragging a pen.
        lean += (clamp((tip.x - prevTip.x) * 5, -16, 16) - lean) * 0.18;
        prevTip = tip;
        placeCursor(tip.x, tip.y, lean, 1);
      } else {
        // Done: a little burst off the flick, a settling wobble and a tap, a hold, then the ink
        // goes from the tail first while the cursor drifts off.
        const endPt = points[points.length - 1];
        if (!burst) {
          burst = true;
          emit(endPt, 6, now, 1.4);
        }
        const since = e - drawTo;
        const wobble = 12 * Math.exp(-since / 170) * Math.sin(since / 38);
        const tap = since < 260 ? 1 - 0.18 * Math.sin((since / 260) * Math.PI) : 1;
        const erase = e > dissolveFrom ? easeInOut(clamp((e - dissolveFrom) / DISSOLVE_MS, 0, 1)) * (length + DISSOLVE_SOFT) : -1;
        strokeUpTo(points.length - 1, erase);
        const leaving = easeOut(clamp((e - dissolveFrom - 150) / 450, 0, 1));
        placeCursor(endPt.x + 16 * leaving, endPt.y - 12 * leaving, lean * Math.max(0, 1 - since / 400) + wobble, 1 - leaving, tap);
      }
      drawSparks(now);

      if (e < end || sparks.length) raf = requestAnimationFrame(frame);
      else {
        playing.current = false;
        setDoodle(null);
      }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ctx.clearRect(0, 0, rect.width, rect.height);
      playing.current = false;
    };
  }, [doodle]);

  return (
    <div ref={stageRef} className="doodle" onDoubleClick={() => play(true)} aria-hidden="true">
      {doodle && (
        <div ref={boxRef} className="doodle__canvas">
          <canvas ref={canvasRef} className="doodle__ink" />
          {/* The clean shape the brush follows; never shown. */}
          <svg className="doodle__guide" viewBox={`0 0 ${DOODLE_BOX.width} ${DOODLE_BOX.height}`}>
            <path ref={pathRef} d={doodle.d} />
          </svg>
          <div ref={cursorRef} className="doodle__cursor">
            <CueTriangle size={CURSOR} />
          </div>
        </div>
      )}
    </div>
  );
}
