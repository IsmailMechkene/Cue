import { useState } from 'react';
import { Icon } from '../../../components/icons';
import { ICON_PATHS } from '../../../constants/brand';
import { TALK_KEY_LABELS } from '../../../constants/settings';
import { useSettings } from '../../../hooks/useSettings';
import { useNarration, useSfx } from '../onboardingContext';
import '../onboarding.css';

type MicState = 'idle' | 'checking' | 'ok' | 'denied' | 'no-device' | 'failed' | 'timeout';

const MIC_PROBLEMS: Partial<Record<MicState, string>> = {
  denied: 'Windows is blocking the mic for desktop apps.',
  'no-device': 'No microphone found.',
  failed: 'The mic didn’t start.',
  timeout: 'No sound came through.',
};

const SCREEN_PATH = 'M3 5h18v11H3zM8 20h8M12 16v4';

/**
 * Microphone: opens it for a moment through the audio window and reports what happened,
 * with a link to Windows' mic privacy page when it's blocked.
 * Screen: Windows has no screen permission for desktop apps, so Allow records consent.
 * Each row's icon tile pulses while it's being checked and pops green when allowed.
 * Outside Electron (gallery) both buttons just flip to Allowed.
 */
export function PermissionsStep({ onContinue }: { onContinue?: () => void }) {
  const [settings] = useSettings();
  const sfx = useSfx();
  const [mic, setMic] = useState<MicState>('idle');
  const [screen, setScreen] = useState(false);
  const ready = mic === 'ok' && screen;
  const problem = MIC_PROBLEMS[mic];
  const key = TALK_KEY_LABELS[settings.talkKey];

  useNarration(`To help, I need to hear you and see your screen. But only while you hold ${key}.`);

  const checkMic = async () => {
    const api = window.cue?.onboarding;
    if (!api) return setMic('ok');
    setMic('checking');
    const result = await api.testMic();
    sfx(result.ok ? 'allowed' : 'problem');
    setMic(result.ok ? 'ok' : result.code);
  };

  const allowScreen = () => {
    sfx('allowed');
    setScreen(true);
  };

  return (
    <div className="onboard-card drag">
      <h3 className="onboard-card__title onboard-card__title--center">Allow two things</h3>
      <p className="onboard-card__text onboard-card__text--center">Cue only listens and looks while you hold your talk keys ({key}).</p>

      <div className="permission-list">
        <div className="permission-row">
          <PermissionTile icon={ICON_PATHS.mic} state={mic === 'ok' ? 'ok' : mic === 'checking' ? 'busy' : problem ? 'problem' : 'idle'} />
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
          <PermissionTile icon={SCREEN_PATH} state={screen ? 'ok' : 'idle'} />
          <span className="permission-row__label">Screen</span>
          {screen ? (
            <Allowed />
          ) : (
            <button type="button" className="permission-row__allow" onClick={allowScreen}>
              Allow
            </button>
          )}
        </div>
      </div>

      <div className="onboard-card__spacer" />
      <button type="button" className={`btn-primary ${ready ? 'btn-primary--ready' : ''}`} disabled={!ready} onClick={onContinue}>
        Continue
      </button>
    </div>
  );
}

/** Icon tile at the start of a row: rings ripple out while busy, it pops green once allowed. */
function PermissionTile({ icon, state }: { icon: string; state: 'idle' | 'busy' | 'ok' | 'problem' }) {
  return (
    <span className={`permission-tile permission-tile--${state}`} aria-hidden="true">
      <span className="permission-tile__ripple" />
      <span className="permission-tile__ripple permission-tile__ripple--late" />
      <Icon d={state === 'ok' ? ICON_PATHS.check : icon} size={15} />
    </span>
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
