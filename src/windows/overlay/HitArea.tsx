import { useEffect, useRef, type ReactNode } from 'react';

/**
 * The part of the overlay that takes clicks (guide bubble, confirm banner). The overlay window
 * ignores the mouse, so the page can't see the pointer arrive: instead it reports where this
 * box is, every frame it moves, and the main process makes the window clickable while the
 * pointer is inside it (electron/overlay.cjs, setHitRect).
 */
export function HitArea({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const api = window.cue;
    if (!api) return;
    let last = '';
    let frame = 0;
    const report = () => {
      const el = ref.current;
      const r = el?.getBoundingClientRect();
      // Hidden while Placed is still measuring, or for a screenshot: nothing to click.
      const shown = el && r && r.width > 0 && el.checkVisibility({ visibilityProperty: true });
      const rect = shown ? { x: Math.floor(r.x), y: Math.floor(r.y), width: Math.ceil(r.width), height: Math.ceil(r.height) } : null;
      const key = JSON.stringify(rect);
      if (key !== last) {
        last = key;
        api.overlay.setHitRect(rect);
      }
      frame = requestAnimationFrame(report);
    };
    report();
    return () => {
      cancelAnimationFrame(frame);
      api.overlay.setHitRect(null);
    };
  }, []);

  return (
    <div ref={ref} className="cursor-overlay__interactive">
      {children}
    </div>
  );
}
