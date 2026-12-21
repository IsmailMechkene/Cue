# Security and AI safety

Cue looks at the user's screen and sends part of it to an AI model in the cloud. That makes
privacy and AI safety core requirements, not extras. This folder describes what is protected,
against what, and how.

| Document | Covers |
|---|---|
| [threat-model.md](threat-model.md) | Assets, trust boundaries, threats and the control for each |
| [data-protection.md](data-protection.md) | What leaves the PC, local redaction, what is stored where |
| [ai-safety.md](ai-safety.md) | Prompt injection, output validation, confirmation of irreversible steps |
| [platform-security.md](platform-security.md) | Server authentication, rate limiting, secrets, logging, Electron hardening |

## Summary of security features

| Feature | Where |
|---|---|
| Passwords, card, bank and one-time-code fields blurred and their names removed, **before** the image leaves the PC | `sidecar/cue_sidecar/redact.py` |
| Email addresses, the account name and the account photo blurred and masked as `[private]` (in element names, help text and OCR text) | `redact.py` |
| Only the app being asked about is sent; other windows are filled grey | `sidecar/cue_sidecar/snapshot.py` |
| Cue's own cursor and windows are kept out of screenshots | `electron/overlay.cjs` |
| The local helper has no network access; the server never sees unredacted data | architecture, ADR 002 / 003 |
| No API key in the app; HMAC-signed device tokens | `server/app/auth.py` |
| Per-device rate limit, request size limit, field length limits | `server/app/ratelimit.py`, `main.py`, `ai/schema.py` |
| The server stores no screenshots, questions or transcripts; logs hold no bodies or tokens | `server/app/main.py`, `Dockerfile` |
| Screen text treated as data, never as instructions (prompt injection) | `server/app/ai/prompts.py` |
| Every model answer validated against the snapshot before the app sees it | `server/app/ai/parse.py` |
| Cue never clicks or types for the user; it only shows | product rule |
| Irreversible steps (delete, send, pay, publish) need the user's Continue | `electron/guide.cjs` |
| Microphone only for Cue's audio window, audio only, open only while the talk key is held | `electron/audio.cjs` |
| Renderers isolated: `contextIsolation`, no Node integration, one narrow preload bridge | `electron/windows.cjs`, `preload.cjs` |
| Synthetic key presses from other programs ignored by the talk-key hook | `sidecar/cue_sidecar/hotkey.py` |
| History optional, local only, clearable | `electron/store.cjs` |
