import { useEffect, useMemo, useState } from 'react';
import { WelcomeStep } from './steps/WelcomeStep';
import { PermissionsStep } from './steps/PermissionsStep';
import { TryItStep } from './steps/TryItStep';
import { SoundToggle } from './SoundToggle';
import { OnboardingContext } from './onboardingContext';
import { play } from './sounds';
import { useSettings } from '../../hooks/useSettings';
import './onboarding.css';

function useOsReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

/**
 * First-run flow as its own window: one step at a time, each sliding in. Every step has an
 * animation, its own sounds and Cue reading it aloud (speaker button to turn sound off).
 * Done (or ✕) opens the main window.
 */
export function Onboarding() {
  const [step, setStep] = useState(0);
  const [sound, setSound] = useState(true);
  const [settings] = useSettings();
  const osReduced = useOsReducedMotion();
  const reduced = settings.reduceMotion || osReduced;
  const context = useMemo(() => ({ sound, reduced }), [sound, reduced]);

  const next = () => {
    if (sound) play('step');
    setStep((s) => Math.min(s + 1, 2));
  };

  return (
    <OnboardingContext.Provider value={context}>
      <div className={`onboarding-window app-window ${reduced ? 'onboarding-window--still' : ''}`}>
        <div className="onboarding-window__steps" aria-label={`Step ${step + 1} of 3`}>
          {[0, 1, 2].map((i) => (
            <span key={i} className={`onboarding-window__dot ${i === step ? 'onboarding-window__dot--current' : ''}`} />
          ))}
        </div>
        <SoundToggle on={sound} onChange={setSound} />
        {/* Keyed so each step mounts fresh and plays its entrance. */}
        <div key={step} className="onboarding-window__page">
          {step === 0 && <WelcomeStep onContinue={next} />}
          {step === 1 && <PermissionsStep onContinue={next} />}
          {step === 2 && <TryItStep onDone={() => window.cue?.onboarding.done()} />}
        </div>
      </div>
    </OnboardingContext.Provider>
  );
}
