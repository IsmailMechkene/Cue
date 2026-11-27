import type { GuideStep } from '../types';

/** Toolbar of the demo spreadsheet in the guide-mode preview. */
export const DEMO_TOOLS = ['Home', 'Insert', 'Chart', 'Column', 'Format', 'Share'];

export const DEMO_GUIDE_STEPS: GuideStep[] = [
  { toolIndex: 1, text: 'Open the Insert tab.' },
  { toolIndex: 2, text: 'Click Chart.' },
  { toolIndex: 3, text: 'Pick Column. It suits monthly totals.' },
  { toolIndex: 4, text: 'Use Format to change the colours.' },
];
