import { SUGGESTIONS } from '../../../../data/chat';
import { CueLogo } from '../../../../components/icons';

/** Shown for a new chat: logo, prompt and suggestion chips. */
export function EmptyChat() {
  return (
    <div className="empty-chat">
      <CueLogo size={40} />
      <span className="empty-chat__title">What do you want to do?</span>
      <span className="empty-chat__sub">Cue can see Cutline. Try one of these.</span>
      <div className="empty-chat__suggestions">
        {SUGGESTIONS.map((text) => (
          <button key={text} type="button" className="suggestion">
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}
