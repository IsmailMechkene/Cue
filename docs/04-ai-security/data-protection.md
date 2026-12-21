# Data protection

## What leaves the PC

| Data | When | Sent to | Stored by Cue? |
|---|---|---|---|
| Redacted screenshot of the app (PNG, longest side ≤ 1568 px) | Each question and guide step | Cue server → Claude | No |
| Element list (≤ 300 controls: role, name, box, state) | Same | Cue server → Claude | No |
| The question and up to 4 earlier turns of the same chat | Same | Cue server → Claude | No |
| Pointer position | Spoken questions only | Cue server → Claude | No |
| Microphone audio | Only while the talk or dictate key is held (30 s cap) | Cue server → Deepgram | No |
| Text to speak | Each answer, when a natural voice is chosen | Cue server → ElevenLabs | No |
| App version and platform | Once, to register | Cue server | No (only inside the signed token) |

Nothing else leaves the PC. There is no analytics or crash reporting; Settings → Share usage is
off by default and sends nothing yet.

## Local redaction (`sidecar/cue_sidecar/redact.py`)

Runs inside the sidecar, before the snapshot is handed to Electron. On by default (Settings →
Privacy → Hide sensitive fields).

**Sensitive fields**, blurred in the image with padding, name and help text removed:
- every UI Automation password field (`IsPassword`)
- inputs labelled like card number, CVV/CVC, expiry, IBAN/BIC/SWIFT, account or routing number,
  SSN, PIN, one-time or verification code, password (English, French and German labels)

**Account details**, blurred in the image and replaced by `[private]` in text:
- any element showing an email address
- the name shown right above an email address (who is signed in), and every other place that
  name appears, matched as a whole word
- the picture right beside them (the account photo)

The same masking runs on text read by OCR (role `OcrText`), which is often the only trace of a
name in apps with poor accessibility. The prompt tells the model that `[private]` marks hidden
details and never to guess them.

## Only the app

With Settings → Privacy → Share only the app (on by default), every pixel whose topmost window is
not the app (or the taskbar) is filled grey, parts of the app covered by other windows are
redrawn from the app itself, and the image is cropped to the app's windows. Cue's own overlay
windows are blanked for the instant of the capture and use content protection, so they never
appear in a screenshot.

## Stored on the PC

All in Electron's `userData` folder, plain JSON, readable only by the user's Windows account:

| File | Content | User control |
|---|---|---|
| `settings.json` | Preferences | Settings page |
| `state.json` | First run done, device token | — |
| `history.json` | Question, answer, app name, time (≤ 500 entries) | Keep history off → nothing written; Clear history |

No screenshot or audio is ever written to disk by the app.

## Stored on the server

Nothing. The server has no database. It keeps an in-memory rate-limit counter per device id and
a 10-minute in-memory cache of the voice list. Logs contain method, path, status code and latency.
Request bodies, tokens and query strings are never logged.

## Third parties

| Provider | Receives | Region |
|---|---|---|
| Anthropic Claude via Amazon Bedrock | Redacted snapshot, question | eu-north-1 (EU inference profile) |
| Deepgram | Audio while talking | Provider default |
| ElevenLabs | Answer text | Provider default |

Bedrock does not use inputs to train models. Using an `eu.*` inference profile keeps model
requests inside the EU.

## Evaluation data

Evaluation cases are recordings of a real desktop. They stay on the recording machine
(`server/evals/cases/` is git-ignored), and `CUE_EVAL_PRIVATE` masks extra strings in recorded cases.
