import { useRef, useState } from 'react';
import type { Message } from '../../../../types';
import { EmptyChat } from './EmptyChat';
import { MessageList } from './MessageList';
import { Composer } from './Composer';
import './chat.css';

interface Props {
  messages: Message[];
  /** The app the chat is about ('' until the first answer). */
  app: string;
  /** Show the "Looking at …" row under the last message. */
  thinking?: boolean;
  /** Real chat (Electron). Otherwise a static mock (gallery). */
  live?: boolean;
  /** Nothing asked yet: a new chat offers a few example questions. */
  firstTime?: boolean;
}

export function ChatPage({ messages, app, thinking = false, live = false, firstTime = false }: Props) {
  const [draft, setDraft] = useState('');
  const input = useRef<HTMLInputElement>(null);

  // A suggestion fills the box rather than asking straight away, so it can be edited first.
  const suggest = (text: string) => {
    setDraft(text);
    input.current?.focus();
  };

  return (
    <>
      {messages.length === 0 ? (
        <EmptyChat live={live} examples={firstTime || !live} onSuggest={suggest} typing={draft.length > 0} />
      ) : (
        <MessageList messages={messages} app={app} thinking={thinking} live={live} />
      )}
      <Composer draft={draft} onDraft={setDraft} app={app} inputRef={input} />
    </>
  );
}
