# Developer setup

## Requirements

- Windows 10 or 11
- Node.js 20 or later
- Python 3.12 or later
- Git

## 1. Desktop app

```
git clone https://github.com/IsmailMechkene/Cue.git
cd Cue
npm install
```

If Electron reports that it "failed to install correctly", run `npx install-electron --no`.

## 2. Sidecar (local helper)

```
cd sidecar
python -m venv .venv
.venv\Scripts\pip install -e .[dev]
cd ..
```

The app starts it on its own (`sidecar\.venv\Scripts\python.exe -m cue_sidecar`).

## 3. Server

```
cd server
python -m venv .venv
.venv\Scripts\pip install -e .[dev]
copy .env.example .env
```

Fill in `server\.env` (every variable is explained in `.env.example`):

| Variable | Needed for |
|---|---|
| `AI_PROVIDER`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AI_MODEL` | Answers (Bedrock) |
| or `AI_PROVIDER=anthropic`, `ANTHROPIC_API_KEY` | Answers (Claude API) |
| `TOKEN_SECRET` | Stable device tokens (any long random string) |
| `DEEPGRAM_API_KEY` | Voice questions and dictation (typed questions work without it) |
| `ELEVENLABS_API_KEY` | Natural voices (Windows voices are used without it) |

`.env` is git-ignored. Never commit keys.

## 4. Run

```
npm run dev:server      # terminal 1: server on http://127.0.0.1:8000
npm run dev             # terminal 2: Vite + Electron
```

Other entry points: `npm run dev:gallery` (every surface on mock data), `dev:island`,
`dev:onboarding`, `dev:overlay` (one surface alone).

Environment variables for development:

| Variable | Effect |
|---|---|
| `CUE_SERVER_URL` | Server address (default `http://127.0.0.1:8000`) |
| `CUE_PYTHON` | Python interpreter for the sidecar |
| `CUE_SIDECAR_CMD` | Run another sidecar (a fake for testing) |
| `CUE_USER_DATA` | Separate settings and history folder for test runs |

From a VS Code terminal, unset `ELECTRON_RUN_AS_NODE` before launching Electron by hand.

## 5. Test

```
npm test                # desktop unit tests (Vitest)
npm run test:sidecar    # sidecar (pytest)
npm run test:server     # server (pytest)
npm run build           # type-check and production build
```

Targeting evaluation (calls the real model, costs money): see `docs/06-tests/evaluation.md`.

## Conventions

- One component per file; one plain CSS file per feature folder, BEM-style classes.
- Colours, shadows and radii come from `src/styles/tokens.css`.
- Renderers talk to the main process only through `window.cue` (`electron/preload.cjs`).
- A change to a sidecar method or server field starts with `docs/03-contracts/protocol.md`.
- Small commits with specific messages.
