import type { Message } from '../../../../types';
import { EmptyChat } from './EmptyChat';
import { MessageList } from './MessageList';
import { Composer } from './Composer';
import './chat.css';

interface Props {
  messages: Message[];
  /** Show the "Looking at your screen…" row under the last message. */
  thinking?: boolean;
  /** Real chat (Electron). Otherwise a static mock (gallery). */
  live?: boolean;
}

export function ChatPage({ messages, thinking = false, live = false }: Props) {
  return (
    <>
      {messages.length === 0 ? <EmptyChat live={live} /> : <MessageList messages={messages} thinking={thinking} live={live} />}
      <Composer />
    </>
  );
}
