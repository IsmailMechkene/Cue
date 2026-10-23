import { HISTORY } from '../../../data/history';
import './pages.css';

export function HistoryPage({ onOpen }: { onOpen?: () => void }) {
  return (
    <div className="page-body history">
      {HISTORY.map((group) => (
        <section key={group.day}>
          <h3 className="section-label history__day">{group.day}</h3>
          {group.items.map((item) => (
            <button key={item.question} type="button" className="history__row" onClick={onOpen}>
              <span className="history__text">
                <span className="history__question">{item.question}</span>
                <span className="history__meta">{item.app}</span>
              </span>
              <span className="history__meta">{item.time}</span>
            </button>
          ))}
        </section>
      ))}
    </div>
  );
}
