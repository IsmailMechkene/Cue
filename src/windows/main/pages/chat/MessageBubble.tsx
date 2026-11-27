import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { Message } from '../../../../types';
import { ICON_PATHS } from '../../../../constants/brand';
import { CueTriangle, Icon } from '../../../../components/icons';

/**
 * Your question: a raised pill on the right. Cue's answer: a tile with the triangle, "Cue", the
 * answer, and its actions (Show me again on the latest answer that pointed, Copy).
 */
export function MessageBubble({ message, latest = false }: { message: Message; latest?: boolean }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1400);
    return () => clearTimeout(t);
  }, [copied]);

  if (message.from === 'me') {
    return (
      <div className="message message--me">
        <div className="message__bubble">{message.text}</div>
      </div>
    );
  }

  const copy = () => {
    navigator.clipboard?.writeText(message.text).then(() => setCopied(true), () => undefined);
  };

  return (
    <div className={`message message--cue ${latest ? 'message--latest' : ''}`}>
      <span className="island-tile island-tile--chat message__avatar" aria-hidden="true">
        <CueTriangle size={12} />
      </span>
      <div className="message__body">
        <span className="message__name">Cue</span>
        <div className="message__bubble">{message.text}</div>
        <div className="message__actions">
          {latest && message.action && (
            <button type="button" className="message__action message__action--primary" onClick={() => window.cue?.chat.replay()}>
              <Icon d={ICON_PATHS.replay} size={12} />
              {message.action}
            </button>
          )}
          <button type="button" className="message__action" aria-label="Copy answer" onClick={copy}>
            {copied ? <Check size={12} strokeWidth={2.2} /> : <Copy size={12} strokeWidth={2} />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
    </div>
  );
}
