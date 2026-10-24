import { SAVED_GUIDES } from '../../../data/guides';
import './pages.css';

export function GuidesPage() {
  return (
    <div className="page-body guides">
      {SAVED_GUIDES.map((guide) => (
        <button key={guide.title} type="button" className="guide-card">
          <span className="guide-card__title">{guide.title}</span>
          <span className="guide-card__meta">{guide.meta}</span>
          <span className="guide-card__run">Run guide</span>
        </button>
      ))}
    </div>
  );
}
