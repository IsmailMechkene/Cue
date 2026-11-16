import type { Message } from '../../../../types';
import { ICON_PATHS } from '../../../../constants/brand';
import { CueTriangle, Icon } from '../../../../components/icons';

/** `showAction`: only the latest Cue reply keeps its "Show me again" chip. */
export function MessageBubble({ message, showAction = true }: { message: Message; showAction?: boolean }) {
  const fromCue = message.from === 'cue';

  return (
    <div className={`message ${fromCue ? 'message--cue' : 'message--me'}`}>
      {fromCue && (
        <span className="message__avatar">
          <CueTriangle size={14} />
        </span>
      )}
      <div className="message__body">
        <div className="message__bubble">{message.text}</div>
        {showAction && message.action && (
          <button type="button" className="message__action" onClick={() => window.cue?.chat.replay()}>
            <Icon d={ICON_PATHS.replay} size={12} />
            {message.action}
          </button>
        )}
      </div>
    </div>
  );
}
