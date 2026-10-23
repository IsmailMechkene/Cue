import type { Message } from '../../../../types';
import { EmptyChat } from './EmptyChat';
import { MessageList } from './MessageList';
import { Composer } from './Composer';
import './chat.css';

interface Props {
  messages: Message[];
  /** Show the "Looking at your screen…" row under the last message. */
  thinking?: boolean;
}

export function ChatPage({ messages, thinking = false }: Props) {
  return (
    <>
      {messages.length === 0 ? <EmptyChat /> : <MessageList messages={messages} thinking={thinking} />}
      <Composer />
    </>
  );
}
