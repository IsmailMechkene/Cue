import type { HistoryGroup } from '../types';

export const HISTORY: HistoryGroup[] = [
  {
    day: 'Today',
    items: [
      { question: 'Export this video as MP4', app: 'Cutline', time: '10:42' },
      { question: 'Freeze the top row', app: 'Sheets', time: '9:15' },
    ],
  },
  {
    day: 'Earlier',
    items: [
      { question: 'Turn on Night light', app: 'Settings', time: 'Yesterday' },
      { question: 'Add page numbers from page 2', app: 'Docs', time: 'Yesterday' },
      { question: 'Change the default browser', app: 'Settings', time: 'Mon' },
    ],
  },
];

/** First four questions, shown in the taskbar popover. */
export const RECENT_QUESTIONS = HISTORY.flatMap((g) => g.items).slice(0, 4);
