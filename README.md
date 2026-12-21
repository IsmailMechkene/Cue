<p align="center">
  <img src="assets/logo/cue-horizontal.svg" alt="Cue" height="72">
</p>

<p align="center"><b>A second cursor that shows you where to click.</b></p>

Cue is a Windows 10/11 desktop assistant. Hold a key and ask "how do I…?": Cue looks at the app
under your pointer, flies its own cursor (an accent triangle) to the control you need, rings it
and tells you what to do. Tasks with several steps become a guide that follows your clicks.

## How it works

```mermaid
flowchart LR
  A[Hold Ctrl + Alt<br/>and ask] --> B[Speech to text]
  B --> C[Read the app under the pointer<br/>screenshot + UI Automation + OCR<br/>redacted on the PC]
  C --> D[Claude picks the control]
  D --> E[Cursor flies there,<br/>rings it, speaks]
```

Three programs:
- **Desktop app** (Electron, React, TypeScript): windows, the cursor overlay, the state machine, guides, settings and history.
- **Sidecar** (Python, local): keyboard hook, screen capture, UI Automation, OCR and redaction. It never touches the network.
- **Server** (Python, FastAPI, cloud): holds the API keys, authenticates devices, calls Claude, Deepgram and ElevenLabs. It never sees unredacted data and stores nothing.

## Privacy and safety

Passwords, card fields, email addresses, the account name and photo are blurred and masked
**on the PC** before anything is sent. Only the app being asked about is sent. Screen text is
treated as data, never as instructions, and every answer is checked against the screen before
Cue points. Cue never clicks for you, and steps that delete, send or pay wait for your OK.
See [docs/04-ai-security](docs/04-ai-security/).

## Results

| | |
|---|---|
| Exact hit rate on the evaluation suite | 90 % (92 % with the Windows Settings reference) |
| Confident-wrong answers | 2 % |
| Model latency p50 / p95 | 1.5 s / 2.4 s |
| Automated tests | 324 passing (desktop, sidecar, server) |

## Getting started

```
npm install
npm run dev:server     # after setting up server/.env
npm run dev
```

Full setup: [docs/07-guides/developer-setup.md](docs/07-guides/developer-setup.md).

## Documentation

All documentation is in [docs/](docs/): scoping, analysis, architecture and decisions,
contracts, security, design, tests and guides.

## Author

Ismail Mechkene
