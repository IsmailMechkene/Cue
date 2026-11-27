import { useEffect, useState, type CSSProperties } from 'react';
import { CueTriangle, WarningIcon } from '../../components/icons';
import type { IslandStatus } from './islandView';

// Listening meter: each tick follows the mic level with its own gain so they don't move as one.
const TICK_GAINS = [0.55, 1, 0.8, 0.45];

/**
 * The live card: an indicator, then your side of the conversation. Listening shows your words as
 * you say them, thinking the app Cue is looking at (your question under it), speaking your
 * question with a meter that moves with Cue's voice, a guide its goal and progress. What Cue says
 * is at the cursor (unless captions are off), so it is never shown twice.
 */
export function StatusContent({ status }: { status: IslandStatus }) {
  const { kind, label, text, step, busy } = status;
  const guide = kind === 'guide';
  const thinking = kind === 'thinking';
  // Thinking leads with "Looking at …"; everything else leads with the words, the label only
  // while there are none yet.
  const primary = thinking ? label : (text ?? label);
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
        <span className={`island-live__primary ${thinking || (guide && busy) ? 'island-live__primary--busy' : ''} ${text && !thinking ? 'island-live__primary--said' : ''}`}>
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
      return <Meter voice />;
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
 * Level meter: the mic while you talk, Cue's voice while it speaks. It subscribes to the level
 * (~30 Hz) itself, so only these four ticks re-render, not the whole island. A Windows voice
 * reports no level; then `voice` falls back to a gentle idle motion.
 */
function Meter({ voice = false }: { voice?: boolean }) {
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState(false);
  useEffect(
    () =>
      window.cue?.cursor.onLevel((l) => {
        setLevel(l);
        if (l > 0.02) setHeard(true);
      }),
    [],
  );
  return (
    <span className={`island-meter ${voice && !heard ? 'island-meter--idle' : ''}`}>
      {TICK_GAINS.map((gain, i) => (
        <span key={i} style={{ '--tick': Math.min(1, level * gain * 2.2) } as CSSProperties} />
      ))}
    </span>
  );
}
