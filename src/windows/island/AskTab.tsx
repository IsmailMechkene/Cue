import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Maximize2, RotateCcw } from 'lucide-react';
import { MicIcon } from '../../components/icons';
import { TALK_KEY_LABELS } from '../../constants/settings';
import { TRY_ASKING } from '../../data/chat';
import type { ChatThread, Settings } from '../../types';

interface Props {
  chat: ChatThread;
  settings: Settings;
}

/** How many of the chat's latest exchanges the island shows; the full chat is in the main window. */
const RECENT_TURNS = 4;

/**
 * The quick ask surface: the current chat's latest exchanges (with "Show me again" on the last
 * one when Cue pointed), suggestions when it's empty, then the talk button, a text box with send,
 * and a button that opens the chat in the main window.
 */
export function AskTab({ chat, settings }: Props) {
  const [draft, setDraft] = useState('');
  const bodyRef = useRef<HTMLDivElement>(null);
  const turns = chat.turns.slice(-RECENT_TURNS);
  const key = TALK_KEY_LABELS[settings.talkKey];
  const talkLabel = settings.talkMode === 'tap' ? `Press ${key} to talk` : `Hold ${key} to talk`;
  const empty = turns.length === 0 && !chat.pending;

  // The newest exchange is at the bottom: keep it in view as answers arrive.
  useEffect(() => {
    const el = bodyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.turns.length, chat.pending]);

  const send = () => {
    const q = draft.trim();
    if (!q) return;
    window.cue?.chat.ask(q);
    setDraft('');
  };

  return (
    <div className="island-ask">
      <div ref={bodyRef} className="island-ask__body">
        {empty ? (
          <div className="island-ask__empty">
            <span className="island-ask__empty-title">What are you trying to do?</span>
            <span className="island-ask__empty-sub">Cue looks at the app you're in and points at what to click.</span>
            <div className="island-ask__try">
              {TRY_ASKING.map((q) => (
                <button
                  key={q}
                  type="button"
                  className="island-ask__suggestion"
                  onClick={() => window.cue?.chat.ask(q)}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="island-ask__thread">
            {chat.app && <span className="island-ask__app">{chat.app}</span>}
            {turns.map((t, i) => (
              <div key={`${chat.turns.length - turns.length + i}`} className="island-ask__exchange">
                <span className="island-ask__question">{t.question}</span>
                <p className="island-ask__answer">{t.answer}</p>
                {i === turns.length - 1 && !chat.pending && chat.canReplay && (
                  <button type="button" className="island-ask__replay" onClick={() => window.cue?.chat.replay()}>
                    <RotateCcw size={12} strokeWidth={2.2} />
                    Show me again
                  </button>
                )}
              </div>
            ))}
            {chat.pending && (
              <div className="island-ask__exchange">
                <span className="island-ask__question">{chat.pending}</span>
                <p className="island-ask__answer island-ask__answer--looking">Looking{chat.app ? ` at ${chat.app}` : ''}</p>
              </div>
            )}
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
            send();
          }}
        >
          <input
            type="text"
            className="island-input"
            aria-label="Ask Cue"
            placeholder={chat.app && !empty ? `Ask a follow-up about ${chat.app}…` : 'Ask Cue…'}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button type="submit" className="island-ask__send" aria-label="Send" disabled={!draft.trim()}>
            <ArrowUp size={14} strokeWidth={2.4} />
          </button>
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
