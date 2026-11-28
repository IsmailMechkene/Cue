import { ArrowUpRight } from 'lucide-react';
import { SUGGESTIONS, TRY_ASKING } from '../../../../data/chat';
import { ShortcutKeys } from '../../../../components/ui';
import { talkKeys } from '../../../../constants/settings';
import { useSettings } from '../../../../hooks/useSettings';
import { CursorDoodle } from './CursorDoodle';

interface Props {
  live?: boolean;
  /** Show example questions (nothing asked yet; your chats are in the sidebar after that). */
  examples?: boolean;
  /** Fills the box below with an example. */
  onSuggest: (text: string) => void;
  /** Something is typed in the box: the doodle easter egg waits. */
  typing?: boolean;
}

/**
 * A new chat. Sits just above the box you type in: one line on what Cue does and the shortcuts
 * as a single quiet line, plus a few example questions until you have asked anything (after
 * that your chats are in the sidebar, so nothing is listed twice). Left-aligned like the
 * conversation that replaces it.
 */
export function EmptyChat({ live = false, examples = false, onSuggest, typing = false }: Props) {
  const [settings] = useSettings();
  const tap = settings.talkMode === 'tap';
  const questions = live ? TRY_ASKING : SUGGESTIONS;

  return (
    <div className="empty-chat">
      <CursorDoodle busy={typing} />
      <div className="empty-chat__inner">
        <h1 className="empty-chat__title">Ask how to do something in the app behind this window.</h1>
        <p className="empty-chat__sub">Cue looks at it, points at what to click and says it out loud.</p>

        <ul className="empty-chat__keys" aria-label="Shortcuts">
          <li>
            <ShortcutKeys keys={talkKeys(settings.talkKey)} />
            {tap ? 'press to talk' : 'hold to talk'}
          </li>
          <li>
            <ShortcutKeys keys={['Ctrl']} twice />
            type anywhere
          </li>
          <li>
            <ShortcutKeys keys={['Ctrl', 'Win']} />
            dictate
          </li>
        </ul>

        {examples && (
          <section className="empty-chat__list" aria-labelledby="empty-chat-examples">
            <h2 id="empty-chat-examples" className="section-label">For example</h2>
            {questions.map((text) => (
              <button key={text} type="button" className="empty-chat__row" onClick={() => onSuggest(text)}>
                <span className="empty-chat__row-text">{text}</span>
                <ArrowUpRight className="empty-chat__row-icon" size={14} strokeWidth={1.8} aria-hidden="true" />
              </button>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
