import { forwardRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export interface IslandChip { id: string; label: string; icon?: ReactNode; onSelect: () => void; }

interface Props {
  /** Follow-up suggestions. The server sends none yet (docs/protocol.md), so this is empty today. */
  chips: IslandChip[];
  onClear: () => void;
  leaving: boolean;
  onHold: (held: boolean) => void;
}

/**
 * Under the island after an answer: a small "× Clear" pill, then the suggestion chips.
 * Hovering or focusing it holds the auto-clear timer (onHold).
 */
export const ChipRow = forwardRef<HTMLDivElement, Props>(function ChipRow({ chips, onClear, leaving, onHold }, ref) {
  return (
    <div
      ref={ref}
      className={`island-chips ${leaving ? 'island-chips--leaving' : ''}`}
      onPointerEnter={() => onHold(true)}
      onPointerLeave={() => onHold(false)}
      onFocus={() => onHold(true)}
      onBlur={() => onHold(false)}
    >
      <button type="button" className="island-chips__clear" onClick={onClear}>
        <X size={11} strokeWidth={2.2} />
        Clear
      </button>
      {chips.length > 0 && (
        <div className="island-chips__row">
          {chips.map((chip) => (
            <button key={chip.id} type="button" className="island-chip" onClick={chip.onSelect}>
              {chip.icon}
              {chip.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
});
