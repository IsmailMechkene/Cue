import { useState } from 'react';
import { WelcomeStep } from './steps/WelcomeStep';
import { PermissionsStep } from './steps/PermissionsStep';
import { TryItStep } from './steps/TryItStep';
import './onboarding.css';

/** First-run flow as its own window: one step at a time. Done (or ✕) opens the main window. */
export function Onboarding() {
  const [step, setStep] = useState(0);
  const next = () => setStep((s) => Math.min(s + 1, 2));

  return (
    <div className="onboarding-window app-window">
      <div className="onboarding-window__steps" aria-label={`Step ${step + 1} of 3`}>
        {[0, 1, 2].map((i) => (
          <span key={i} className={`onboarding-window__dot ${i === step ? 'onboarding-window__dot--current' : ''}`} />
        ))}
      </div>
      {step === 0 && <WelcomeStep onContinue={next} />}
      {step === 1 && <PermissionsStep onContinue={next} />}
      {step === 2 && <TryItStep onDone={() => window.cue?.onboarding.done()} />}
    </div>
  );
}
