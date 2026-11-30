import type { CSSProperties } from 'react';
import { CueTriangle } from '../../components/icons';

const PIECES = 16;

/** Cue triangles bursting out from the centre once, then fading: the first real answer landed. */
export function Celebration() {
  return (
    <div className="celebration" aria-hidden="true">
      {Array.from({ length: PIECES }, (_, i) => {
        // Even spread round the circle with a little jitter, alternating near and far.
        const angle = (i / PIECES) * Math.PI * 2 + (i % 3) * 0.17;
        const reach = i % 2 ? 120 : 82;
        const style = {
          '--dx': `${Math.round(Math.cos(angle) * reach)}px`,
          '--dy': `${Math.round(Math.sin(angle) * reach)}px`,
          '--spin': `${(i % 2 ? 1 : -1) * (160 + i * 23)}deg`,
          '--delay': `${(i % 4) * 30}ms`,
        } as CSSProperties;
        return (
          <span key={i} className={`celebration__piece ${i % 3 === 0 ? 'celebration__piece--small' : ''}`} style={style}>
            <CueTriangle size={i % 3 === 0 ? 10 : 14} glow={false} />
          </span>
        );
      })}
    </div>
  );
}
