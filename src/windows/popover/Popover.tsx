import { usePaused } from '../../hooks/usePaused';
import { RECENT_QUESTIONS } from '../../data/history';
import { MicIcon } from '../../components/icons';
import { StatusDot } from '../../components/ui';
import './Popover.css';

/** Small panel that opens from the Cue taskbar icon. */
export function Popover() {
  const [paused, setPaused] = usePaused();

  return (
    <div role="dialog" aria-label="Cue" className="popover">
      <div className="popover__ask">
        <input type="text" aria-label="Ask Cue" placeholder="Ask Cue" />
        <button type="button" className="btn-round btn-round--sm" aria-label="Talk">
          <MicIcon size={14} />
        </button>
      </div>

      <span className="section-label popover__label">Recent</span>
      {RECENT_QUESTIONS.map((item) => (
        <button key={item.question} type="button" className="popover__recent" onClick={() => window.cue?.app.openMain()}>
          <span>{item.question}</span>
          <span className="popover__time">{item.time}</span>
        </button>
      ))}

      <div className="popover__footer">
        <span className="popover__status">
          <StatusDot paused={paused} />
          {paused ? 'Paused' : 'Ready'}
        </span>
        <button type="button" className="popover__button" onClick={() => setPaused(!paused)}>
          {paused ? 'Resume' : 'Pause'}
        </button>
        <button type="button" className="popover__button popover__button--accent" onClick={() => window.cue?.app.openMain()}>
          Open Cue
        </button>
      </div>
    </div>
  );
}
