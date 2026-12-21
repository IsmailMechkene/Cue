# Contracts

Cue's programs talk over three interfaces. Each has one written contract and one place in the code
that is the source of truth for its shapes.

| Interface | Between | Transport | Contract | Source of truth |
|---|---|---|---|---|
| Sidecar protocol | Electron main ⇄ sidecar | JSON lines over stdin/stdout | [protocol.md §1](protocol.md#1-sidecar-sidecar-client-electronsidecarcjs) | `sidecar/cue_sidecar/protocol.py` (Pydantic) |
| Server API | Electron main ⇄ server | HTTPS, server-sent events, WebSocket | [protocol.md §2](protocol.md#2-server-server-client-electronapicjs) | `server/app/ai/schema.py` (Pydantic) |
| Renderer bridge | renderers ⇄ Electron main | Electron IPC through `preload.cjs` | below | `src/electron.d.ts` (TypeScript) |

## Server API at a glance

| Method | Path | Auth | Purpose |
|---|---|---|---|
| `POST` | `/v1/device` | none | Register an install, get a signed device token |
| `POST` | `/v1/ask` | token, rate-limited | Question + snapshot → streamed answer (SSE) |
| `POST` | `/v1/refine` | token, rate-limited | Second look at a close-up for a point answer |
| `WS` | `/v1/transcribe?token=…` | token | Live speech-to-text |
| `POST` | `/v1/speak` | token | Streamed natural speech |
| `GET` | `/v1/voices` | token | Voices on offer |
| `GET` | `/health` | none | Liveness |

## Renderer bridge (`window.cue`)

Renderers run with `contextIsolation: true` and `nodeIntegration: false`. The preload script
exposes one object, `window.cue`, grouped by area. Calls either send a command, ask for a value
(`invoke`) or subscribe to pushes from the main process.

| Namespace | Main calls |
|---|---|
| `window` | `minimize`, `toggleMaximize`, `close`, `onMaximizedChange` |
| `app` | `openMain`, `getVersion`, `getPaused`, `setPaused`, `onPausedChange` |
| `settings` | `get`, `set(patch)`, `onChange`, `voices`, `previewVoice` |
| `history` | `list`, `clear`, `onChange` |
| `chat` | `get`, `onChange`, `ask(question)`, `talk`, `newChat`, `open(chatId)`, `replay` |
| `cursor` | `get`, `onState`, `onLevel` |
| `overlay` | `onInit`, `onCapture`, `captureReady`, `onPointer`, `setHitRect`, `onMorph` |
| `guide` | `action(kind)` (continue, cancel…) |
| `audio` | `onCommand`, `chunk(pcm)`, `level`, `event` |
| `theme`, `updates`, `onboarding`, `island` | appearance, update status and install, first-run steps, island panel |

Settings patches are validated in the main process against the allowed values
(`electron/store.cjs`); an unknown key or value is ignored.
