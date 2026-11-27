import { useState } from 'react';
import { ICON_PATHS } from '../../../../constants/brand';
import { TALK_KEY_LABELS } from '../../../../constants/settings';
import { useSettings } from '../../../../hooks/useSettings';
import { Icon, MicIcon } from '../../../../components/icons';

/**
 * Bottom of the chat, the same bar as the island's Ask tab: the talk pill (tap to talk), a text
 * box, and a send button once there is text. Sending asks about the app behind Cue's window.
 */
export function Composer() {
  const [draft, setDraft] = useState('');
  const [settings] = useSettings();
  const hasDraft = draft.trim().length > 0;
  const key = TALK_KEY_LABELS[settings.talkKey];
  const talkLabel = settings.talkMode === 'tap' ? `Press ${key} to talk` : `Hold ${key} to talk`;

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
      {/* Same as the talk key: starts listening, or stops and sends if already listening. */}
      <button type="button" className="island-talk composer__talk" onClick={() => window.cue?.chat.talk()}>
        <MicIcon size={14} />
        {talkLabel}
      </button>
      <input
        type="text"
        className="island-input composer__input"
        // Opening Chat puts you straight in the box.
        autoFocus
        aria-label="Ask Cue"
        placeholder="Ask Cue…"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
      />
      <button type="submit" className="island-round composer__send" aria-label="Send" disabled={!hasDraft}>
        <Icon d={ICON_PATHS.send} size={15} />
      </button>
    </form>
  );
}
