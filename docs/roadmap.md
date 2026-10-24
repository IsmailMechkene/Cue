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
| D2 | Native helper | Node native addons · small **C# sidecar** exe talking JSON over stdio | Sidecar. UIA is first-class in .NET, and it keeps Electron free of native rebuilds |
| D3 | Talk-key hook | `globalShortcut` (no key-up, can't bind Right Ctrl alone) · `uiohook-napi` · sidecar low-level hook | `uiohook-napi`, or the sidecar if D2 = sidecar |
| D4 | Speech-to-text | cloud streaming (Deepgram, Azure, OpenAI) · local whisper.cpp | Cloud for latency first, local later as a privacy option |
| D5 | Text-to-speech | Chromium `speechSynthesis` (Windows voices) · cloud TTS | `speechSynthesis` first: free and offline |
| D6 | AI provider and API key | ship a key (unsafe) · user brings their own key · **small proxy backend** that holds the key | Proxy. Needed anyway for accounts, rate limits and usage |
| D7 | Storage | JSON files in `userData` · SQLite (`better-sqlite3`) | JSON for settings; SQLite once history needs search |

## Phase 1: Foundations
- [ ] `electron/` split into modules: `state.cjs` (cursor state machine), `ipc.cjs`, `store.cjs`
- [ ] Settings store in `app.getPath('userData')/settings.json`, loaded at start and exposed via preload `cue.settings.get/set/onChange`
- [ ] Wire the Settings page to the store (replace its `useState`)
- [ ] Open at login → `app.setLoginItemSettings`
- [ ] Pause/Resume (popover + tray menu) → one `paused` flag in main; the hotkey is ignored while paused
- [ ] Shared types for IPC payloads in `src/types.ts`

## Phase 2: Cursor overlay
- [ ] One transparent, click-through, always-on-top (`screen-saver` level) overlay per display; handle display add/remove
- [ ] Follow the real pointer (`screen.getCursorScreenPoint` at ~60 Hz, or hook mouse moves) with the Settings offset/position
- [ ] DPI: convert between DIP and physical pixels per display (`scaleFactor`). Get this right before any targeting work
- [ ] Main pushes state over IPC → overlay renders the existing `components/cursor/states`
- [ ] Fly-to-point animation + `TargetRing` sized to the target rect; Reduce motion → fade

## Phase 3: Voice in
- [ ] Global hold-to-talk on Right Ctrl (D3); "Tap to start" mode from Settings
- [ ] Mic capture in a hidden renderer (`getUserMedia` + AudioWorklet); levels drive the Listening waveform
- [ ] Speech-to-text (D4), streaming partial text into the caption
- [ ] Typed questions (composer, popover) skip this step and use the same pipeline

## Phase 4: Seeing the screen
- [ ] Capture the display under the pointer (`desktopCapturer`) at native resolution, downscaled for the model; keep the scale so coordinates map back
- [ ] Sidecar (D2): UIA tree of the foreground window → compact list `{id, name, role, rect, enabled}`
- [ ] Foreground app name for the "Looking at …" chip and history
- [ ] **Hide sensitive fields**: blur rects of password fields (UIA `IsPassword`) and known card fields before anything leaves the PC

## Phase 5: AI
- [ ] Proxy backend (D6): auth, rate limits, forwards to the model, holds no screenshots
- [ ] Prompt: question + screenshot + UIA list + recent turns → strict JSON:
      `{ say, target: { elementId | x,y } | null, irreversible, steps? }`
- [ ] Validate the JSON; `target: null` → Not-found state with a grey bubble
- [ ] Follow-ups use chat context ("And make it 1080p?")
- [ ] Latency budget: aim for under 2 s from key release to the cursor moving. Stream the `say` text while targeting runs

## Phase 6: Voice out and chat
- [ ] TTS (D5) with the voice, speed and language from Settings; captions on or off
- [ ] Chat page: real messages and the thinking row; "Show me again" replays the last pointing
- [ ] Recent chats in the sidebar and popover come from the store

## Phase 7: Guides (multi-step)
- [ ] The model returns `steps[]`; the guide window shows `GuideStepBubble` at each target
- [ ] Advance when the user clicks inside the target rect (mouse hook), then re-capture and re-target the next step
- [ ] `irreversible: true` → `ConfirmBanner` and wait for Continue
- [ ] Save finished guides → Guides page, "Run guide" replays them (re-targets live, never replays stale coordinates)

## Phase 8: History and privacy
- [ ] History store (D7): question, answer, app, time; grouped Today / Earlier
- [ ] Keep history off → nothing written; Clear history works
- [ ] Share anonymous usage: opt-in only, no screenshots or transcripts
- [ ] Onboarding: real mic permission check, plus the Windows privacy setting for desktop-app mic access; first run only (flag in the store)

## Phase 9: Ship
- [ ] `electron-builder` NSIS installer, app icon, code signing
- [ ] Auto-update (`electron-updater`) behind Settings → Check now
- [ ] Crash and error reporting (opt-in)
- [ ] Tests: Vitest for the state machine, coordinate mapping and AI JSON parsing; Playwright smoke test for the windows

## Risks
- **Targeting accuracy** decides whether the product is good or bad. Build a small eval set early: screenshots, questions and correct rects.
- **DPI and multi-monitor bugs** cause off-by-N pointing. Test at 100%, 150% and mixed-DPI setups.
- **Privacy**: screenshots leave the PC. Masking, the proxy holding no data, and clear onboarding copy are required, not optional.
