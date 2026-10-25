import { useState } from 'react';
import { Icon } from '../../../components/icons';
import { ICON_PATHS } from '../../../constants/brand';
import '../onboarding.css';

const PERMISSIONS = [
  { id: 'mic', label: 'Microphone' },
  { id: 'screen', label: 'Screen' },
] as const;

type PermissionId = (typeof PERMISSIONS)[number]['id'];

/** Asks for microphone and screen access. "Allow" only flips the visual state. */
export function PermissionsStep({ onContinue }: { onContinue?: () => void }) {
  const [allowed, setAllowed] = useState<Record<PermissionId, boolean>>({ mic: true, screen: false });
  const ready = allowed.mic && allowed.screen;

  return (
    <div className="onboard-card drag">
      <h3 className="onboard-card__title onboard-card__title--center">Allow two things</h3>
      <p className="onboard-card__text onboard-card__text--center">Cue only listens and looks while you hold Right Ctrl.</p>

      <div className="permission-list">
        {PERMISSIONS.map((p) => (
          <div key={p.id} className="permission-row">
            <span className="permission-row__label">{p.label}</span>
            {allowed[p.id] ? (
              <span className="permission-row__allowed">
                <Icon d={ICON_PATHS.check} size={14} />
                Allowed
              </span>
            ) : (
              <button
                type="button"
                className="permission-row__allow"
                onClick={() => setAllowed((a) => ({ ...a, [p.id]: true }))}
              >
                Allow
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="onboard-card__spacer" />
      <button type="button" className="btn-primary" disabled={!ready} onClick={onContinue}>
        Continue
      </button>
    </div>
  );
}
