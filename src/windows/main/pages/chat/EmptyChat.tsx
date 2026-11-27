import type { ComponentType } from 'react';
import { Keyboard, Mic, TextCursorInput } from 'lucide-react';
import { SUGGESTIONS, TRY_ASKING } from '../../../../data/chat';
import { CueLogo } from '../../../../components/icons';
import { ShortcutKeys } from '../../../../components/ui';
import { talkKeys } from '../../../../constants/settings';
import { useSettings } from '../../../../hooks/useSettings';

interface Way {
  tile: string;
  Icon: ComponentType<{ size?: number; strokeWidth?: number }>;
  title: string;
  text: string;
  keys: string[];
  twice?: boolean;
}

/**
 * A new chat: what Cue does, the three ways to reach it (with the real shortcuts), and a few
 * questions to try. Picking one fills the box below.
 */
export function EmptyChat({ live = false, onSuggest }: { live?: boolean; onSuggest: (text: string) => void }) {
  const [settings] = useSettings();
  const tap = settings.talkMode === 'tap';
  const ways: Way[] = [
    { tile: 'talk', Icon: Mic, title: 'Talk', text: tap ? 'Press, ask out loud, press again' : 'Hold, ask out loud, let go', keys: talkKeys(settings.talkKey) },
    { tile: 'chat', Icon: Keyboard, title: 'Type anywhere', text: 'Opens a box over any app', keys: ['Ctrl'], twice: true },
    { tile: 'behaviour', Icon: TextCursorInput, title: 'Dictate', text: 'Types what you say where the cursor is', keys: ['Ctrl', 'Win'] },
  ];
  const suggestions = live ? TRY_ASKING : SUGGESTIONS;

  return (
    <div className="empty-chat">
      <div className="empty-chat__hero">
        <CueLogo size={44} />
        <h1 className="empty-chat__title">What are you trying to do?</h1>
        <p className="empty-chat__sub">Ask about the app behind this window. Cue points at what to click and says it out loud.</p>
      </div>

      <div className="empty-chat__ways">
        {ways.map(({ tile, Icon, title, text, keys, twice }) => (
          <div key={title} className="way-card">
            <span className={`island-tile island-tile--lg island-tile--${tile}`}>
              <Icon size={17} strokeWidth={1.8} />
            </span>
            <span className="way-card__title">{title}</span>
            <span className="way-card__text">{text}</span>
            <ShortcutKeys keys={keys} twice={twice} />
          </div>
        ))}
      </div>

      <div className="empty-chat__try">
        <span className="section-label">Try asking</span>
        <div className="empty-chat__suggestions">
          {suggestions.map((text) => (
            <button key={text} type="button" className="suggestion" onClick={() => onSuggest(text)}>
              {text}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
