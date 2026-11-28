// Groups natural voices by how they sound, for the Voice settings grid. A voice's tone is a few
// words from ElevenLabs ("laid-back, casual"); the first word that names a mood decides.

export type VoiceMood = 'warm' | 'bright' | 'calm' | 'deep' | 'clear' | 'other';

export const MOODS: { id: VoiceMood; label: string; blurb: string }[] = [
  { id: 'warm', label: 'Warm', blurb: 'Gentle and reassuring' },
  { id: 'bright', label: 'Bright', blurb: 'Upbeat and lively' },
  { id: 'calm', label: 'Calm', blurb: 'Relaxed and easy-going' },
  { id: 'deep', label: 'Deep', blurb: 'Rich and confident' },
  { id: 'clear', label: 'Clear', blurb: 'Crisp and professional' },
  { id: 'other', label: 'More voices', blurb: 'Each with its own character' },
];

const WORDS: Record<Exclude<VoiceMood, 'other'>, string[]> = {
  warm: ['warm', 'soft', 'gentle', 'caring', 'reassuring', 'friendly', 'mature', 'smooth', 'velvety', 'sweet', 'kind', 'cozy'],
  bright: ['bright', 'upbeat', 'energetic', 'cheerful', 'enthusiast', 'enthusiastic', 'playful', 'quirky', 'youthful', 'lively', 'hyped', 'excited', 'bubbly'],
  calm: ['calm', 'laid-back', 'casual', 'relaxed', 'soothing', 'chill', 'easy', 'easy-going', 'serene', 'breathy'],
  deep: ['deep', 'resonant', 'confident', 'strong', 'authoritative', 'husky', 'gravelly', 'rich', 'dominant', 'raspy'],
  clear: ['clear', 'professional', 'crisp', 'informative', 'classy', 'articulate', 'knowledgeable', 'firm', 'polished'],
};

const LOOKUP = new Map<string, VoiceMood>(
  (Object.entries(WORDS) as [VoiceMood, string[]][]).flatMap(([mood, words]) => words.map((w) => [w, mood] as const)),
);

/** The mood a tone belongs to: the first of its phrases (or a word in it) that names one. */
export function moodOf(tone: string): VoiceMood {
  for (const phrase of tone.toLowerCase().split(',')) {
    const p = phrase.trim();
    const hit = LOOKUP.get(p) ?? p.split(/\s+/).map((w) => LOOKUP.get(w)).find(Boolean);
    if (hit) return hit;
  }
  return 'other';
}

/** Voices grouped by mood, in MOODS order, empty groups left out; voices keep their order. */
export function groupByMood<T extends { tone: string }>(voices: T[]) {
  return MOODS.map((m) => ({ ...m, voices: voices.filter((v) => moodOf(v.tone) === m.id) })).filter((g) => g.voices.length);
}
