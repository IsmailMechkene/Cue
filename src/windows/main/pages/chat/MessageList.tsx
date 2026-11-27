import { useEffect, useRef } from 'react';
import type { Message } from '../../../../types';
import { CueTriangle } from '../../../../components/icons';
import { MessageBubble } from './MessageBubble';

interface Props {
  messages: Message[];
  app: string;
  thinking: boolean;
  live?: boolean;
}

/** The conversation, newest at the bottom; follows new messages unless you've scrolled up. */
export function MessageList({ messages, app, thinking, live = false }: Props) {
  const lastCueId = [...messages].reverse().find((m) => m.from === 'cue')?.id;
  const ref = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);

  useEffect(() => {
    const el = ref.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [messages, thinking]);

  return (
    <div
      ref={ref}
      className="message-list"
      onScroll={(e) => {
        const el = e.currentTarget;
        pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
      }}
    >
      {!live && <span className="message-list__time">Today 10:42</span>}
      {messages.map((m) => (
        <MessageBubble key={m.id} message={m} latest={m.id === lastCueId} />
      ))}
      {thinking && (
        <div className="message message--cue message--thinking">
          <span className="island-tile island-tile--chat message__avatar" aria-hidden="true">
            <CueTriangle size={12} outline />
          </span>
          <div className="message__body">
            <span className="message__name">Cue</span>
            <span className="message__looking">{app ? `Looking at ${app}` : 'Looking at your screen'}</span>
          </div>
        </div>
      )}
    </div>
  );
}
