import { forwardRef } from 'react';
import { CornerDownRight, RotateCcw, X } from 'lucide-react';

interface Props {
  /** Points at the last answer's control again; absent when the answer didn't point. */
  onReplay?: () => void;
  /** Questions the answer suggests asking next; clicking one asks it. */
  suggestions: string[];
  onAsk: (question: string) => void;
  onClear: () => void;
  leaving: boolean;
  onHold: (held: boolean) => void;
}

/**
 * Under the island after an answer: "Show me again" (when Cue pointed at something), up to three
 * follow-up questions, and Clear, which starts a new chat. Hovering or focusing it holds the
 * auto-hide timer (onHold).
 */
export const ChipRow = forwardRef<HTMLDivElement, Props>(function ChipRow(
  { onReplay, suggestions, onAsk, onClear, leaving, onHold },
  ref,
) {
  return (
    <div
      ref={ref}
      className={`island-chips ${leaving ? 'island-chips--leaving' : ''}`}
      onPointerEnter={() => onHold(true)}
      onPointerLeave={() => onHold(false)}
      onFocus={() => onHold(true)}
      onBlur={() => onHold(false)}
    >
      {onReplay && (
        <button type="button" className="island-chip island-chip--primary" onClick={onReplay}>
          <RotateCcw size={12} strokeWidth={2.2} />
          Show me again
        </button>
      )}
      {suggestions.map((q) => (
        <button key={q} type="button" className="island-chip island-chip--suggestion" title={q} onClick={() => onAsk(q)}>
          <CornerDownRight size={12} strokeWidth={2.2} />
          <span className="island-chip__text">{q}</span>
        </button>
      ))}
      <button type="button" className="island-chip" onClick={onClear}>
        <X size={12} strokeWidth={2.2} />
        Clear
      </button>
    </div>
  );
});
