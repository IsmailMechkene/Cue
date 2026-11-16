import type { ChatSummary, ChatThread, HistoryEntry, HistoryGroup, Message, SavedGuide, StoredGuide } from '../types';

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(t: number) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** "10:42" today, "Yesterday", a weekday within a week, otherwise "12 Nov". */
export function shortTime(at: number, now = Date.now()) {
  const days = Math.round((startOfDay(now) - startOfDay(at)) / DAY_MS);
  if (days <= 0) return new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (days === 1) return 'Yesterday';
  if (days < 7) return new Date(at).toLocaleDateString(undefined, { weekday: 'short' });
  return new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/** History page groups: Today, then Earlier. */
export function groupHistory(entries: HistoryEntry[], now = Date.now()): (HistoryGroup & { items: (HistoryGroup['items'][number] & { chatId: string; id: string })[] })[] {
  const today = startOfDay(now);
  const toItem = (h: HistoryEntry) => ({ id: h.id, chatId: h.chatId, question: h.question, app: h.app, time: shortTime(h.at, now) });
  const groups = [
    { day: 'Today', items: entries.filter((h) => h.at >= today).map(toItem) },
    { day: 'Earlier', items: entries.filter((h) => h.at < today).map(toItem) },
  ];
  return groups.filter((g) => g.items.length);
}

/** Sidebar "Recent chats": one row per chat, titled by its first question. */
export function recentChats(entries: HistoryEntry[], limit = 6): ChatSummary[] {
  const seen = new Map<string, ChatSummary>();
  // Entries are newest first, so the last one seen per chat is its first question.
  for (const h of entries) {
    if (!seen.has(h.chatId) && seen.size >= limit) continue;
    seen.set(h.chatId, { id: h.chatId, title: h.question, app: h.app });
  }
  return [...seen.values()];
}

/** The live chat as message bubbles, with the pending question at the end. */
export function chatMessages(chat: ChatThread): Message[] {
  const messages: Message[] = [];
  chat.turns.forEach((t, i) => {
    messages.push({ id: `${chat.id}-q${i}`, from: 'me', text: t.question });
    messages.push({ id: `${chat.id}-a${i}`, from: 'cue', text: t.answer || '…', action: chat.canReplay && i === chat.turns.length - 1 ? 'Show me again' : undefined });
  });
  if (chat.pending) messages.push({ id: `${chat.id}-pending`, from: 'me', text: chat.pending });
  return messages;
}

/** Guides page rows. */
export function guideRows(guides: StoredGuide[], now = Date.now()): SavedGuide[] {
  return guides.map((g) => ({ id: g.id, title: g.title, app: g.app, steps: g.steps, lastRun: shortTime(g.lastRun, now) }));
}
