import { Icon } from '../../components/icons';

const SPEAKER = 'M11 5 6 9H2v6h4l5 4z';
const WAVES = 'M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14';
const MUTED = 'M22 9l-6 6M16 9l6 6';

/** Top-right speaker button: turns the first-run sounds and Cue's narration on or off. */
export function SoundToggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      className={`sound-toggle ${on ? '' : 'sound-toggle--off'}`}
      aria-pressed={on}
      aria-label={on ? 'Turn sound off' : 'Turn sound on'}
      title={on ? 'Sound on' : 'Sound off'}
      onClick={() => onChange(!on)}
    >
      <Icon d={`${SPEAKER}${on ? WAVES : MUTED}`} size={15} />
    </button>
  );
}
