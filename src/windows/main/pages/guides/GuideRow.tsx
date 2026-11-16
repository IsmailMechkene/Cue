import type { SavedGuide } from '../../../../types';
import { ICON_PATHS } from '../../../../constants/brand';
import { Icon } from '../../../../components/icons';

interface Props {
  guide: SavedGuide;
  open: boolean;
  onToggle: () => void;
  onRun?: () => void;
}

/** One saved guide: summary line, expanding to its numbered steps and a Run button. */
export function GuideRow({ guide, open, onToggle, onRun }: Props) {
  return (
    <section className={`guide ${open ? 'guide--open' : ''}`}>
      <button type="button" className="guide__head" aria-expanded={open} onClick={onToggle}>
        <span className="guide__text">
          <span className="guide__title">{guide.title}</span>
          <span className="guide__meta">
            {guide.app} · {guide.steps.length} steps
          </span>
        </span>
        <span className="guide__meta">{guide.lastRun}</span>
        <span className="guide__chevron">
          <Icon d={ICON_PATHS.chevronDown} size={14} />
        </span>
      </button>

      {open && (
        <div className="guide__body">
          <ol className="guide__steps">
            {guide.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
          <button type="button" className="guide__run" onClick={onRun}>
            <Icon d={ICON_PATHS.play} size={12} />
            Run guide
          </button>
        </div>
      )}
    </section>
  );
}
