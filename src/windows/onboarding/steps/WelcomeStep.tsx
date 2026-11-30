import { CueLogo } from '../../../components/icons';
import { DemoScene } from '../DemoScene';
import { useNarration } from '../onboardingContext';
import '../onboarding.css';

const NARRATION = "Hi, I'm Cue. Ask me how to do something, and I'll point to where you click.";

export function WelcomeStep({ onContinue }: { onContinue?: () => void }) {
  useNarration(NARRATION);
  return (
    <div className="onboard-card onboard-card--center drag">
      <DemoScene />
      <div className="onboard-card__heading">
        <CueLogo size={28} />
        <h3 className="onboard-card__title">Meet Cue</h3>
      </div>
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
