# Platform security

## Server (`server/`)

### Authentication
- No user accounts. An install registers once with `POST /v1/device` and receives a token
  `<device id>.<issued at>.<signature>`, where the signature is HMAC-SHA256 with `TOKEN_SECRET`
  (`server/app/auth.py`).
- Every route except `/v1/device` and `/health` requires `Authorization: Bearer <token>`.
  The WebSocket takes `?token=` because Node's WebSocket client can't set headers.
- Signatures are compared in constant time (`hmac.compare_digest`).
- On `401` the app registers again once and retries.

### Abuse and cost limits
| Limit | Value | Where |
|---|---|---|
| Questions per device | 20 per minute (token bucket), `429` + `Retry-After` | `ratelimit.py` |
| Request body | 8 MB, `413` before the body is read | `main.py` middleware |
| Question / earlier turns | 2,000 characters; ≤ 4 turns | `ai/schema.py` |
| Elements per snapshot | ≤ 400 | `ai/schema.py` |
| Guide steps | ≤ 20 | `ai/schema.py` |
| Text to speak | 1–2,000 characters | `routes/speak.py` |
| One speech take | 30 s | `STT_MAX_SECONDS` |
| Model call | 30 s timeout | `AI_TIMEOUT_S` |

### Secrets
- All keys come from environment variables or `server/.env`, which is git-ignored.
  `server/.env.example` holds names and comments only.
- The Docker image never contains keys; they are passed at run time.
- Without `TOKEN_SECRET` the server uses a random one per start (with a warning), so tokens can't
  be forged even when it is forgotten; devices simply re-register.

### Logging and exposure
- Logs hold method, path, status and latency. Never bodies, tokens or query strings.
- Uvicorn's access log is off, because it would print the WebSocket token.
- `httpx` is limited to warnings, because it logs outgoing URLs.
- The OpenAPI schema and the docs pages are disabled (`docs_url=None`, `openapi_url=None`).
- Upstream errors reach the app as short codes (`upstream_auth`, `upstream_busy`…), never as
  provider messages or stack traces.

### Container
- `python:3.12-slim`, project installed without cache, runs as an unprivileged `cue` user.
- `--proxy-headers` for running behind a TLS-terminating proxy. TLS itself is the job of the host.

## Desktop app (`electron/`)

### Renderer isolation
- Every window: `contextIsolation: true`, `nodeIntegration: false`, the same preload script.
- The preload exposes one object, `window.cue`, with named functions only (no raw `ipcRenderer`).
- Renderers hold only view state; settings writes are validated in the main process against
  allowed values (`store.cjs`, `ENUMS`).
- Windows load only Cue's own bundle (`file://` in production, the Vite dev server in development).

### Permissions
- Media permission is granted only to the hidden audio window, only for audio
  (`audio.cjs`, `setPermissionRequestHandler`). Every other permission request is denied.
- The microphone stream is opened when the talk key goes down and closed when it comes up.

### Local helper (sidecar)
- Started by the app as a child process, speaking only over its own stdin/stdout: no port, no
  network.
- Its keyboard hook ignores injected key presses, so another program can't start Cue's microphone.
- The click watcher runs only while a guide is on screen, and the key events it sends during a
  guide never say which key was pressed.
- Paused (tray or island) means no talk or dictate events at all.
- Redaction runs here, before anything reaches Electron (`data-protection.md`).

### Updates and installer
- Updates through `electron-updater`, checked from Settings → Check now.
- The installer is not code-signed yet: Windows SmartScreen warns on first install, and the update
  signature can't be verified against a publisher certificate.

## Known gaps

| Gap | Risk | Plan |
|---|---|---|
| No code signing | SmartScreen warnings; updates not tied to a publisher | Buy a certificate before public release |
| No Content-Security-Policy | A renderer bug could load remote scripts | Add a strict CSP meta tag to `index.html` |
| No navigation lock (`will-navigate`, `setWindowOpenHandler`) | A renderer bug could navigate a window away | Deny navigation and new windows in `windows.cjs` |
| Device tokens don't expire | A leaked token works until the secret rotates | Check the issued-at field, add expiry |
| Rate limit is in memory | Resets on restart; doesn't work across several instances | Redis when scaling out |
| Free device tokens | One attacker can register many devices | Per-IP limit on `/v1/device` in production |
