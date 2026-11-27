import type { RefObject } from 'react';
import { ArrowUp, Mic } from 'lucide-react';
import { TALK_KEY_LABELS } from '../../../../constants/settings';
import { useSettings } from '../../../../hooks/useSettings';

interface Props {
  draft: string;
  onDraft: (text: string) => void;
  /** The chat's app, for the hint; '' for a new chat. */
  app: string;
  inputRef: RefObject<HTMLInputElement | null>;
}

/**
 * One card at the bottom of the chat: the text box on top, and under it the talk pill, what
 * Cue will look at, and send. Sending asks about the app behind Cue's window.
 */
export function Composer({ draft, onDraft, app, inputRef }: Props) {
  const [settings] = useSettings();
  const hasDraft = draft.trim().length > 0;
  const key = TALK_KEY_LABELS[settings.talkKey];
  const talkLabel = `${settings.talkMode === 'tap' ? 'Press' : 'Hold'} ${key} to talk`;

  const send = () => {
    if (!hasDraft) return;
    window.cue?.chat.ask(draft.trim());
    onDraft('');
  };

  return (
    <form
      className="composer"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <input
        ref={inputRef}
        type="text"
        className="composer__input"
        // Opening Chat puts you straight in the box.
        autoFocus
        aria-label="Ask Cue"
        placeholder={app ? `Ask a follow-up about ${app}…` : 'How do I…'}
        value={draft}
        onChange={(e) => onDraft(e.target.value)}
      />
      <div className="composer__bar">
        {/* Same as the talk key: starts listening, or stops and sends if already listening. */}
        <button type="button" className="composer__talk" onClick={() => window.cue?.chat.talk()}>
          <Mic size={13} strokeWidth={2} />
          {talkLabel}
        </button>
        <span className="composer__hint">{app ? `Cue is looking at ${app}` : 'Cue looks at the app behind this window'}</span>
        <button type="submit" className="composer__send" aria-label="Send" disabled={!hasDraft}>
          <ArrowUp size={16} strokeWidth={2.2} />
        </button>
      </div>
    </form>
  );
}
