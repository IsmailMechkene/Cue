import './guide.css';

interface Props {
  step: number;
  total: number;
  text: string;
  /** A second, quieter line: what to do when the control isn't visible, re-planning, … */
  hint?: string;
  /** Cue is looking at the screen for this step. */
  checking?: boolean;
  onNext?: () => void;
  onStop?: () => void;
}

/** Accent bubble shown beside the highlighted control during a multi-step guide. */
export function GuideStepBubble({ step, total, text, hint, checking, onNext, onStop }: Props) {
  const isLast = step === total;

  return (
    <div role="status" className="guide-bubble">
      <span className="guide-bubble__step">
        Step {step} of {total}
        {checking && <span className="guide-bubble__checking"> · looking…</span>}
      </span>
      <span className="guide-bubble__text">{text}</span>
      {hint && <span className="guide-bubble__hint">{hint}</span>}
      <div className="guide-bubble__actions">
        <button type="button" className="guide-bubble__stop" onClick={onStop}>
          Stop
        </button>
        <button type="button" className="guide-bubble__next" onClick={onNext}>
          {isLast ? 'Done' : 'Next'}
        </button>
      </div>
    </div>
  );
}
