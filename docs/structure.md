# Project structure

```
electron/
  main.cjs          app entry: single-instance lock, first run (onboarding), main window + tray switching (sendToTray/removeTray/showWhenPainted), Pause flag, settings side effects (theme, login item), startCore() = overlays + audio + sidecar + talk key + updater
  ipc.cjs           every ipcMain handler (window, theme, settings, history, pause, cursor, chat, onboarding, updates, island) + broadcast()
  preload.cjs       window.cue bridge (see src/electron.d.ts) + re-show handshake (window:will-show → window:painted, html.no-hover) + mac-style open/close classes
  windows.cjs       per-route BrowserWindow presets and buildWindow(name, overrides): preload, route loading, throttling
  tray.cjs          createTray: left click → onClick (island panel, pinned), right-click menu (Open / Pause / Quit)
  store.cjs         userData JSON: settings (validated, defaults), state (firstRunDone, deviceToken), history (cap 500, off = no writes); debounced atomic writes
  state.cjs         pure cursor state machine: TRANSITIONS table, to / patch / reset, seq per snapshot
  pipeline.cjs      the ask loop: talk_down/up → mic + transcribe + snapshot → api.ask → point / speak / not found; dictation (dictate_down/up → mic + transcribe → sidecar type_text); quiet cancel; 30 s recording cap; chat threads and follow-up context; replay
  stepMatch.cjs     pure: finds a guide step's control on a fresh snapshot by its label, before the server answers (unit-tested)
  guide.cjs         multi-step guides: show step (ring at once when the label matches one control, spoken while looking, a second look after 1 s if the first finds nothing), look again on fresh snapshots (ready / done → skip / off_track → re-plan, max 2), re-check after off-target clicks and 15 s idle, click-to-advance, confirm irreversible
  hotkey.cjs        sidecar talk_* / dictate_* → pipeline, prompt → island Ask box; pushes set_hotkey / set_paused; Ctrl+Shift+Space fallback while the sidecar is missing
  sidecar.cjs       stdio JSON-lines client for sidecar/: spawn (dev venv / packaged exe / CUE_SIDECAR_CMD), call(method) with timeouts, events, restart backoff
  api.cjs           server client: device token, /v1/ask (SSE or JSON), /v1/transcribe WebSocket
  audio.cjs         hidden audio window: mic start/stop, PCM chunks + levels, speak with Settings voice, testMic for onboarding, mic permission for that window only
  overlay.cjs       one cursor overlay per display, rebuilt on display changes; ~60 Hz pointer poll, shared with companions (onPointer; the island); re-claims the top every 400 ms for overlays then companions (addCompanion), so one place owns the z-order; click-through without forward (no system mouse hook); takes clicks only while the pointer is inside the guide bubble rect the page reports (setHitRect, isOverBubble); hideForCapture (overlays and companions show a blank frame while the sidecar grabs the screen)
  morph.cjs         main window ⇄ island morph: start (shape over the leaving surface) → go (fly) → clear, drawn by the overlay of that display; null when it can't be (paused)
  island.cjs        top-centre island window (hidden via setSuppressed while the main window is open; anchorRect = notch or open panel in screen DIPs): placed on the pointer's display before first show; the overlays' pointer poll → hover (islandModel) + hit test of the page's rects (setIgnoreMouseEvents, no forward; the triangle hides over the panel); pinned (text boxes, dropdowns, tray) = focusable, unpinning hands focus back (hide + showInactive at opacity 0 until island:painted); a companion of the overlays (z-order, captures)
  islandModel.cjs   pure open/closed logic: rest-to-open (250 ms), grace-to-close (180 ms), pin / unpin / dismiss, busy (listening, thinking) closes it and blocks hover (unit-tested)
  coords.cjs        physical px ⇄ DIP via Electron's screen API (re-exports geometry)
  geometry.cjs      pure: screenshot point → physical rect, hit test, topCentre (island placement), inside (unit-tested)
  sse.cjs           pure: text/event-stream parser (unit-tested)
  updater.cjs       electron-updater from GitHub Releases, packaged builds only
  constants.cjs     values shared with src/constants/settings.ts (speech rates)
assets/icons/       icon.png (512), icon.ico (window/app), tray.png + @1.5x/@2x (generated)
assets/logo/        logo masters: symbol (accent/black/white/small cut), app icon, horizontal + stacked lockups (see docs/logo.md)
scripts/generate-icons.py  the logo geometry; writes assets/logo symbol + app-icon SVGs and assets/icons (Pillow), prints the paths for brand.ts
index.html          Vite entry, mounts #root
vite.config.ts      base './' so dist works over file://; dev server on 5173
src/
  main.tsx          imports fonts + styles, sets body[data-route], renders <App route>
  App.tsx           hash router: main | island | onboarding | overlay | audio | gallery
  electron.d.ts     typings for window.cue (undefined outside Electron)
  hooks/            useWindowMaximized, useAppTheme (Light/Dark/Auto, persisted), useSettings, usePaused, useHistory, useChat, useUpdates, useVoices (Windows voices), useNaturalVoices (the server's voices)
  lib/voiceMoods.ts pure: groups natural voices by mood (warm, bright, calm, deep, clear) from their tone words (unit-tested)
  lib/format.ts     pure view helpers: shortTime, dayLabel, groupHistory, filterHistory, historyApps, recentChats, chatGroups, chatMessages (unit-tested)
  types.ts          view types (PageId, NavItem, Message, …) + IPC payloads (Settings, HistoryEntry, StoredGuide, CursorSnapshot, Answer, ChatThread, UpdateStatus)
  constants/brand.ts  ACCENT, TRIANGLE_PATH, LOGO_PATHS (generated), ICON_PATHS (stroke icon `d` strings)
  constants/settings.ts  DEFAULT_SETTINGS (mirror of store.cjs), talk key labels, speech rates, languages, cursor positions
  data/             mock content for the gallery (and the browser fallback)
    navigation.ts   sidebar nav items
    chat.ts         RECENT_CHATS, SAMPLE_MESSAGES, SUGGESTIONS (mock), TRY_ASKING (live new chat)
    history.ts      HISTORY groups
    guides.ts       DEMO_TOOLS, DEMO_GUIDE_STEPS (gallery guide-mode demo)
  styles/
    index.css       imports the four below
    tokens.css      colour/shadow variables, light + dark (OS or [data-theme])
    global.css      reset, body, .btn-primary/.btn-round/.btn-icon, .stage-bg, .section-label, drag regions
    animations.css  cue* keyframes + .anim-* helpers (durations ÷ --speed)
    island-theme.css  the island look shared with the main window: .island-theme token re-pointing, dot-grid surface, round / pill buttons, tooltips, talk pill, text box, icon tiles, settings cards
  components/
    icons/          CueTriangle (solid | outline-tracing), CueLogo, Icon + SearchIcon/MicIcon/WarningIcon, MousePointer
    ui/             WindowControls (Cue-styled – ☐ ✕, `decorative` for mocks), Toggle, Segmented, Misc.tsx (Kbd, StatusDot, Chip, TargetRing, Waveform)
    cursor/
      parts.tsx       CursorStage (280×200 canvas), Place, CueBubble, MockButton
      states/*.tsx    Idle, Listening, Thinking, Speaking, Pointing, NotFound, ReducedMotion
      cursorStates.ts CURSOR_STATES registry {id, name, description, Demo}
  windows/          one folder per real app surface
    main/           MainWindow (shell, `standalone` prop), Sidebar (new chat, chats by day, pages, status card), Header (title + meta), AppChip
      pages/chat/       ChatPage (owns the draft), EmptyChat (intro, shortcuts on one line, examples until the first question), CursorDoodle + doodles.ts + brush.ts (the easter egg: guide shapes, hand-drawn brush stroke), MessageList (follows new messages), MessageBubble (Show me again, Copy), Composer (card: box + talk pill + hint + send)
      pages/            HistoryPage: search, app filter, day groups (+ pages.css)
      pages/settings/   SettingsPage (`section` shows one group; SETTINGS_SECTIONS, SETTINGS_ICONS), SettingsRow (SettingsGroup with optional icon tile, Row/Select/Button), VoicePicker (Voice tab: voice cards grouped by mood, then Windows voices; picking plays a sample)
    island/         IslandWindow (route: model + cursor state → layout, reports rects, Escape, pin on click, Clear chip timer), IslandShell (notch/live card sized to its measured content + panel), StatusContent (live card: indicator, your words / "Looking at …" / the answer / guide step + progress), IslandPanel (header, panes kept mounted), TabStrip, AskTab (recent exchanges, suggestions, talk + text box), SettingsPanel (sidebar + one SettingsPage section), ChipRow (Show me again, Clear), islandView.ts (pure: sizes, statusFor, tail, layoutFor, islandRects, offersClear; unit-tested), island.css
    guide/          GuideStepBubble (Step n of N, hint line, "looking…", Next/Stop), ConfirmBanner (irreversible-step warning)
    onboarding/     Onboarding (stepper window, first run only, sound toggle), steps/Welcome|Permissions (real mic check)|TryIt (first real question), DemoScene (looping welcome animation), TalkKeyCaps, Celebration, SoundToggle, sounds.ts (Web Audio effects), onboardingContext.ts (sound/reduced-motion context, useSfx, useNarration)
    overlay/        CursorOverlay (one per display: cursor beside the pointer, at the target, or parked during a guide), Placed + placement.ts (bubbles flip/clamp to stay on screen and off the target), glide.ts (pure spring motion) + useGlide (moves the triangle per frame, reports when a flight lands so bubbles wait for it), HitArea (reports the guide bubble's rect so main can make just that spot clickable), MorphLayer (the shape that flies between the main window and the island), DwellRing (Cue's cursor while resting on the island: a ring that fills, then the panel opens)
    audio/          AudioWorker (hidden: mic via AudioWorklet → PCM16 chunks; speech: streamed natural voice or speechSynthesis), pcmWorklet (worklet source), pcmPlayer (plays streamed PCM16 gaplessly), sfx.ts (interface sounds synthesised with Web Audio: island-open)
  gallery/          design overview page (route #/gallery); not part of the shipped app
    Gallery.tsx     header nav + sections
    sections/       Hero, CursorStates, MainWindow, Guide, FirstRun, SectionHeading
    mocks/          CutlineMock (hero editor), SheetMock (guide demo)
```

```
sidecar/            Python 3.12+ local helper, spawned by electron/sidecar.cjs (setup: see README section below)
  pyproject.toml    deps (comtypes, mss, pillow, pynput, pydantic); dev extra: pytest, pyinstaller
  cue_sidecar/
    __main__.py     entry: DPI awareness, Sidecar class (owns hooks, registers methods), stdin loop, exits on EOF
    protocol.py     source of truth for payload shapes (Rect, Element, Display, Snapshot, *Params), Writer (locked JSON lines)
    dispatcher.py   method → (params model, handler); validation and error replies, never raises into the loop
    hotkey.py       pure state machines TalkKey (one key, hold/tap), Chord (Ctrl + Alt talk, Ctrl + Win dictate: hold delay, cancel on another key), DoubleTap (Ctrl twice) + HotkeyListener (one low-level keyboard hook, timers for chords, swallows Caps Lock)
    sendkeys.py     SendInput: type_text (Unicode, after modifiers are up), send_mask (0xE8: no Start menu / menu bar on release), foreground_window, focus_window
    mouse.py        ClickListener: polls the mouse buttons (no hook) only while watch_clicks is on
    displays.py     monitors in physical px + DPI scale; display_at (nearest when between screens)
    foreground.py   window_at: topmost non-Cue window under the pointer; friendly_name (exe table, title, FileDescription)
    uia.py          select (pure: filter, dedupe, rank, ids) + UiaClient (COM worker thread, time budgets, collect_raw / keep, element_rect re-query)
    capture.py      grab (mss), for_model (≤ 1568 px, exact scale), png_bytes, print_window (PrintWindow, full content)
    compose.py      only the app: visible_mask (painter's algorithm over the window stack), compose (grey rest, fill covered parts)
    ocr.py          Windows OCR (Windows.Media.Ocr, Win 10 + 11): Reader (lazy engine, user's languages then English, ×2 upscale) + segments / merge (pure: words → labels, which join the element list)
    redact.py       is_sensitive (passwords, card/CVV/IBAN/PIN/OTP labels, FR/DE too), blur + drop names; account details (email addresses, the name right above one, repeats of it, the photo beside them): blur + "[private]" in names
    snapshot.py     Snapshotter.gather (live: window → UIA ∥ (capture → only the app → OCR) → Capture) + build (pure: Capture → element list + OcrText labels, downscale, redact → Snapshot; evals replay it); zoom (full-res close-up); a crop still lists the taskbar's Start button
    cases.py        eval cases: a Capture saved redacted (no window title, no exe path) and loaded back
  entry.py          PyInstaller entry; sidecar.spec builds dist/sidecar.exe (`npm run build:sidecar`)
  tests/            pytest (`npm run test:sidecar`)
```
```
server/             Python 3.12+ cloud proxy (FastAPI); Electron reaches it at CUE_SERVER_URL (default :8000)
  pyproject.toml    deps (fastapi, uvicorn, anthropic, pydantic-settings); .env.example lists every setting
  Dockerfile        slim image running uvicorn; settings from the environment only
  app/
    main.py         create_app(): routers, body-size limit, logs method/path/status/latency only
    config.py       Settings (AI_MODEL, AI_EFFORT, AI_FALLBACKS, TOKEN_SECRET, RATE_LIMIT_PER_MIN, …)
    auth.py         POST /v1/device; HMAC device tokens; require_device dependency
    ratelimit.py    per-device token bucket; `limit` dependency → 429 + Retry-After
    routes/         health.py (GET /health), ask.py (POST /v1/ask: SSE say deltas → answer, or plain JSON), refine.py (POST /v1/refine),
                    transcribe.py (WS /v1/transcribe: audio → provider, partials back, one final; 30 s cap), speak.py (POST /v1/speak: text → streamed PCM; GET /v1/voices)
    stt/client.py   the only file that knows the STT provider: Transcript (pure) + DeepgramSTT session
    tts/client.py   the only file that knows the TTS provider: ElevenLabs (eleven_flash_v2_5) over REST, streamed PCM16; lists the account's voices (cached 10 min), no hard-coded ids
    ai/
      schema.py     source of truth for AskRequest / Answer / Target, plus MODEL_SCHEMA (what the model fills)
      prompts.py    SYSTEM_PROMPT; build_messages (turns, screenshot, element list in image px, guide re-targeting, Windows Settings reference)
      windows_settings.py  pure: common Windows settings with exact Windows 10 / 11 labels; picks the rows a question names and writes ready-made steps
      client.py     the only file that knows the AI provider: Claude API or Bedrock (Mantle), structured outputs, typed errors
      parse.py      answer(): validate and resolve targets against the snapshot; SayStream: say out of partial JSON
  tests/            pytest (`npm run test:server`), provider mocked
  evals/            capture_case.py (sidecar venv: records a raw case in two phases, snapshot then hover the answer), record_suite.py (sidecar venv: records the standard 30-case suite hands-free in clean app windows; --probe lists what UIA sees), build_inputs.py (sidecar venv: case → model input for a variant via snapshot.build), run_evals.py (builds, calls the model, reports hit / wrong / missed / abstentions, wrong-window, latency, text and image tokens), cases/<name>/{case.json, screen.png}
```
Server setup (once): `cd server && python -m venv .venv && .venv/Scripts/python -m pip install -e ".[dev]"`, copy `.env.example` to `.env` and fill in the AI provider (Bedrock: `AI_PROVIDER=bedrock`, `AWS_REGION`, AWS credentials) `DEEPGRAM_API_KEY` (speech-to-text) and `ELEVENLABS_API_KEY` (voice). Then `npm run dev:server` next to `npm run dev`.

Sidecar setup (once): `cd sidecar && python -m venv .venv && .venv/Scripts/python -m pip install -e ".[dev]"`. `npm run dev` then picks up `sidecar/.venv` on its own. `CUE_SIDECAR_NO_HOOKS=1` runs it without system hooks. `CUE_SIDECAR_ALLOW_INJECTED=1` (tests only) lets synthetic clicks and keys count.

tests/              Vitest: state machine, geometry, SSE parser, format helpers, bubble placement, guide flow with fakes, island model + placement + view, cursor glide (`npm test`)
docs/protocol.md    the sidecar and server contract
release/            installer output of `npm run dist` (git-ignored)

## Where to add things

- New screen in the main window: add a `PageId` in `types.ts`, an item in `data/navigation.ts`, a page under `windows/main/pages/`, and a case in `MainWindow.tsx`.
- New Electron window: add a preset in `electron/windows.cjs`, a route in `App.tsx`, a folder under `src/windows/`, and a `dev:<name>` script.
- New cursor state: add it to `CursorState` in `types.ts` and to `TRANSITIONS` in `electron/state.cjs`, render it in `windows/overlay/CursorOverlay.tsx`, and add a gallery demo in `components/cursor/states/` + `cursorStates.ts`.
- New setting: add it to `Settings` in `types.ts`, `DEFAULT_SETTINGS` (+ `ENUMS` if it's a choice) in `electron/store.cjs` and in `src/constants/settings.ts`, then a row in `SettingsPage.tsx`.
- New sidecar method or server field: change `docs/protocol.md` first, then `sidecar.cjs` / `api.cjs` callers.
