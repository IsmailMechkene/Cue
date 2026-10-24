export type PageId = 'chat' | 'history' | 'guides' | 'settings';

export interface NavItem { id: PageId; label: string; icon: string; }

export interface ChatSummary { id: string; title: string; app: string; }

export interface Message {
  id: string;
  from: 'me' | 'cue';
  text: string;
  /** Optional action chip under a Cue reply, e.g. "Show me again". */
  action?: string;
}

export interface HistoryItem { question: string; app: string; time: string; }
export interface HistoryGroup { day: string; items: HistoryItem[]; }

export interface SavedGuide {
  id: string;
  title: string;
  app: string;
  /** What Cue says at each step, in order. */
  steps: string[];
  lastRun: string;
}

export interface GuideStep {
  /** Index into the demo toolbar that the step points at. */
  toolIndex: number;
  text: string;
}
