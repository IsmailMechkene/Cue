import { Kbd, Waveform } from '../../../components/ui';
import '../onboarding.css';

export function TryItStep({ onDone }: { onDone?: () => void }) {
  return (
    <div className="onboard-card onboard-card--center drag">
      <div className="try-it__keys">
        <Kbd variant="large">Right Ctrl</Kbd>
        <Waveform />
      </div>
      <h3 className="onboard-card__title">Try it</h3>
      <p className="onboard-card__text">
        Hold Right Ctrl and say “Turn on Night light”. Cue will point to the switch.
      </p>
      <div className="onboard-card__spacer" />
      <button type="button" className="btn-primary" onClick={onDone}>
        Done
      </button>
    </div>
  );
}
