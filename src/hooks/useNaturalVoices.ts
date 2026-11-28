import { useEffect, useState } from 'react';
import type { NaturalVoice } from '../types';

/**
 * Natural voices from the server (its ElevenLabs account), default first. They speak every
 * language Cue offers. Empty while loading, or when the server is off or has no voice key.
 */
export function useNaturalVoices() {
  const [voices, setVoices] = useState<NaturalVoice[]>([]);

  useEffect(() => {
    let live = true;
    window.cue?.settings.voices().then((r) => live && setVoices(r.voices));
    return () => {
      live = false;
    };
  }, []);

  return voices;
}
