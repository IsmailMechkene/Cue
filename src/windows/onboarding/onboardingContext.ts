import { createContext, useCallback, useContext, useEffect, useRef } from 'react';
import { play, type OnboardingSound } from './sounds';

/**
 * What the first-run steps share: whether sound (effects and Cue's narration) is on, and whether
 * motion is reduced. Defaults are for the gallery: silent, full motion.
 */
export const OnboardingContext = createContext({ sound: false, reduced: false });

export function useOnboarding() {
  return useContext(OnboardingContext);
}

/** Plays a first-run sound, or nothing while sound is off. */
export function useSfx() {
  const { sound } = useOnboarding();
  return useCallback((name: OnboardingSound) => sound && play(name), [sound]);
}

/**
 * Cue says `text` aloud once, when the step appears (in its own voice, through the audio window).
 * Turning sound off stops it, and so does leaving the step, unless `keepOnLeave()` says the
 * voice now belongs to something else (a real answer on the Try it step).
 */
export function useNarration(text: string, keepOnLeave?: () => boolean) {
  const { sound } = useOnboarding();
  const keep = useRef(keepOnLeave);
  keep.current = keepOnLeave;
  const spoken = useRef(false);

  useEffect(() => {
    const api = window.cue?.onboarding;
    if (!api) return;
    if (!sound) {
      if (spoken.current) api.hush();
      return;
    }
    if (spoken.current) return;
    // A beat after the page lands, so the voice follows the step sound rather than talking over it.
    const timer = setTimeout(() => {
      spoken.current = true;
      api.narrate(text);
    }, 350);
    return () => clearTimeout(timer);
  }, [sound, text]);

  useEffect(
    () => () => {
      if (spoken.current && !keep.current?.()) window.cue?.onboarding.hush();
    },
    [],
  );
}
