import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { placeBubble, type Box, type Size } from './placement';

interface Props {
  anchor: Box;
  area: Size;
  /** Fade in after Cue's flight to a target instead of appearing at once. */
  late?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Measures its content and places it beside `anchor`, inside `area` (overlay coordinates).
 * Renders hidden for the first frame, while there's nothing measured yet.
 */
export function Placed({ anchor, area, late, className = '', children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setSize({ width: el.offsetWidth, height: el.offsetHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const place = size ? placeBubble(anchor, size, area) : null;
  return (
    <div
      ref={ref}
      className={`cursor-overlay__placed ${late ? 'cursor-overlay__placed--late' : ''} ${className}`}
      data-side={place?.side ?? 'below'}
      style={{
        transform: place ? `translate(${Math.round(place.x)}px, ${Math.round(place.y)}px)` : undefined,
        visibility: place ? 'visible' : 'hidden',
      }}
    >
      {children}
    </div>
  );
}
