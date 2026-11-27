// Natural voices (Deepgram Aura-2, spoken through the server's POST /v1/speak). A short pick per
// language; the first one is the default and matches DEFAULT_VOICES in server/app/tts/client.py.
// Languages missing here (Arabic) speak with a Windows voice.

export interface NaturalVoice {
  id: string;
  name: string;
  /** A few words on how it sounds, shown in the picker. */
  tone: string;
}

const EN_US: NaturalVoice[] = [
  { id: 'aura-2-thalia-en', name: 'Thalia', tone: 'clear, upbeat' },
  { id: 'aura-2-luna-en', name: 'Luna', tone: 'friendly, natural' },
  { id: 'aura-2-andromeda-en', name: 'Andromeda', tone: 'casual, expressive' },
  { id: 'aura-2-helena-en', name: 'Helena', tone: 'warm, caring' },
  { id: 'aura-2-athena-en', name: 'Athena', tone: 'calm, professional' },
  { id: 'aura-2-arcas-en', name: 'Arcas', tone: 'smooth, natural' },
  { id: 'aura-2-apollo-en', name: 'Apollo', tone: 'confident, casual' },
  { id: 'aura-2-orion-en', name: 'Orion', tone: 'calm, polite' },
];
const EN_GB: NaturalVoice[] = [
  { id: 'aura-2-pandora-en', name: 'Pandora', tone: 'British, calm' },
  { id: 'aura-2-draco-en', name: 'Draco', tone: 'British, warm' },
  ...EN_US,
];

const BY_LANGUAGE: Record<string, NaturalVoice[]> = {
  'en-GB': EN_GB,
  en: EN_US,
  es: [
    { id: 'aura-2-diana-es', name: 'Diana', tone: 'confident, clear' },
    { id: 'aura-2-silvia-es', name: 'Silvia', tone: 'warm, natural' },
    { id: 'aura-2-alvaro-es', name: 'Álvaro', tone: 'calm, clear' },
    { id: 'aura-2-nestor-es', name: 'Néstor', tone: 'calm, professional' },
  ],
  de: [
    { id: 'aura-2-elara-de', name: 'Elara', tone: 'calm, clear' },
    { id: 'aura-2-viktoria-de', name: 'Viktoria', tone: 'warm, cheerful' },
    { id: 'aura-2-julius-de', name: 'Julius', tone: 'casual, friendly' },
    { id: 'aura-2-fabian-de', name: 'Fabian', tone: 'polite, professional' },
  ],
  fr: [
    { id: 'aura-2-agathe-fr', name: 'Agathe', tone: 'friendly, natural' },
    { id: 'aura-2-hector-fr', name: 'Hector', tone: 'warm, patient' },
  ],
};

/** Natural voices for a BCP 47 language, default first; empty when there are none. */
export function naturalVoices(language: string): NaturalVoice[] {
  return BY_LANGUAGE[language] ?? BY_LANGUAGE[language.split('-')[0]] ?? [];
}
