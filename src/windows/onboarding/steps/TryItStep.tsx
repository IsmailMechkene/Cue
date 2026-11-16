import { useEffect, useState } from 'react';
import { Kbd, Waveform } from '../../../components/ui';
import { useSettings } from '../../../hooks/useSettings';
import { TALK_KEY_LABELS } from '../../../constants/settings';
import '../onboarding.css';

/** Last step: shows the real talk key, and the waveform comes alive while you hold it. */
export function TryItStep({ onDone }: { onDone?: () => void }) {
  const [settings] = useSettings();
  const [listening, setListening] = useState(false);
  const key = TALK_KEY_LABELS[settings.talkKey];

  useEffect(() => window.cue?.cursor.onState((s) => setListening(s.state === 'listening')), []);

  return (
    <div className="onboard-card onboard-card--center drag">
      <div className="try-it__keys">
        <Kbd variant="large">{key}</Kbd>
        <Waveform level={window.cue ? (listening ? 0.8 : 0.1) : undefined} />
      </div>
      <h3 className="onboard-card__title">Try it</h3>
      <p className="onboard-card__text">
        {settings.talkMode === 'tap' ? `Tap ${key}` : `Hold ${key}`} and say “Turn on Night light”. Cue will point to the switch.
      </p>
      <div className="onboard-card__spacer" />
      <button type="button" className="btn-primary" onClick={onDone}>
        Done
      </button>
    </div>
  );
}
