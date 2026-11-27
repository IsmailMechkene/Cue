import { useEffect, useState, type CSSProperties } from 'react';
import { CueTriangle, WarningIcon } from '../../components/icons';
import type { IslandStatus } from './islandView';

// Listening meter: each tick follows the mic level with its own gain so they don't move as one.
const TICK_GAINS = [0.55, 1, 0.8, 0.45];

/** The status pill's content: a label on the left, an indicator over a colour glow on the right. */
export function StatusContent({ status }: { status: IslandStatus }) {
  return (
    <span className={`island-status island-status--${status.kind}`} role="status" aria-live="polite">
      <span className="island-status__label">{status.label}</span>
      <span className="island-status__glow" aria-hidden="true">
        <Indicator status={status} />
      </span>
    </span>
  );
}

function Indicator({ status }: { status: IslandStatus }) {
  switch (status.kind) {
    case 'listening':
    case 'dictating':
      return <Meter />;
    case 'thinking':
      return (
        <span className="island-dots">
          <span />
          <span />
          <span />
        </span>
      );
    case 'speaking':
    case 'pointing':
      return (
        <span className="island-bars">
          <span />
          <span />
          <span />
          <span />
          <span />
        </span>
      );
    case 'notFound':
      return <WarningIcon size={13} />;
    case 'guide':
      return <CueTriangle size={12} glow={false} />;
  }
}

/**
 * Listening meter. It subscribes to the mic level (~30 Hz) itself, so only these four ticks
 * re-render while you talk, not the whole island.
 */
function Meter() {
  const [level, setLevel] = useState(0);
  useEffect(() => window.cue?.cursor.onLevel(setLevel), []);
  return (
    <span className="island-meter">
      {TICK_GAINS.map((gain, i) => (
        <span key={i} style={{ '--tick': Math.min(1, level * gain * 2.2) } as CSSProperties} />
      ))}
    </span>
  );
}
