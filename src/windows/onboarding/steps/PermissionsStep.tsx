import { useState } from 'react';
import { Icon } from '../../../components/icons';
import { ICON_PATHS } from '../../../constants/brand';
import '../onboarding.css';

type MicState = 'idle' | 'checking' | 'ok' | 'denied' | 'no-device' | 'failed' | 'timeout';

const MIC_PROBLEMS: Partial<Record<MicState, string>> = {
  denied: 'Windows is blocking the mic for desktop apps.',
  'no-device': 'No microphone found.',
  failed: 'The mic didn’t start.',
  timeout: 'No sound came through.',
};

/**
 * Microphone: opens it for a moment through the audio window and reports what happened,
 * with a link to Windows' mic privacy page when it's blocked.
 * Screen: Windows has no screen permission for desktop apps, so Allow records consent.
 * Outside Electron (gallery) both buttons just flip to Allowed.
 */
export function PermissionsStep({ onContinue }: { onContinue?: () => void }) {
  const [mic, setMic] = useState<MicState>('idle');
  const [screen, setScreen] = useState(false);
  const ready = mic === 'ok' && screen;
  const problem = MIC_PROBLEMS[mic];

  const checkMic = async () => {
    const api = window.cue?.onboarding;
    if (!api) return setMic('ok');
    setMic('checking');
    const result = await api.testMic();
    setMic(result.ok ? 'ok' : result.code);
  };

  return (
    <div className="onboard-card drag">
      <h3 className="onboard-card__title onboard-card__title--center">Allow two things</h3>
      <p className="onboard-card__text onboard-card__text--center">Cue only listens and looks while you hold your talk keys (Ctrl + Alt).</p>

      <div className="permission-list">
        <div className="permission-row">
          <span className="permission-row__label">Microphone</span>
          {mic === 'ok' ? (
            <Allowed />
          ) : (
            <button type="button" className="permission-row__allow" disabled={mic === 'checking'} onClick={checkMic}>
              {mic === 'checking' ? 'Checking…' : problem ? 'Try again' : 'Allow'}
            </button>
          )}
        </div>
        {problem && (
          <p className="permission-problem">
            {problem}{' '}
            {mic === 'denied' && (
              <button type="button" className="permission-problem__link" onClick={() => window.cue?.onboarding.openMicSettings()}>
                Open mic settings
              </button>
            )}
          </p>
        )}
        <div className="permission-row">
          <span className="permission-row__label">Screen</span>
          {screen ? (
            <Allowed />
          ) : (
            <button type="button" className="permission-row__allow" onClick={() => setScreen(true)}>
              Allow
            </button>
          )}
        </div>
      </div>

      <div className="onboard-card__spacer" />
      <button type="button" className="btn-primary" disabled={!ready} onClick={onContinue}>
        Continue
      </button>
    </div>
  );
}

function Allowed() {
  return (
    <span className="permission-row__allowed">
      <Icon d={ICON_PATHS.check} size={14} />
      Allowed
    </span>
  );
}
