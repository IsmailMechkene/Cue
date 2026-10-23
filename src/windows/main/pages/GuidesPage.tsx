import { SAVED_GUIDES } from '../../../data/guides';
import './pages.css';

export function GuidesPage() {
  return (
    <div className="page-body guides">
      {SAVED_GUIDES.map((guide) => (
        <div key={guide.title} className="guide-card">
          <span className="guide-card__title">{guide.title}</span>
          <span className="guide-card__meta">{guide.meta}</span>
          <button type="button" className="guide-card__run">
            Run guide
          </button>
        </div>
      ))}
    </div>
  );
}
