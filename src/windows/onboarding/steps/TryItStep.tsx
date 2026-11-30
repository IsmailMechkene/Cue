import { useEffect, useRef, useState } from 'react';
import { CueTriangle } from '../../../components/icons';
import { Waveform } from '../../../components/ui';
import { useSettings } from '../../../hooks/useSettings';
import { TALK_KEY_LABELS } from '../../../constants/settings';
import type { CursorState } from '../../../types';
import { TalkKeyCaps } from '../TalkKeyCaps';
import { Celebration } from '../Celebration';
import { useNarration, useSfx } from '../onboardingContext';
import '../onboarding.css';

/** How far the user's first real question has got. 'done' sticks once reached. */
type Stage = 'waiting' | 'listening' | 'thinking' | 'done' | 'missed';

function stageFor(state: CursorState, prev: Stage): Stage {
  if (prev === 'done') return 'done';
  if (state === 'listening') return 'listening';
  if (state === 'thinking') return 'thinking';
  if (state === 'speaking' || state === 'pointing' || state === 'guide') return 'done';
  if (state === 'notFound') return 'missed';
  // Back to idle without an answer (a press too short to send, or the server unreachable).
  if (state === 'idle' && (prev === 'listening' || prev === 'thinking')) return 'waiting';
  return prev;
}

/**
 * Last step, and the user's first real question. The keycaps sink while the talk key is really
 * held, the waveform follows the mic, Cue's triangle thinks, and when the first answer lands
 * triangles burst out with a fanfare.
 */
export function TryItStep({ onDone }: { onDone?: () => void }) {
  const [settings] = useSettings();
  const sfx = useSfx();
  const [stage, setStage] = useState<Stage>('waiting');
  const [level, setLevel] = useState(0);
  const stageRef = useRef(stage);
  stageRef.current = stage;
  const key = TALK_KEY_LABELS[settings.talkKey];
  const tap = settings.talkMode === 'tap';
  const live = Boolean(window.cue);

  useNarration(`Now you try. ${tap ? 'Tap' : 'Hold'} ${key} and ask me to turn on Night light.`, () => stageRef.current !== 'waiting');

  useEffect(() => {
    const cursor = window.cue?.cursor;
    if (!cursor) return;
    const offState = cursor.onState((s) => setStage((prev) => stageFor(s.state, prev)));
    const offLevel = cursor.onLevel(setLevel);
    return () => {
      offState();
      offLevel();
    };
  }, []);

  // A sound for each change: the key going down, and the fanfare (or a soft "not yet").
  const last = useRef(stage);
  useEffect(() => {
    if (last.current === stage) return;
    last.current = stage;
    if (stage === 'listening') sfx('key');
    if (stage === 'done') sfx('fanfare');
    if (stage === 'missed') sfx('problem');
  }, [stage, sfx]);

  const status = {
    waiting: (
      <>
        {tap ? 'Tap' : 'Hold'} <strong>{key}</strong> and say “Turn on Night light”. Cue will point to the switch.
      </>
    ),
    listening: tap ? 'Listening… tap again when you’re done.' : 'Listening… let go when you’re done.',
    thinking: 'Looking at your screen…',
    done: 'That’s it. You’re ready to go.',
    missed: 'Cue couldn’t find it that time. Give it another go.',
  }[stage];

  return (
    <div className={`onboard-card onboard-card--center try-it try-it--${stage} drag`}>
      <div className="try-it__stage">
        {stage === 'done' && <Celebration />}
        <div className="try-it__cue">
          <CueTriangle size={stage === 'done' ? 44 : 34} outline={stage === 'thinking'} />
        </div>
        <div className="try-it__wave">
          <Waveform level={live ? (stage === 'listening' ? Math.max(0.15, level) : 0.1) : undefined} />
        </div>
        <TalkKeyCaps pressed={stage === 'listening'} size="large" />
      </div>
      <h3 className="onboard-card__title">{stage === 'done' ? 'Nice one!' : 'Try it'}</h3>
      <p className="onboard-card__text try-it__status" aria-live="polite">
        {status}
      </p>
      <div className="onboard-card__spacer" />
      <button type="button" className={`btn-primary ${stage === 'done' ? 'btn-primary--ready' : ''}`} onClick={onDone}>
        {stage === 'done' ? 'Start using Cue' : 'Done'}
      </button>
    </div>
  );
}
