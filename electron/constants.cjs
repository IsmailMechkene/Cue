// Values the main process shares with the renderer's src/constants/settings.ts.
// Keep the two in step.

/** speechSynthesis rate per Settings → Speaking speed. */
const SPEECH_RATES = { slower: 0.85, normal: 1, faster: 1.2 };

module.exports = { SPEECH_RATES };
