import { useEffect, useRef } from 'react';
import { Popover } from './Popover';
import './Popover.css';

const ENTER_MS = 140;

/**
 * The popover as its own tray-anchored Electron window.
 * Each time the tray opens it: replay a short enter animation, focus the ask box,
 * then tell the main process to make the (still transparent) window visible.
 * Escape hides it.
 */
export function PopoverWindow() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const api = window.cue?.popover;

    const onOpening = () => {
      const root = ref.current;
      if (!root) return;

      // Drop hover/focus left over from the last time it was open.
      (document.activeElement as HTMLElement | null)?.blur();

      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      root.getAnimations().forEach((a) => a.cancel());
      root.animate(
        reduceMotion
          ? [{ opacity: 0 }, { opacity: 1 }]
          : [
              { opacity: 0, transform: 'translateY(8px) scale(0.98)' },
              { opacity: 1, transform: 'none' },
            ],
        { duration: ENTER_MS, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'backwards' },
      );
      root.querySelector('input')?.focus();

      // Two frames: the first runs styles, the second is after the new frame is painted.
      requestAnimationFrame(() => requestAnimationFrame(() => api?.ready()));
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') api?.hide();
    };

    const unsubscribe = api?.onOpening(onOpening);
    window.addEventListener('keydown', onKey);
    return () => {
      unsubscribe?.();
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <div ref={ref} className="popover-window app-window">
      <Popover />
    </div>
  );
}
