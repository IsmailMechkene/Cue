import type { Message } from '../../../../types';
import { ICON_PATHS } from '../../../../constants/brand';
import { CueTriangle, Icon } from '../../../../components/icons';

export function MessageBubble({ message }: { message: Message }) {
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
        {message.action && (
          <button type="button" className="message__action">
            <Icon d={ICON_PATHS.replay} size={11} strokeWidth={2.6} />
            {message.action}
          </button>
        )}
      </div>
    </div>
  );
}
