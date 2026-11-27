import { useState } from 'react';
import { Maximize2 } from 'lucide-react';
import { MicIcon } from '../../components/icons';
import { TALK_KEY_LABELS } from '../../constants/settings';
import type { ChatThread, Settings } from '../../types';

interface Props {
  chat: ChatThread;
  settings: Settings;
}

/**
 * The quick ask surface: the last exchange, then the talk button, a text box and a button that
 * opens the full window (longer chats). Replaces the old tray popover's ask box.
 */
export function AskTab({ chat, settings }: Props) {
  const [draft, setDraft] = useState('');
  const last = chat.turns.at(-1);
  const key = TALK_KEY_LABELS[settings.talkKey];
  const talkLabel = settings.talkMode === 'tap' ? `Press ${key} to talk` : `Hold ${key} to talk`;

  return (
    <div className="island-ask">
      <div className="island-ask__body">
        {chat.pending ? (
          <Exchange question={chat.pending} answer="Thinking…" muted />
        ) : last ? (
          <Exchange question={last.question} answer={last.answer} />
        ) : (
          <div className="island-ask__empty">
            <span className="island-ask__empty-title">Ask how to do anything</span>
            <span className="island-ask__empty-sub">Cue looks at your screen and points at what to click.</span>
          </div>
        )}
      </div>

      <div className="island-ask__bar">
        {/* Same as the talk key: starts listening, or stops and sends if already listening. */}
        <button type="button" className="island-talk" onClick={() => window.cue?.chat.talk()}>
          <MicIcon size={14} />
          {talkLabel}
        </button>
        <form
          className="island-ask__form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!draft.trim()) return;
            window.cue?.chat.ask(draft.trim());
            setDraft('');
          }}
        >
          <input type="text" className="island-input" aria-label="Ask Cue" placeholder="Ask Cue…" value={draft} onChange={(e) => setDraft(e.target.value)} />
        </form>
        <button
          type="button"
          className="island-round island-tip"
          aria-label="Open in Cue"
          data-tip="Open in Cue"
          onClick={() => window.cue?.app.openMain()}
        >
          <Maximize2 size={14} strokeWidth={1.75} />
        </button>
      </div>
    </div>
  );
}

function Exchange({ question, answer, muted = false }: { question: string; answer: string; muted?: boolean }) {
  return (
    <div className="island-ask__exchange">
      <span className="island-ask__question">{question}</span>
      <p className={`island-ask__answer ${muted ? 'island-ask__answer--muted' : ''}`}>{answer}</p>
    </div>
  );
}
