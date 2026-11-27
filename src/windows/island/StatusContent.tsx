import { useEffect, useState, type CSSProperties } from 'react';
import { CueTriangle, WarningIcon } from '../../components/icons';
import type { IslandStatus } from './islandView';

// Listening meter: each tick follows the mic level with its own gain so they don't move as one.
const TICK_GAINS = [0.55, 1, 0.8, 0.45];

/**
 * The live card: an indicator, then what matters right now. Listening shows your words as you
 * say them, thinking the app Cue is looking at (and your question under it), speaking the answer,
 * a guide its step, progress and instruction.
 */
export function StatusContent({ status }: { status: IslandStatus }) {
  const { kind, label, text, step, busy } = status;
  const guide = kind === 'guide';
  const thinking = kind === 'thinking';
  // Thinking leads with "Looking at …"; everything else leads with the words, the label only
  // while there are none yet.
  const primary = thinking ? label : guide ? (text ?? 'Looking…') : (text ?? label);
  const secondary = thinking ? text : undefined;

  return (
    <div className={`island-live island-live--${kind}`} role="status" aria-live="polite">
      <span className="island-live__mark" aria-hidden="true">
        <Indicator status={status} />
      </span>
      <span className="island-live__body">
        {guide && (
          <span className="island-live__meta">
            {label}
            {step && <Progress index={step.index} total={step.total} />}
          </span>
        )}
        <span className={`island-live__primary ${thinking || (guide && busy && !text) ? 'island-live__primary--busy' : ''} ${text && !thinking ? 'island-live__primary--said' : ''}`}>
          {primary}
        </span>
        {secondary && <span className="island-live__secondary">{secondary}</span>}
      </span>
    </div>
  );
}

function Indicator({ status }: { status: IslandStatus }) {
  switch (status.kind) {
    case 'listening':
    case 'dictating':
      return <Meter />;
    case 'thinking':
      return <CueTriangle size={14} outline glow={false} />;
    case 'speaking':
    case 'pointing':
      return (
        <span className="island-bars">
          <span />
          <span />
          <span />
          <span />
        </span>
      );
    case 'notFound':
      return <WarningIcon size={14} />;
    case 'guide':
      return <CueTriangle size={14} outline={status.busy} glow={false} />;
  }
}

/** Guide progress: one segment per step, done ones filled, the current one in the accent. */
function Progress({ index, total }: { index: number; total: number }) {
  return (
    <span className="island-progress" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={i < index ? 'island-progress__done' : i === index ? 'island-progress__now' : undefined} />
      ))}
    </span>
  );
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
