import { useState } from 'react';
import { ICON_PATHS } from '../../../../constants/brand';
import { Icon, MicIcon } from '../../../../components/icons';

/**
 * Text box at the bottom of the chat. Mic button swaps to Send once there is text.
 * Sending asks about the app behind Cue's window; the mic button is tap-to-talk.
 */
export function Composer() {
  const [draft, setDraft] = useState('');
  const hasDraft = draft.trim().length > 0;

  const send = () => {
    if (!hasDraft) return;
    window.cue?.chat.ask(draft.trim());
    setDraft('');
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
        type="text"
        aria-label="Ask Cue"
        placeholder="Ask Cue, or hold Right Ctrl to talk"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
      />
      {hasDraft ? (
        <button type="submit" className="btn-round" aria-label="Send">
          <Icon d={ICON_PATHS.send} size={16} />
        </button>
      ) : (
        <button type="button" className="btn-round" aria-label="Talk" onClick={() => window.cue?.chat.talk()}>
          <MicIcon />
        </button>
      )}
    </form>
  );
}
