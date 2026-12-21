# 003: A proxy server holds every key

**Status:** Accepted

## Context
Cue calls an AI model, a speech-to-text service and a text-to-speech service. Each needs a secret
API key.

## Options
1. Ship the keys in the installer: anyone can extract them.
2. Users bring their own keys: too much to ask of the target users.
3. **A small server** that holds the keys and that the app calls with a device token.

## Decision
Option 3: `server/` (FastAPI). The app registers once (`POST /v1/device`) and gets an
HMAC-signed device token. Every other route requires it. The server builds the prompt, calls the
model and validates the answer before the app sees it.

## Consequences
- No secret ships with the app; keys can be rotated without an update.
- Per-device rate limits are possible (see `04-ai-security/platform-security.md`).
- The server is a single point of failure, and it has to be deployed and paid for.
- The server can enforce prompt rules and output validation that a client couldn't be trusted with.
