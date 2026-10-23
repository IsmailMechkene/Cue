import type { CSSProperties } from 'react';
import { ACCENT, TRIANGLE_PATH } from '../../constants/brand';
import './icons.css';

interface Props {
  size?: number;
  /** Outline with a tracing stroke: the "thinking" look. */
  outline?: boolean;
  glow?: boolean;
  className?: string;
  style?: CSSProperties;
}

/** The Cue cursor: a single accent triangle. */
export function CueTriangle({ size = 20, outline = false, glow = true, className = '', style }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`cue-tri ${glow ? 'cue-tri--glow' : ''} ${className}`}
      style={style}
    >
      {outline ? (
        <>
          <path d={TRIANGLE_PATH} fill="none" stroke="rgba(214,36,90,0.25)" strokeWidth={2.2} strokeLinejoin="round" />
          <path
            d={TRIANGLE_PATH}
            className="cue-tri__trace"
            fill="none"
            stroke={ACCENT}
            strokeWidth={2.2}
            strokeLinejoin="round"
            strokeLinecap="round"
            strokeDasharray="18 46"
          />
        </>
      ) : (
        <path d={TRIANGLE_PATH} fill={ACCENT} stroke={ACCENT} strokeWidth={2.4} strokeLinejoin="round" />
      )}
    </svg>
  );
}
