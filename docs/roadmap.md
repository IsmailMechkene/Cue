# Roadmap: backend and logic

The UI is built (see `overview.md`). This is what's left to make Cue work end to end. Tick boxes as work lands, and add a short note only if a decision changed. Git already records the history.

## The core loop

```
hold Right Ctrl ─► record mic ─► release ─► speech-to-text ─┐
                   capture screen + UI tree under pointer ───┼─► AI: "where do I click?" ─► overlay flies to target
                                                             │                              + speaks / shows caption
                                       history + settings ◄──┘
```

The main process owns the cursor **state machine**: `idle → listening → thinking → speaking | pointing | not-found → idle`. Renderers only display the state they're sent.

## Decisions to make first

| # | Decision | Options | Leaning |
|---|---|---|---|
| D1 | How to find the target | screenshot only (vision model guesses pixels) · **Windows UI Automation** tree (exact element bounds) plus screenshot | UIA + screenshot. The model picks an element id, and coordinates are the fallback for apps without UIA (games, canvas apps) |
| D2 | Native helper | Node native addons · C# sidecar · **Python sidecar** talking JSON lines over stdio | Python sidecar (`uiautomation`, `mss`, `pynput`), packaged as `sidecar.exe` with PyInstaller. Keeps Electron free of native rebuilds |
| D3 | Talk-key hook | `globalShortcut` (no key-up, can't bind Right Ctrl alone) · `uiohook-napi` · sidecar low-level hook | Sidecar hook (`pynput`) |
| D4 | Speech-to-text | cloud streaming (Deepgram, Azure, OpenAI) · local whisper.cpp | **Deepgram** (decided). Local later as a privacy option |
| D5 | Text-to-speech | Chromium `speechSynthesis` (Windows voices) · cloud TTS **ElevenLabs** (decided; free plan, no card, ~20k characters a month on `eleven_flash_v2_5`), Windows voices as the offline fallback |
| D6 | AI provider and API key | ship a key (unsafe) · user brings their own key · **small proxy backend** that holds the key | Proxy (built). Runs Claude on **Amazon Bedrock** (`AI_PROVIDER=bedrock`, InvokeModel with inference-profile ids, eu-north-1); budget model Claude Haiku 4.5 (`eu.anthropic.claude-haiku-4-5-20251001-v1:0`), step up to Sonnet 5 / Opus 5.5 if evals miss. Mantle (`BEDROCK_API=mantle`) serves fewer models |
| D7 | Storage | JSON files in `userData` · SQLite (`better-sqlite3`) | JSON for settings; SQLite once history needs search |

## Python backend: file tree

There are two Python programs, kept separate on purpose. The **sidecar** runs on the user's PC and never touches the network. The **server** runs in the cloud and never sees anything unredacted. Electron's main process sits between them.

```
renderer ⇄ electron/main.cjs ─┬─ stdio JSON lines ─► sidecar.exe   (local: keys, mouse, screen, UIA, redaction)
                              └─ HTTPS / WebSocket ─► server       (cloud: AI, speech-to-text, auth, limits)
```

### Electron side (new files)
| File | Contains |
|---|---|
| `electron/sidecar.cjs` | `startSidecar()`: spawns `sidecar.exe` (or `python -m cue_sidecar` in dev) and restarts it with backoff if it crashes. `call(method, params)` → Promise, matched by request `id`, with a timeout. `on(event, fn)` for `talk_down`, `talk_up` and `click`. Logs stderr. Kills the sidecar on `before-quit` |
| `electron/api.cjs` | `ask({question, snapshot, turns})` → streams `say` chunks, then the final `Answer`. `openTranscribe()` → WebSocket; `send(chunk)`, `onPartial`, `onFinal`, `close()`. Device token in `store`, sent as `Authorization`. Server URL from env (dev) or a constant (prod) |
| `electron/state.cjs` | The single `state` value: `idle`, `listening`, `thinking`, `speaking`, `pointing`, `not-found` or `guide`. `transition(event, payload)`, which rejects invalid moves. Broadcasts `cursor:state` to the overlay and main window. Owns the ask pipeline: talk_up → transcribe → snapshot → ask → point/speak |
| `electron/store.cjs` | `settings.get/set/onChange` backed by `userData/settings.json`, with defaults and an atomic write (temp file + rename). `history.add/list/clear`, which skips writes when Keep history is off. `firstRunDone` flag |
| `electron/overlay.cjs` | `createOverlays()`: one transparent, click-through, `screen-saver` level window per display, rebuilt on `display-added/removed`. Pointer follow loop at about 60 Hz with the Settings offset. `pointAt(rect)` → sends the fly-to target to the overlay on that display. `toDip()` and `toPhysical()` helpers |

### `sidecar/`: local helper
```
sidecar/
  pyproject.toml   sidecar.spec
  cue_sidecar/  __main__.py  protocol.py  dispatcher.py  hotkey.py  mouse.py  displays.py
                foreground.py  uia.py  capture.py  redact.py  snapshot.py
  tests/        test_protocol.py  test_displays.py  test_redact.py
```
| File | Contains |
|---|---|
| `pyproject.toml` | Python 3.12. Deps: `uiautomation`, `mss`, `pillow`, `pynput`, `pydantic`. Dev: `pytest`, `pyinstaller`. Script entry `cue-sidecar = cue_sidecar.__main__:main` |
| `sidecar.spec` | PyInstaller one-file, console subsystem (a windowed build has no stdio; Electron hides the console), output `dist/sidecar.exe`. Electron's installer copies it into `resources/` |
| `__main__.py` | `main()`: calls `SetProcessDpiAwarenessContext(PER_MONITOR_AWARE_V2)` first, starts the hooks, then loops reading stdin lines → `dispatcher.handle` → stdout. Clean exit on EOF (Electron gone) |
| `protocol.py` | Pydantic models: `Request {id, method, params}`, `Response {id, result \| error}`, `Event {event, data}`. Payloads: `Rect`, `Element`, `Display`, `Snapshot`. `read_line()` and `write(msg)`: one JSON object per line, flushed, with writes locked across threads |
| `dispatcher.py` | `HANDLERS` maps `ping`, `snapshot`, `element_rect`, `set_hotkey`, `set_paused` → functions. `handle(req)` validates params and catches exceptions → `{id, error: {code, message}}`. Never crashes the loop |
| `hotkey.py` | `HotkeyListener` (pynput keyboard hook in its own thread). Watches only the configured key (default Right Ctrl). Hold mode emits `talk_down` and `talk_up`; Tap mode toggles. Debounces key repeat. Does nothing while paused. `set_key()`, `set_mode()`, `set_paused()` |
| `mouse.py` | `ClickListener` (polls `GetAsyncKeyState` on a thread; a low-level hook stalled every click on the system while the sidecar was busy). Emits `click {x, y, button}` in physical pixels, only while a guide is active (`enable()` / `disable()`) to keep overhead at zero otherwise |
| `displays.py` | `list_displays()` → `[Display {id, bounds, scale, primary}]`. `display_at(x, y)`. `to_physical(pt, display)` and `to_dip(pt, display)`. Pure functions, unit-tested at 100%, 150% and mixed DPI |
| `foreground.py` | `get_foreground()` → `{hwnd, pid, exe, title, app_name}`. `app_name` maps the exe to a friendly name (`EXCEL.EXE` → "Excel") from a small table, falling back to the window title |
| `uia.py` | `collect(hwnd, limit=300)` → `[Element {id, name, role, rect, enabled, is_password}]`. Walks the tree with a depth and time budget (about 300 ms) and keeps only visible, on-screen, interactive or labelled nodes. `id` is stable within one snapshot. `element_rect(id)` re-queries one element so pointing uses fresh bounds |
| `capture.py` | `grab(display)` → PIL image at native resolution (mss). `for_model(img, max_side=1568)` → PNG bytes plus `scale`, so model coordinates map back to physical pixels |
| `redact.py` | `sensitive_rects(elements)`: password fields, plus names matching card, CVV, IBAN or PIN. `apply(img, rects)` → Gaussian blur with padding. Redacted elements also lose their `name` |
| `snapshot.py` | `take(pointer)` → `Snapshot {app_name, display, image_png, scale, elements}`, running foreground → uia → capture → redact in that order. This is the only function whose output leaves the PC |
| `tests/test_protocol.py` | Round-trips every model through JSON; unknown method → error response |
| `tests/test_displays.py` | Coordinate mapping tables for single and mixed-DPI layouts, including negative-origin monitors |
| `tests/test_redact.py` | Fixture image + elements → sensitive areas blurred, names dropped, other pixels untouched |

### `server/`: cloud proxy
```
server/
  pyproject.toml  .env.example  Dockerfile
  app/    main.py  config.py  auth.py  ratelimit.py
          routes/  health.py  ask.py  transcribe.py
          ai/      schema.py  prompts.py  client.py  parse.py
          stt/     client.py
  tests/  test_schema.py  test_parse.py  test_ask.py
  evals/  cases/  run_evals.py
```
| File | Contains |
|---|---|
| `pyproject.toml` | Python 3.12. Deps: `fastapi`, `uvicorn[standard]`, `httpx`, `pydantic`, `pydantic-settings`, plus the AI and STT provider SDKs. Dev: `pytest`, `pytest-asyncio` |
| `.env.example` | `AI_API_KEY`, `AI_MODEL`, `STT_API_KEY`, `TOKEN_SECRET`, `RATE_LIMIT_PER_MIN`, `MAX_IMAGE_BYTES`. Names only, no values |
| `Dockerfile` | Slim Python image, installs the project, runs `uvicorn app.main:app --host 0.0.0.0` |
| `app/main.py` | `create_app()`: mounts the routers, adds the auth and rate-limit dependencies, and logs method, path, status and latency only (never bodies). Body size limit |
| `app/config.py` | `Settings(BaseSettings)` reading `.env`, plus a cached `get_settings()` |
| `app/auth.py` | `POST /v1/device` issues a signed device token (HMAC with `TOKEN_SECRET`). `require_device` dependency verifies it on every other route |
| `app/ratelimit.py` | In-memory token bucket per device id (swap for Redis when there's more than one instance). `limit` dependency → 429 with `Retry-After` |
| `app/routes/health.py` | `GET /health` → `{ok, version}` |
| `app/routes/ask.py` | `POST /v1/ask` with `AskRequest {question, snapshot, turns[]}`. Builds the prompt → `client.complete()` → `parse.answer()`. Streams the `say` text as server-sent events, then sends the final `Answer` event |
| `app/routes/transcribe.py` | `WS /v1/transcribe`: receives 16 kHz PCM chunks plus `{language}`, relays them to `stt.client`, and pushes back `{partial}` and `{final}` messages. Closes after final or a 30 s cap |
| `app/ai/schema.py` | `Target {element_id?, x?, y?}` (exactly one of the two forms). `Step {say, target}`. `Answer {say, target \| null, irreversible, steps[]}`. `AskRequest` and `Turn`. This is the shape the model must return |
| `app/ai/prompts.py` | `SYSTEM_PROMPT`: role, rules (prefer `element_id`, say one short sentence, set `irreversible` for delete/send/pay, use `null` when unsure, return JSON only). `build_messages(req)`: text element list, image and the last few turns |
| `app/ai/client.py` | `complete(messages) → str`, with a timeout, one retry on 5xx or overload, and a model id from config. The only file that knows the provider |
| `app/ai/parse.py` | `answer(raw) → Answer`: strips code fences, validates against the schema, checks `element_id` exists in the snapshot and x,y are inside the image. On any failure → `Answer(say="I couldn't find that", target=None)` |
| `app/stt/client.py` | `StreamingSTT`: `open(language)`, `send(chunk)`, async iterator of partial and final text. The only file that knows the STT provider |
| `tests/test_schema.py` | Valid and invalid `Answer` and `Target` cases |
| `tests/test_parse.py` | Fenced JSON, missing fields, unknown element id, out-of-bounds point → safe fallback |
| `tests/test_ask.py` | `TestClient` against `/v1/ask` with `client.complete` mocked, checking the event order |
| `evals/cases/` | `<name>.png` plus `<name>.json {question, elements, expected_rect}`, taken from real apps |
| `evals/run_evals.py` | Runs every case through `prompts` + `client` + `parse` and prints the hit rate (target point inside `expected_rect`) and p50/p95 latency. Run it before changing the prompt or model |

Rules: the server stores no screenshots or transcripts. `protocol.py` and `ai/schema.py` are the source of truth for payload shapes, and `electron/*.cjs` mirrors them in JSDoc.

## Phase 1: Foundations
- [x] `electron/` split into modules: `state.cjs` (cursor state machine), `ipc.cjs`, `store.cjs`. The ask flow lives in `pipeline.cjs` (+ `guide.cjs`), not `state.cjs`, so the state machine stays pure and unit-tested
- [x] Settings store in `app.getPath('userData')/settings.json`, loaded at start and exposed via preload `cue.settings.get/set/onChange`
- [x] Wire the Settings page to the store (replace its `useState`)
- [x] Open at login → `app.setLoginItemSettings`
- [x] Pause/Resume (popover + tray menu) → one `paused` flag in main; the hotkey is ignored while paused
- [x] Shared types for IPC payloads in `src/types.ts`

## Phase 2: Cursor overlay
- [x] One transparent, click-through, always-on-top (`screen-saver` level) overlay per display; handle display add/remove
- [x] Follow the real pointer (`screen.getCursorScreenPoint` at ~60 Hz, or hook mouse moves) with the Settings offset/position
- [x] DPI: convert between DIP and physical pixels per display (`scaleFactor`). Get this right before any targeting work
- [x] Main pushes state over IPC → overlay renders the existing `components/cursor/states`
- [x] Fly-to-point animation + `TargetRing` sized to the target rect; Reduce motion → fade

## Phase 3: Voice in
- [x] Global hold-to-talk on Right Ctrl (D3); "Tap to start" mode from Settings. Sidecar `hotkey.py`; a key pressed within 250 ms of the talk key counts as a shortcut and ends the press
- [x] Mic capture in a hidden renderer (`getUserMedia` + AudioWorklet); levels drive the Listening waveform
- [x] Speech-to-text (D4), streaming partial text into the caption. Deepgram live streaming (`nova-3`, falls back to `nova-2` for a language it refuses) behind `server/app/stt/client.py`
- [x] Typed questions (composer, popover) skip this step and use the same pipeline

## Phase 4: Seeing the screen
- [x] Sidecar `capture.py`: display under the pointer at native resolution, downscaled for the model; keep the scale so coordinates map back. Capture lives in the sidecar so redaction happens before the image leaves it. The overlay uses `setContentProtection` so Cue's own cursor isn't in the shot
- [x] Sidecar `uia.py`: UIA tree of the window under the pointer → compact list `{id, name, role, rect, enabled}`. Uses `comtypes` directly (cached `FindAll` on a COM worker), not the `uiautomation` package. Electron apps that don't expose accessibility return few elements; the model falls back to x,y
- [x] Foreground app name for the "Looking at …" chip and history
- [x] **Hide sensitive fields**: blur rects of password fields (UIA `IsPassword`) and known card fields before anything leaves the PC

## Phase 5: AI
- [x] Proxy backend (D6): auth, rate limits, forwards to the model, holds no screenshots. `server/`: HMAC device tokens, in-memory token bucket, Claude Opus 5.5 via the Anthropic SDK with server-side refusal fallbacks
- [x] Prompt: question + screenshot + UIA list + recent turns → strict JSON:
      `{ say, target: { elementId | x,y } | null, irreversible, steps? }`. Structured outputs fill a flat schema (`MODEL_SCHEMA`); `parse.py` resolves it against the snapshot
- [x] Validate the JSON; `target: null` → Not-found state with a grey bubble. Added optional `kind: "info"` for answers that need no pointing (`docs/protocol.md`)
- [x] Follow-ups use chat context ("And make it 1080p?")
- [ ] Latency budget: aim for under 2 s from key release to the cursor moving. Stream the `say` text while targeting runs. Streaming done (`say` comes first in the schema and is forwarded as it arrives); effort `low`. Measure with `evals/run_evals.py` once there are cases and an API key

## Phase 6: Voice out and chat
- [x] TTS (D5) with the voice, speed and language from Settings; captions on or off
- [x] Chat page: real messages and the thinking row; "Show me again" replays the last pointing
- [x] Recent chats in the sidebar and popover come from the store

## Phase 7: Guides (multi-step)
- [x] The model returns `steps[]`; the guide window shows `GuideStepBubble` at each target
- [x] Advance when the user clicks inside the target rect (mouse hook), then re-capture and re-target the next step. Re-targeting is a `/v1/ask` with `guide: {steps, index}`
- [x] `irreversible: true` → `ConfirmBanner` and wait for Continue
- [x] ~~Save finished guides → Guides page~~ (removed: guides run once, from the answer)

## Phase 8: History and privacy
- [x] History store (D7): question, answer, app, time; grouped Today / Earlier
- [x] Keep history off → nothing written; Clear history works
- [ ] Share anonymous usage: opt-in only, no screenshots or transcripts
- [x] Onboarding: real mic permission check, plus the Windows privacy setting for desktop-app mic access; first run only (flag in the store)

## Phase 9: Ship
- [ ] `electron-builder` NSIS installer, app icon, code signing. Installer and icon done (`npm run dist`); signing needs a certificate
- [x] Auto-update (`electron-updater`) behind Settings → Check now
- [ ] Crash and error reporting (opt-in). Needs an endpoint; decide alongside Share anonymous usage
- [x] Tests: Vitest for the state machine, coordinate mapping, SSE parsing and chat formatting. Playwright smoke test still open

## Risks
- **Targeting accuracy** decides whether the product is good or bad. Build a small eval set early: screenshots, questions and correct rects.
- **DPI and multi-monitor bugs** cause off-by-N pointing. Test at 100%, 150% and mixed-DPI setups.
- **Privacy**: screenshots leave the PC. Masking, the proxy holding no data, and clear onboarding copy are required, not optional.
