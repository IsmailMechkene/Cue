import type { CSSProperties, ReactNode } from 'react';
import './ui.css';

export function Kbd({ children, variant }: { children: ReactNode; variant?: 'plain' | 'large' }) {
  return <kbd className={`kbd ${variant ? `kbd--${variant}` : ''}`}>{children}</kbd>;
}

export function StatusDot({ paused = false }: { paused?: boolean }) {
  return <span className={`status-dot ${paused ? 'status-dot--paused' : ''}`} />;
}

export function Chip({ children }: { children: ReactNode }) {
  return <span className="chip">{children}</span>;
}

/** Accent outline drawn around the control Cue is pointing at. */
export function TargetRing() {
  return <div className="target-ring" aria-hidden="true" />;
}

/**
 * Voice level, shown while the talk key is held. Without `level` the bars loop (demos);
 * with a live 0..1 mic level they follow it.
 */
export function Waveform({ level }: { level?: number }) {
  const live = level !== undefined;
  return (
    <div
      className={`waveform ${live ? 'waveform--live' : ''}`}
      aria-hidden="true"
      style={live ? ({ '--level': Math.min(1, Math.max(0, level)) } as CSSProperties) : undefined}
    >
      <span />
      <span />
      <span />
      <span />
      <span />
    </div>
  );
}
