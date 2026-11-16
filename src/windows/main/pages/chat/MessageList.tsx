import type { Message } from '../../../../types';
import { CueTriangle } from '../../../../components/icons';
import { MessageBubble } from './MessageBubble';

export function MessageList({ messages, thinking, live = false }: { messages: Message[]; thinking: boolean; live?: boolean }) {
  const lastCueId = [...messages].reverse().find((m) => m.from === 'cue')?.id;

  return (
    <div className="message-list">
      {!live && <span className="message-list__time">Today 10:42</span>}
      {messages.map((m) => (
        <MessageBubble key={m.id} message={m} showAction={m.id === lastCueId} />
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
