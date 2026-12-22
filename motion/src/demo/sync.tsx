import { useLayoutEffect } from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';

/**
 * Cue's real components animate with CSS keyframes, which run on the wall clock. Remotion renders
 * frames out of order across tabs, so pause every running animation and seek it to the frame's
 * time: each frame then looks the same however it is rendered. Loops keep their own delays.
 */
export function SyncCssAnimations() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  useLayoutEffect(() => {
    const t = (frame / fps) * 1000;
    for (const a of document.getAnimations()) {
      a.pause();
      a.currentTime = t;
    }
  });
  return null;
}

/** Drive the island's level meters (they normally follow the mic) from the frame. */
export function useMeterLevels(active: boolean, speed = 0.32) {
  const frame = useCurrentFrame();
  useLayoutEffect(() => {
    const ticks = document.querySelectorAll<HTMLElement>('.island-meter:not(.island-meter--idle) > span');
    ticks.forEach((el, i) => {
      const v = active ? 0.25 + 0.75 * Math.abs(Math.sin(frame * speed + i * 1.7) * Math.sin(frame * 0.11 + i)) : 0;
      el.style.setProperty('--tick', v.toFixed(3));
    });
  });
}
