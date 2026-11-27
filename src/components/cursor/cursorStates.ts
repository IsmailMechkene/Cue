import type { ComponentType } from 'react';
import { IdleState } from './states/IdleState';
import { ListeningState } from './states/ListeningState';
import { ThinkingState } from './states/ThinkingState';
import { SpeakingState } from './states/SpeakingState';
import { PointingState } from './states/PointingState';
import { NotFoundState } from './states/NotFoundState';
import { ReducedMotionState } from './states/ReducedMotionState';

export type CursorStateId = 'idle' | 'listening' | 'thinking' | 'speaking' | 'pointing' | 'notFound' | 'reducedMotion';

export interface CursorStateInfo {
  id: CursorStateId;
  name: string;
  description: string;
  Demo: ComponentType;
}

/** Every cursor state in display order. Gallery and overlay both read from here. */
export const CURSOR_STATES: CursorStateInfo[] = [
  { id: 'idle', name: 'Idle', description: 'Drifts gently beside your pointer, waiting.', Demo: IdleState },
  { id: 'listening', name: 'Listening', description: 'Becomes a live waveform while you hold Ctrl + Alt.', Demo: ListeningState },
  { id: 'thinking', name: 'Thinking', description: 'Its outline traces itself while Cue reads the screen.', Demo: ThinkingState },
  { id: 'speaking', name: 'Speaking', description: 'Pulses while the answer appears in a bubble.', Demo: SpeakingState },
  { id: 'pointing', name: 'Pointing', description: 'Flies to the control, outlines it and nudges toward it.', Demo: PointingState },
  { id: 'notFound', name: "Can't find it", description: 'Shakes once, like a wrong password, then explains.', Demo: NotFoundState },
  { id: 'reducedMotion', name: 'Reduced motion', description: 'With reduced motion on, Cue fades out and back in at the target.', Demo: ReducedMotionState },
];
