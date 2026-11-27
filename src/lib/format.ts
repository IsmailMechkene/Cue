import type { ChatSummary, ChatThread, HistoryEntry, HistoryGroup, Message } from '../types';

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

export type DayLabel = 'Today' | 'Yesterday' | 'Previous 7 days' | 'Earlier';
const DAY_ORDER: DayLabel[] = ['Today', 'Yesterday', 'Previous 7 days', 'Earlier'];

/** Which list heading a moment falls under. */
export function dayLabel(at: number, now = Date.now()): DayLabel {
  const days = Math.round((startOfDay(now) - startOfDay(at)) / DAY_MS);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return 'Previous 7 days';
  return 'Earlier';
}

function byDay<T>(items: { at: number; item: T }[], now: number): { day: DayLabel; items: T[] }[] {
  const groups = new Map<DayLabel, T[]>();
  for (const { at, item } of items) {
    const day = dayLabel(at, now);
    if (!groups.has(day)) groups.set(day, []);
    groups.get(day)!.push(item);
  }
  return DAY_ORDER.filter((d) => groups.has(d)).map((day) => ({ day, items: groups.get(day)! }));
}

export type HistoryRow = HistoryGroup['items'][number] & { chatId: string; id: string };

/** History page groups, newest first: Today, Yesterday, Previous 7 days, Earlier. */
export function groupHistory(entries: HistoryEntry[], now = Date.now()): (HistoryGroup & { items: HistoryRow[] })[] {
  return byDay(
    entries.map((h) => ({
      at: h.at,
      item: { id: h.id, chatId: h.chatId, question: h.question, answer: h.answer, app: h.app, time: shortTime(h.at, now) },
    })),
    now,
  );
}

/** Entries whose question, answer or app contains every word of `query`, optionally from one app. */
export function filterHistory(entries: HistoryEntry[], query: string, app = ''): HistoryEntry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return entries.filter((h) => {
    if (app && h.app !== app) return false;
    const text = `${h.question} ${h.answer} ${h.app}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

/** Apps asked about, most asked first (History filter chips). */
export function historyApps(entries: HistoryEntry[], limit = 6): string[] {
  const counts = new Map<string, number>();
  for (const h of entries) if (h.app) counts.set(h.app, (counts.get(h.app) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([app]) => app);
}

/** Sidebar chats: one row per chat, titled by its first question, newest chat first. */
export function recentChats(entries: HistoryEntry[], limit = 20, now = Date.now()): ChatSummary[] {
  const seen = new Map<string, ChatSummary>();
  // Entries are newest first: the first seen per chat is its latest question, the last its first.
  for (const h of entries) {
    const chat = seen.get(h.chatId);
    if (chat) chat.title = h.question;
    else if (seen.size < limit) seen.set(h.chatId, { id: h.chatId, title: h.question, app: h.app, time: shortTime(h.at, now) });
  }
  return [...seen.values()];
}

/** Sidebar chats under day headings (by each chat's latest question). */
export function chatGroups(entries: HistoryEntry[], limit = 20, now = Date.now()): { day: DayLabel; items: ChatSummary[] }[] {
  const latest = new Map<string, number>();
  for (const h of entries) if (!latest.has(h.chatId)) latest.set(h.chatId, h.at);
  return byDay(recentChats(entries, limit, now).map((c) => ({ at: latest.get(c.id) ?? now, item: c })), now);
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
