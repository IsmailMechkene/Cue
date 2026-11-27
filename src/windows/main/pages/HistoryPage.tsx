import { HISTORY } from '../../../data/history';
import { groupHistory } from '../../../lib/format';
import type { HistoryEntry } from '../../../types';
import './pages.css';

interface Props {
  /** Real history from the store; otherwise the mock groups (gallery). */
  live?: boolean;
  entries?: HistoryEntry[];
  /** Opens the chat a question belongs to. */
  onOpen?: (chatId: string) => void;
}

export function HistoryPage({ live = false, entries = [], onOpen }: Props) {
  const groups = live ? groupHistory(entries) : HISTORY.map((g) => ({ ...g, items: g.items.map((i) => ({ ...i, id: i.question, chatId: '' })) }));

  if (live && groups.length === 0) {
    return (
      <div className="page-body history history--empty">
        <span className="history__empty-title">No questions yet</span>
        <span className="history__meta">What you ask Cue shows up here, if Keep history is on.</span>
      </div>
    );
  }

  return (
    <div className="page-body history">
      {groups.map((group) => (
        <section key={group.day}>
          <h3 className="section-label history__day">{group.day}</h3>
          <div className="history__rows">
            {group.items.map((item) => (
              <button key={item.id} type="button" className="history__row" onClick={() => onOpen?.(item.chatId)}>
                <span className="history__text">
                  <span className="history__question">{item.question}</span>
                  <span className="history__meta">{item.app}</span>
                </span>
                <span className="history__meta">{item.time}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
