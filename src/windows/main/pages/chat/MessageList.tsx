import type { Message } from '../../../../types';
import { CueTriangle } from '../../../../components/icons';
import { MessageBubble } from './MessageBubble';

export function MessageList({ messages, thinking }: { messages: Message[]; thinking: boolean }) {
  return (
    <div className="message-list">
      <span className="message-list__time">Today 10:42</span>
      {messages.map((m) => (
        <MessageBubble key={m.id} message={m} />
      ))}
      {thinking && (
        <div className="message-list__thinking">
          <CueTriangle size={14} outline />
          Looking at your screen…
        </div>
      )}
    </div>
  );
}
