import { SUGGESTIONS } from '../../../../data/chat';
import { CueLogo } from '../../../../components/icons';

/**
 * Shown for a new chat: logo and prompt. The mock (gallery) also shows suggestion chips
 * for its pretend app; the live chat doesn't know the app until you ask.
 */
export function EmptyChat({ live = false }: { live?: boolean }) {
  return (
    <div className="empty-chat">
      <CueLogo size={40} />
      <span className="empty-chat__title">What do you want to do?</span>
      {live ? (
        <span className="empty-chat__sub">Hold Right Ctrl and ask about any app, or type below.</span>
      ) : (
        <>
          <span className="empty-chat__sub">Cue can see Cutline. Try one of these.</span>
          <div className="empty-chat__suggestions">
            {SUGGESTIONS.map((text) => (
              <button key={text} type="button" className="suggestion">
                {text}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
