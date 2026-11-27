import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { HISTORY } from '../../../data/history';
import { filterHistory, groupHistory, historyApps } from '../../../lib/format';
import type { HistoryEntry } from '../../../types';
import { AppChip } from '../AppChip';
import './pages.css';

interface Props {
  /** Real history from the store; otherwise the mock groups (gallery). */
  live?: boolean;
  entries?: HistoryEntry[];
  /** Opens the chat a question belongs to. */
  onOpen?: (chatId: string) => void;
}

/** Every question asked, by day, with Cue's answer under it. Search and filter by app. */
export function HistoryPage({ live = false, entries = [], onOpen }: Props) {
  const [query, setQuery] = useState('');
  const [app, setApp] = useState('');
  const apps = useMemo(() => (live ? historyApps(entries) : []), [live, entries]);
  const groups = useMemo(
    () =>
      live
        ? groupHistory(filterHistory(entries, query, app))
        : HISTORY.map((g) => ({ ...g, items: g.items.map((i) => ({ ...i, id: i.question, chatId: '' })) })),
    [live, entries, query, app],
  );

  if (live && entries.length === 0) {
    return (
      <div className="page-body history history--empty">
        <span className="history__empty-title">No questions yet</span>
        <span className="history__meta">What you ask Cue shows up here, if Keep history is on in Settings.</span>
      </div>
    );
  }

  return (
    <div className="page-body history">
      <div className="history__tools">
        <label className="history__search">
          <Search size={14} strokeWidth={2} />
          <input
            type="text"
            placeholder="Search questions and answers"
            aria-label="Search history"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button type="button" className="history__clear" aria-label="Clear search" onClick={() => setQuery('')}>
              <X size={13} strokeWidth={2} />
            </button>
          )}
        </label>
        {apps.length > 1 && (
          <div className="history__apps" role="group" aria-label="Filter by app">
            {['', ...apps].map((a) => (
              <button key={a || 'all'} type="button" className="history__app" aria-pressed={app === a} onClick={() => setApp(a)}>
                {a || 'All apps'}
              </button>
            ))}
          </div>
        )}
      </div>

      {groups.length === 0 && (
        <div className="history__none">
          <span className="history__empty-title">Nothing matches</span>
          <span className="history__meta">Try other words{app ? ` or All apps` : ''}.</span>
        </div>
      )}

      {groups.map((group) => (
        <section key={group.day}>
          <h3 className="section-label history__day">{group.day}</h3>
          <div className="history__rows">
            {group.items.map((item) => (
              <button key={item.id} type="button" className="history__row" onClick={() => onOpen?.(item.chatId)}>
                <span className="history__text">
                  <span className="history__question">{item.question}</span>
                  {item.answer && <span className="history__answer">{item.answer}</span>}
                </span>
                <span className="history__side">
                  {item.app && <AppChip app={item.app} small />}
                  <span className="history__meta">{item.time}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
