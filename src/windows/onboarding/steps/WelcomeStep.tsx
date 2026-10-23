import { CueLogo } from '../../../components/icons';
import '../onboarding.css';

export function WelcomeStep({ onContinue }: { onContinue?: () => void }) {
  return (
    <div className="onboard-card onboard-card--center drag">
      <CueLogo size={64} />
      <h3 className="onboard-card__title">Meet Cue</h3>
      <p className="onboard-card__text">
        A second cursor beside yours. Ask how to do something and Cue points to where you click.
      </p>
      <div className="onboard-card__spacer" />
      <button type="button" className="btn-primary" onClick={onContinue}>
        Continue
      </button>
    </div>
  );
}
