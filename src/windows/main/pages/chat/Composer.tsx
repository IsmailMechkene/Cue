import { useState } from 'react';
import { ICON_PATHS } from '../../../../constants/brand';
import { Icon, MicIcon } from '../../../../components/icons';

/** Text box at the bottom of the chat. Mic button swaps to Send once there is text. */
export function Composer() {
  const [draft, setDraft] = useState('');
  const hasDraft = draft.trim().length > 0;

  return (
    <form className="composer" onSubmit={(e) => e.preventDefault()}>
      <input
        type="text"
        aria-label="Ask Cue"
        placeholder="Ask Cue, or hold Right Ctrl to talk"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
      />
      {hasDraft ? (
        <button type="submit" className="btn-round" aria-label="Send">
          <Icon d={ICON_PATHS.send} size={15} strokeWidth={2.4} />
        </button>
      ) : (
        <button type="button" className="btn-round" aria-label="Talk">
          <MicIcon />
        </button>
      )}
    </form>
  );
}
