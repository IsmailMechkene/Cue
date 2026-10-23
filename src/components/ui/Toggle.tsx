import './ui.css';

interface Props {
  checked: boolean;
  label: string;
  onChange?: (next: boolean) => void;
}

export function Toggle({ checked, label, onChange }: Props) {
  return (
    <button
      type="button"
      role="switch"
      className="toggle"
      aria-label={label}
      aria-checked={checked}
      onClick={() => onChange?.(!checked)}
    >
      <span className="toggle__knob" />
    </button>
  );
}
