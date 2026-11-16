import { useEffect, useState } from 'react';
import type { ChatThread } from '../types';

const EMPTY: ChatThread = { id: '', app: '', turns: [] };

/** The chat the main window shows, kept by the main process (electron/pipeline.cjs). */
export function useChat() {
  const [chat, setChat] = useState<ChatThread>(EMPTY);

  useEffect(() => {
    const api = window.cue?.chat;
    if (!api) return;
    let alive = true;
    api.get().then((c) => alive && setChat(c));
    const off = api.onChange(setChat);
    return () => {
      alive = false;
      off();
    };
  }, []);

  return chat;
}
