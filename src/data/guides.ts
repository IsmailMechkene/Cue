import type { GuideCard, GuideStep } from '../types';

export const SAVED_GUIDES: GuideCard[] = [
  { title: 'Export a video as MP4', meta: 'Cutline · 3 steps' },
  { title: 'Make a column chart', meta: 'Sheets · 4 steps' },
  { title: 'Set up Night light', meta: 'Settings · 2 steps' },
  { title: 'Start page numbers on page 2', meta: 'Docs · 5 steps' },
];

/** Toolbar of the demo spreadsheet in the guide-mode preview. */
export const DEMO_TOOLS = ['Home', 'Insert', 'Chart', 'Column', 'Format', 'Share'];

export const DEMO_GUIDE_STEPS: GuideStep[] = [
  { toolIndex: 1, text: 'Open the Insert tab.' },
  { toolIndex: 2, text: 'Click Chart.' },
  { toolIndex: 3, text: 'Pick Column. It suits monthly totals.' },
  { toolIndex: 4, text: 'Use Format to change the colours.' },
];
