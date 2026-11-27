import { describe, expect, it } from 'vitest';
import { chatGroups, chatMessages, dayLabel, filterHistory, groupHistory, historyApps, recentChats, shortTime } from '../src/lib/format';
import type { HistoryEntry } from '../src/types';

const NOW = new Date(2026, 10, 16, 15, 0).getTime();
const DAY = 86400000;
const h = (id: string, chatId: string, at: number, question = id, app = 'Excel', answer = 'a'): HistoryEntry => ({ id, chatId, at, question, answer, app });

describe('shortTime', () => {
  it('says Yesterday for the previous calendar day', () => {
    expect(shortTime(new Date(2026, 10, 15, 9).getTime(), NOW)).toBe('Yesterday');
  });
  it('gives a clock time for today', () => {
    expect(shortTime(NOW - 60000, NOW)).toMatch(/\d/);
  });
});

describe('groupHistory', () => {
  it('splits Today, Yesterday, Previous 7 days and Earlier, keeping the answer', () => {
    const groups = groupHistory([h('1', 'c', NOW - 1000), h('2', 'c', NOW - DAY), h('3', 'c', NOW - 3 * DAY), h('4', 'c', NOW - 30 * DAY)], NOW);
    expect(groups.map((g) => [g.day, g.items.length])).toEqual([
      ['Today', 1],
      ['Yesterday', 1],
      ['Previous 7 days', 1],
      ['Earlier', 1],
    ]);
    expect(groups[0].items[0].answer).toBe('a');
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

describe('dayLabel', () => {
  it('uses calendar days', () => {
    expect(dayLabel(new Date(2026, 10, 16, 0, 5).getTime(), NOW)).toBe('Today');
    expect(dayLabel(new Date(2026, 10, 15, 23, 55).getTime(), NOW)).toBe('Yesterday');
    expect(dayLabel(NOW - 6 * DAY, NOW)).toBe('Previous 7 days');
    expect(dayLabel(NOW - 7 * DAY, NOW)).toBe('Earlier');
  });
});

describe('filterHistory', () => {
  const entries = [
    h('1', 'a', 1, 'How do I install an extension', 'VS Code', 'Click Extensions in the left sidebar.'),
    h('2', 'b', 2, 'Freeze the top row', 'Excel', 'Open View, then Freeze Panes.'),
  ];
  it('matches every word in the question or answer, any case', () => {
    expect(filterHistory(entries, 'EXTENSIONS sidebar').map((e) => e.id)).toEqual(['1']);
    expect(filterHistory(entries, 'panes').map((e) => e.id)).toEqual(['2']);
    expect(filterHistory(entries, '  ').length).toBe(2);
  });
  it('filters by app', () => {
    expect(filterHistory(entries, '', 'Excel').map((e) => e.id)).toEqual(['2']);
  });
});

describe('historyApps', () => {
  it('lists apps by how often they were asked about', () => {
    const entries = [h('1', 'a', 1, 'q', 'Excel'), h('2', 'a', 2, 'q', 'VS Code'), h('3', 'a', 3, 'q', 'VS Code'), h('4', 'a', 4, 'q', '')];
    expect(historyApps(entries)).toEqual(['VS Code', 'Excel']);
  });
});

describe('chatGroups', () => {
  it('puts each chat under the day of its latest question', () => {
    const entries = [h('3', 'b', NOW - 1000, 'b'), h('2', 'a', NOW - DAY, 'a later'), h('1', 'a', NOW - DAY - 1000, 'a first')];
    expect(chatGroups(entries, 20, NOW).map((g) => [g.day, g.items.map((c) => c.title)])).toEqual([
      ['Today', ['b']],
      ['Yesterday', ['a first']],
    ]);
  });
});
