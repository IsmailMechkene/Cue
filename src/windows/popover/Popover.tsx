import { useState } from 'react';
import { RECENT_QUESTIONS } from '../../data/history';
import { MicIcon } from '../../components/icons';
import { StatusDot } from '../../components/ui';
import { usePaused } from '../../hooks/usePaused';
import { useHistory } from '../../hooks/useHistory';
import { shortTime } from '../../lib/format';
import './Popover.css';

/** Small panel that opens from the Cue taskbar icon. Mock recents outside Electron (gallery). */
export function Popover() {
  const [paused, setPaused] = usePaused();
  const history = useHistory();
  const [draft, setDraft] = useState('');
  const live = Boolean(window.cue);

  const recents = live
    ? history.slice(0, 4).map((h) => ({ key: h.id, chatId: h.chatId, question: h.question, time: shortTime(h.at) }))
    : RECENT_QUESTIONS.map((q) => ({ key: q.question, chatId: '', question: q.question, time: q.time }));

  const openChat = (chatId: string) => {
    if (chatId) window.cue?.chat.open(chatId);
    window.cue?.app.openMain();
  };

  return (
    <div role="dialog" aria-label="Cue" className="popover">
      <form
        className="popover__ask"
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.trim()) return;
          window.cue?.chat.ask(draft.trim());
          setDraft('');
        }}
      >
        <input type="text" aria-label="Ask Cue" placeholder="Ask Cue" value={draft} onChange={(e) => setDraft(e.target.value)} />
        <button
          type="button"
          className="btn-round btn-round--sm"
          aria-label="Talk"
          onClick={() => {
            window.cue?.popover.hide();
            window.cue?.chat.talk();
          }}
        >
          <MicIcon size={14} />
        </button>
      </form>

      {recents.length > 0 && <span className="section-label popover__label">Recent</span>}
      {recents.map((item) => (
        <button key={item.key} type="button" className="popover__recent" onClick={() => openChat(item.chatId)}>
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
