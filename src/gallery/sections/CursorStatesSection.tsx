import { CURSOR_STATES } from '../../components/cursor/cursorStates';
import { SectionHeading } from './SectionHeading';

export function CursorStatesSection() {
  return (
    <>
      <SectionHeading
        id="states"
        num="01"
        title="Cursor states"
        description="Cue is one accent triangle beside your pointer. The colour stays the same; shape and motion tell you what it is doing."
      />
      <div className="state-grid">
        {CURSOR_STATES.map(({ id, name, description, Demo }, i) => (
          <div key={id} className="state-card">
            <div className="state-card__stage stage-bg">
              <Demo />
            </div>
            <div className="state-card__info">
              <div className="state-card__head">
                <span className="state-card__num">{String(i + 1).padStart(2, '0')}</span>
                <span className="state-card__name">{name}</span>
              </div>
              <span className="state-card__desc">{description}</span>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
