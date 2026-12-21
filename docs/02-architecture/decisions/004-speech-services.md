# 004: Speech services

**Status:** Accepted

## Context
Voice is the main way to ask. Transcription has to be live (words appear while talking) and the
answer has to be spoken quickly.

## Decision
- **Speech-to-text: Deepgram** live streaming (`nova-3`, falling back to `nova-2` for languages
  it refuses), relayed by the server over a WebSocket. Local Whisper (whisper.cpp) was considered and
  is kept as a later privacy option.
- **Text-to-speech: ElevenLabs** `eleven_flash_v2_5` (lowest latency, 32 languages, free plan of
  about 20,000 characters a month), streamed as PCM by the server.
- **Fallback: Windows voices** (`speechSynthesis`), used offline, when the server has no key, or
  for 60 s after an error.

## Consequences
- Audio leaves the PC only while the talk key is held, and only to Deepgram through the server.
- Cue still speaks with no network or quota left.
