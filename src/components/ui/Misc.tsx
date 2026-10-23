import type { ReactNode } from 'react';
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

/** Live voice level, shown while the talk key is held. */
export function Waveform() {
  return (
    <div className="waveform" aria-hidden="true">
      <span />
      <span />
      <span />
      <span />
      <span />
    </div>
  );
}
