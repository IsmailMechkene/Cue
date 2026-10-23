import './guide.css';

interface Props {
  step: number;
  total: number;
  text: string;
  onNext?: () => void;
  onStop?: () => void;
}

/** Accent bubble shown under the highlighted control during a multi-step guide. */
export function GuideStepBubble({ step, total, text, onNext, onStop }: Props) {
  const isLast = step === total;

  return (
    <div role="status" className="guide-bubble">
      <span className="guide-bubble__step">
        Step {step} of {total}
      </span>
      <span className="guide-bubble__text">{text}</span>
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
