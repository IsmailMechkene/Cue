# Architecture overview

## Three programs

Cue is split into three programs with one rule: **the part that sees the screen never touches the
network, and the part on the network never sees anything unredacted.**

```mermaid
flowchart LR
  subgraph PC["User's PC"]
    R["Renderers (React)<br/>main window · island · overlays<br/>onboarding · audio"]
    M["Electron main process<br/>owns all state"]
    SC["Sidecar (Python)<br/>keyboard hook · clicks · capture<br/>UI Automation · OCR · redaction"]
    R <-- "IPC via preload<br/>(window.cue)" --> M
    M <-- "stdio JSON lines" --> SC
  end
  subgraph Cloud
    SV["Server (Python, FastAPI)<br/>device auth · rate limit<br/>prompt · validation"]
    AI["Claude<br/>(Claude API or Bedrock)"]
    STT[Deepgram]
    TTS[ElevenLabs]
    SV --> AI
    SV --> STT
    SV --> TTS
  end
  M <-- "HTTPS + SSE + WebSocket<br/>signed device token" --> SV
```

| Program | Runs | Language | Responsibility |
|---|---|---|---|
| **Electron app** | User's PC | JavaScript, TypeScript, React | Windows, cursor overlay, state machine, ask pipeline, guides, settings, history, audio |
| **Sidecar** | User's PC, child process of the app | Python 3.12, packaged as `sidecar.exe` | Everything that needs Win32: talk-key hook, click watcher, screen capture, UI Automation, OCR, redaction, typing dictated text |
| **Server** | Cloud (Docker) | Python 3.12, FastAPI | Holds the API keys, authenticates devices, rate-limits, builds the prompt, validates the answer, relays speech |

## Technology stack

| Layer | Technology |
|---|---|
| Desktop shell | Electron 45 |
| UI | React 19, TypeScript, Vite 8, plain CSS with design tokens |
| Desktop tests | Vitest |
| Packaging | electron-builder (NSIS installer), electron-updater |
| Sidecar | Python 3.12: `comtypes` (UI Automation), `mss` (capture), Pillow, `pynput` (keyboard hook), Pydantic, `winrt` (Windows OCR); PyInstaller |
| Server | Python 3.12: FastAPI, Uvicorn, Pydantic, httpx, Anthropic SDK (with its Bedrock client) |
| AI | Claude (Haiku 4.5 by default on Bedrock, eu-north-1; Opus 5.5 for demos) with structured output |
| Speech | Deepgram `nova-3` live streaming; ElevenLabs `eleven_flash_v2_5`; Windows voices as fallback |
| Server tests | pytest, pytest-asyncio |
| Deployment | Docker image (`server/Dockerfile`), non-root user |

## Electron main process

```mermaid
flowchart TB
  main[main.cjs<br/>windows, tray, pause, first run] --> ipc[ipc.cjs<br/>every IPC handler]
  main --> pipeline[pipeline.cjs<br/>the ask loop]
  pipeline --> state[state.cjs<br/>cursor state machine]
  pipeline --> guide[guide.cjs<br/>multi-step guides]
  pipeline --> sidecar[sidecar.cjs<br/>stdio client, restart with backoff]
  pipeline --> api[api.cjs<br/>HTTPS, SSE, WebSocket client]
  main --> overlay[overlay.cjs<br/>one window per display]
  main --> island[island.cjs<br/>top-centre island]
  main --> audio[audio.cjs<br/>hidden mic and voice window]
  main --> store[store.cjs<br/>settings, state, history JSON]
  main --> updater[updater.cjs]
```

Renderers hold only view state. Everything real (cursor state, chat, settings, pause) lives in
the main process and reaches them over IPC through `electron/preload.cjs`, which exposes one
`window.cue` object. Renderers have no Node access.

## Repository layout

```
electron/   main process modules (above) and the preload bridge
src/        React renderer: one bundle, App.tsx picks the surface from #/<route>
  windows/    main · island · onboarding · overlay · audio · guide
  components/ icons, UI primitives, cursor states
  styles/     tokens.css and global styles
sidecar/    local Python helper (cue_sidecar/) and its tests
server/     cloud Python server (app/), its tests and the evaluation suite (evals/)
tests/      Vitest unit tests for the main-process logic
assets/     logo masters and app icon
docs/       this documentation
```

## Key design choices

Each is recorded as an architecture decision in [`decisions/`](decisions/):

| ADR | Decision |
|---|---|
| [001](decisions/001-uia-plus-screenshot.md) | Find targets with UI Automation plus the screenshot, not vision alone |
| [002](decisions/002-python-sidecar.md) | A Python sidecar over stdio for all Win32 work |
| [003](decisions/003-proxy-server.md) | A proxy server holds every key; the app holds a device token |
| [004](decisions/004-speech-services.md) | Deepgram for speech-to-text, ElevenLabs for speech, Windows voices as fallback |
| [005](decisions/005-json-storage.md) | JSON files for settings and history |
| [006](decisions/006-claude-structured-output.md) | Claude with structured output and server-side validation |
| [007](decisions/007-send-only-the-app.md) | Send only the app's pixels, cropped to its windows |
| [008](decisions/008-local-ocr.md) | Windows' own OCR, locally, for unlabelled controls |
| [009](decisions/009-physical-pixels.md) | Physical pixels on the wire, DIPs only in Electron |
