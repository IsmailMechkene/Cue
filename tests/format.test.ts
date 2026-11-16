import { describe, expect, it } from 'vitest';
import { chatMessages, groupHistory, recentChats, shortTime } from '../src/lib/format';
import type { HistoryEntry } from '../src/types';

const NOW = new Date(2026, 10, 16, 15, 0).getTime();
const DAY = 86400000;
const h = (id: string, chatId: string, at: number, question = id): HistoryEntry => ({ id, chatId, at, question, answer: 'a', app: 'Excel' });

describe('shortTime', () => {
  it('says Yesterday for the previous calendar day', () => {
    expect(shortTime(new Date(2026, 10, 15, 9).getTime(), NOW)).toBe('Yesterday');
  });
  it('gives a clock time for today', () => {
    expect(shortTime(NOW - 60000, NOW)).toMatch(/\d/);
  });
});

describe('groupHistory', () => {
  it('splits Today and Earlier', () => {
    const groups = groupHistory([h('1', 'c', NOW - 1000), h('2', 'c', NOW - 3 * DAY)], NOW);
    expect(groups.map((g) => [g.day, g.items.length])).toEqual([
      ['Today', 1],
      ['Earlier', 1],
    ]);
  });
  it('drops empty groups', () => {
    expect(groupHistory([h('1', 'c', NOW - 1000)], NOW).map((g) => g.day)).toEqual(['Today']);
  });
});

describe('recentChats', () => {
  it('titles each chat by its first question, newest chat first', () => {
    // Newest first, like the store.
    const entries = [h('4', 'b', 4, 'b second'), h('3', 'b', 3, 'b first'), h('2', 'a', 2, 'a second'), h('1', 'a', 1, 'a first')];
    expect(recentChats(entries).map((c) => [c.id, c.title])).toEqual([
      ['b', 'b first'],
      ['a', 'a first'],
    ]);
  });
  it('respects the limit', () => {
    const entries = [h('3', 'c', 3), h('2', 'b', 2), h('1', 'a', 1)];
    expect(recentChats(entries, 2).map((c) => c.id)).toEqual(['c', 'b']);
  });
});

describe('chatMessages', () => {
  it('alternates question and answer, Show me again only on the last answer, pending question last', () => {
    const msgs = chatMessages({
      id: 'c',
      app: 'Excel',
      canReplay: true,
      pending: 'third?',
      turns: [
        { question: 'one?', answer: 'One.' },
        { question: 'two?', answer: 'Two.' },
      ],
    });
    expect(msgs.map((m) => [m.from, m.text, m.action ?? ''])).toEqual([
      ['me', 'one?', ''],
      ['cue', 'One.', ''],
      ['me', 'two?', ''],
      ['cue', 'Two.', 'Show me again'],
      ['me', 'third?', ''],
    ]);
  });
});
