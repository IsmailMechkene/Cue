import type { GuideStep, SavedGuide } from '../types';

export const SAVED_GUIDES: SavedGuide[] = [
  {
    id: 'g1',
    title: 'Export a video as MP4',
    app: 'Cutline',
    lastRun: 'Today',
    steps: ['Click Export in the top right.', 'Set Format to MP4.', 'Click Export.'],
  },
  {
    id: 'g2',
    title: 'Make a column chart',
    app: 'Sheets',
    lastRun: 'Yesterday',
    steps: ['Select the cells to chart.', 'Open the Insert tab.', 'Click Chart.', 'Pick Column.'],
  },
  {
    id: 'g3',
    title: 'Set up Night light',
    app: 'Settings',
    lastRun: 'Mon',
    steps: ['Open Display.', 'Turn on Night light.'],
  },
  {
    id: 'g4',
    title: 'Start page numbers on page 2',
    app: 'Docs',
    lastRun: '12 Oct',
    steps: [
      'Open the Insert tab.',
      'Click Page numbers.',
      'Choose Format page numbers.',
      'Set Start at to 0.',
      'Tick Different first page.',
    ],
  },
];

/** Toolbar of the demo spreadsheet in the guide-mode preview. */
export const DEMO_TOOLS = ['Home', 'Insert', 'Chart', 'Column', 'Format', 'Share'];

export const DEMO_GUIDE_STEPS: GuideStep[] = [
  { toolIndex: 1, text: 'Open the Insert tab.' },
  { toolIndex: 2, text: 'Click Chart.' },
  { toolIndex: 3, text: 'Pick Column. It suits monthly totals.' },
  { toolIndex: 4, text: 'Use Format to change the colours.' },
];
