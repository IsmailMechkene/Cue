<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo/cue-horizontal-white.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/logo/cue-horizontal-black.svg">
    <img src="assets/logo/cue-horizontal.svg" alt="Cue" height="72">
  </picture>
</p>

<p align="center"><b>A second cursor that shows you where to click.</b></p>

<p align="center">
  <img alt="Windows 10/11" src="https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4">
  <img alt="Electron" src="https://img.shields.io/badge/Electron-45-47848F">
  <img alt="React" src="https://img.shields.io/badge/React-19-61DAFB">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-7-3178C6">
  <img alt="Python" src="https://img.shields.io/badge/Python-3.12%2B-3776AB">
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-server-009688">
  <img alt="Tests" src="https://img.shields.io/badge/tests-324%20passing-2EA44F">
</p>

<p align="center">
  <a href="#what-it-does">What it does</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#privacy-and-safety">Privacy</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="docs/">Documentation</a>
</p>

<p align="center">
  <img src="assets/readme/hero.gif" alt="Cue answering &quot;How do I turn on dark mode?&quot;: its triangle flies to the Dark mode toggle and rings it" width="800">
</p>

---

Cue is a desktop assistant for Windows 10 and 11. Instead of reading a tutorial or searching a
forum, you point at an app, hold a key and ask *"how do I…?"*. Cue looks at the window under your
pointer, flies its own cursor (an accent triangle) to the control you need, rings it and tells you
what to do. Tasks with several steps become a guide that follows your clicks.

## What it does

| | |
|---|---|
| **Points, doesn't explain** | The answer is a place on the screen: the triangle lands on the button, menu or field to use. |
| **Voice or text** | Hold **Ctrl + Alt** and speak, or press **Ctrl twice** to type the question. |
| **Step-by-step guides** | Multi-click tasks show "Step 1 of N"; after each click Cue reads the new screen and points at the next control. |
| **Dictation anywhere** | Hold **Ctrl + Win** and speak: the words are typed wherever your text cursor is. |
| **Stays out of the way** | Lives in a small island at the top of the screen and in the tray; the main window holds chats, history and settings. |
| **Never acts for you** | Cue never clicks or types on your behalf. Steps that delete, send or pay wait for your OK. |

## How it works

```mermaid
flowchart LR
  A[Hold Ctrl + Alt<br/>and ask] --> B[Speech to text]
  B --> C[Read the app under the pointer<br/>screenshot + UI Automation + OCR<br/>redacted on the PC]
  C --> D[Claude picks the control]
  D --> E[Cursor flies there,<br/>rings it, speaks]
```

Cue is three programs:

| Program | Stack | Role |
|---|---|---|
| **Desktop app** | Electron, React 19, TypeScript, Vite | Windows, the cursor overlay, the state machine, guides, settings and history. |
| **Sidecar** | Python, local | Keyboard hook, screen capture, UI Automation, OCR and redaction. It never touches the network. |
| **Server** | Python, FastAPI, cloud | Holds the API keys, authenticates devices, calls Claude, Deepgram and ElevenLabs. It never sees unredacted data and stores nothing. |

The full architecture, with one record per design decision, is in
[docs/02-architecture](docs/02-architecture/overview.md). The messages between the three
programs are specified in [docs/03-contracts](docs/03-contracts/protocol.md).

## Privacy and safety

- **Redacted on the PC.** Passwords, card fields, email addresses, the account name and photo
  are blurred and masked before anything leaves the machine.
- **Only what you ask about.** Cue looks at the screen only when you ask, and sends only the app
  you're asking about.
- **Microphone on demand.** The mic is live only while the talk key is held.
- **No server-side storage.** History stays on your PC, and you can turn it off or clear it.
- **Prompt-injection aware.** Screen text is treated as data, never as instructions, and every
  answer is checked against the screen before Cue points.

Threat model, data protection and AI safety: [docs/04-ai-security](docs/04-ai-security/).

## Results

| Measure | Result |
|---|---|
| Exact hit rate on the evaluation suite | 90 % (92 % with the Windows Settings reference) |
| Confident-wrong answers | 2 % |
| Model latency p50 / p95 | 1.5 s / 2.4 s |
| Automated tests | 324 passing (desktop, sidecar, server) |

Method and per-case results: [docs/06-tests](docs/06-tests/).

## Getting started

**Requirements:** Windows 10 or 11, Node.js 20+, Python 3.12+, Git.

```powershell
git clone https://github.com/Projet-Nouvelle-Tech-2026/Cue.git
cd Cue
npm install

# Sidecar (local helper; the app starts it on its own)
cd sidecar; python -m venv .venv; .venv\Scripts\pip install -e .[dev]; cd ..

# Server
cd server; python -m venv .venv; .venv\Scripts\pip install -e .[dev]; copy .env.example .env; cd ..
```

Fill in `server\.env` (Claude through the API or Bedrock, plus optional Deepgram and ElevenLabs
keys; every variable is explained in `.env.example`), then run:

```powershell
npm run dev:server     # terminal 1: server on http://127.0.0.1:8000
npm run dev            # terminal 2: Vite + Electron
```

Full walkthrough and troubleshooting: [docs/07-guides/developer-setup.md](docs/07-guides/developer-setup.md).

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Vite + Electron, the full app |
| `npm run dev:gallery` | Every surface on mock data, for design work |
| `npm run dev:island` · `dev:onboarding` · `dev:overlay` | One surface on its own |
| `npm run dev:server` | The server on port 8000 |
| `npm test` | Desktop unit tests (Vitest) |
| `npm run test:sidecar` · `test:server` | Python tests (pytest) |
| `npm run build` | Type-check and production build |
| `npm run dist` | Windows installer in `release/` |

## Project layout

```
electron/   main process: windows, tray, island, cursor state machine, ask pipeline, updater
src/        React renderers: main window, island, onboarding, cursor overlay, gallery
sidecar/    local Python helper: keyboard hook, capture, UI Automation, OCR, redaction
server/     FastAPI server: auth, Claude, speech to text, text to speech
tests/      desktop unit tests
motion/     motion graphics (Remotion): the README hero, rendered with npm run render:hero-gif
docs/       scoping, analysis, architecture, contracts, security, design, tests, guides
assets/     logo and app icons
```

## Documentation

| | |
|---|---|
| [Scoping](docs/00-scoping/) | Project charter and requirements |
| [Analysis](docs/01-analysis/) | Use cases, sequence diagrams, cursor state machine |
| [Architecture](docs/02-architecture/) | Overview and decision records |
| [Contracts](docs/03-contracts/) | Sidecar, server and renderer protocol |
| [Security](docs/04-ai-security/) | Threat model, data protection, AI safety, platform hardening |
| [Design](docs/05-design/) | Principles, design system, logo, screens |
| [Tests](docs/06-tests/) | Test strategy and targeting evaluation |
| [Guides](docs/07-guides/) | Developer setup, deployment, user guide |

## Team

- [Ismail Mechkene](https://github.com/IsmailMechkene)
- [Ghazi Meddeb](https://github.com/Ghaziiw)
- [Mohamed El Habib El Fekih](https://github.com/Mohamed-El-Habib-El-Fekih)
- [Skander Boughnimi](https://github.com/Sakamata0)
