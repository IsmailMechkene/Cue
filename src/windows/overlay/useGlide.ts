import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { at, dist, FLIGHT_MIN_PX, lean, settled, step, type Glide, type Vec } from './glide';

export type GlideMode = 'follow' | 'fly';

// Coming back to the pointer, the springs tighten over this long so the triangle catches a
// moving pointer instead of trailing it, then locks on.
const CATCH_UP_S = 0.15;
const LOCK_PX = 1.5;

/**
 * Moves `ref`'s element to `goal` by writing its transform directly (no React render per frame).
 * `follow`: sits on the goal (the real pointer); after a flight it glides back, then locks on.
 * `fly`: glides there. Returns true while a flight is under way, so bubbles can wait for it.
 */
export function useGlide(ref: RefObject<HTMLElement | null>, goal: Vec | null, mode: GlideMode, reduce: boolean): boolean {
  const [flying, setFlying] = useState(false);
  const g = useRef<Glide | null>(null);
  const goalRef = useRef<Vec | null>(goal);
  const modeRef = useRef(mode);
  const raf = useRef(0);
  const last = useRef(0);
  const returnedAt = useRef(0);

  const write = (moving: boolean) => {
    const el = ref.current;
    const s = g.current;
    if (!el || !s) return;
    const { x, y } = s.pos;
    el.style.transform = moving
      ? `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${lean(s).toFixed(2)}deg)`
      : `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  };

  const stop = () => {
    cancelAnimationFrame(raf.current);
    raf.current = 0;
  };

  const frame = (now: number) => {
    const s = g.current;
    const target = goalRef.current;
    if (!s || !target) return stop();
    const dt = (now - last.current) / 1000;
    last.current = now;
    const following = modeRef.current === 'follow';
    const boost = following ? 1 + (now - returnedAt.current) / 1000 / CATCH_UP_S : 1;
    step(s, target, dt, boost);
    if (following ? dist(s.pos, target) < LOCK_PX : settled(s, target)) {
      g.current = at(target);
      write(false);
      raf.current = 0;
      setFlying(false);
      return;
    }
    write(true);
    raf.current = requestAnimationFrame(frame);
  };

  const run = () => {
    if (raf.current) return;
    last.current = performance.now();
    raf.current = requestAnimationFrame(frame);
  };

  // Layout effect: a flight is flagged before the frame paints, so no bubble flashes first.
  useLayoutEffect(() => {
    const wasMode = modeRef.current;
    goalRef.current = goal;
    modeRef.current = mode;
    if (!goal) {
      stop();
      g.current = null;
      setFlying(false);
      return;
    }
    if (!g.current || reduce) {
      stop();
      g.current = at(goal);
      write(false);
      setFlying(false);
      return;
    }
    if (mode === 'follow') {
      if (wasMode === 'fly') returnedAt.current = performance.now();
      if (raf.current) return; // gliding back: the loop picks up the new goal
      if (wasMode === 'fly' && dist(g.current.pos, goal) >= LOCK_PX) return run();
      g.current = at(goal);
      write(false);
      return;
    }
    if (dist(g.current.pos, goal) > FLIGHT_MIN_PX) setFlying(true);
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goal?.x, goal?.y, mode, reduce]);

  useEffect(() => stop, []);

  return flying;
}
