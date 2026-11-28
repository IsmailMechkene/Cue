import type { CSSProperties } from 'react';

/**
 * Cue's cursor while the pointer rests on the island: a ring that fills over `ms`, then the
 * panel opens. Drawn where the triangle would be, at about the same size.
 */
export function DwellRing({ ms, size }: { ms: number; size: number }) {
  const box = size + 4;
  const r = box / 2 - 2;
  const length = 2 * Math.PI * r;
  return (
    <svg
      className="dwell-ring"
      width={box}
      height={box}
      viewBox={`0 0 ${box} ${box}`}
      style={{ '--dwell-ms': `${ms}ms`, '--dwell-length': length } as CSSProperties}
      aria-hidden
    >
      <circle className="dwell-ring__track" cx={box / 2} cy={box / 2} r={r} />
      <circle className="dwell-ring__fill" cx={box / 2} cy={box / 2} r={r} strokeDasharray={length} />
    </svg>
  );
}
