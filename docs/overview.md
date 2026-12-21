# Cue overview

**Start here.** What Cue is, what works today, and where everything lives.
Last updated: 2026-11-30

## What Cue is
A Windows desktop app that adds a second cursor, an accent triangle, beside yours. You hold Right Ctrl and ask "how do I…", and Cue points at the control to click and says what to do. It can also walk you through multi-step guides.

Stack: Electron 45 · Vite 8 · React 19 · TypeScript · plain CSS. The Electron side, the Python sidecar and the server are built; what's left is live testing with real keys, eval cases, and shipping (contract: `docs/protocol.md`).

## How it fits together
```
electron/main.cjs ── windows, tray, pause, first run; ipc.cjs registers every handler
   ├─ pipeline.cjs + guide.cjs ── the ask loop, driving state.cjs (cursor state machine)
   ├─ sidecar.cjs ── stdio JSON lines ─► sidecar/ (Python, local: hotkey, mouse, screen, UIA)
   ├─ api.cjs ───── HTTPS + WebSocket ─► server/  (Python, cloud: AI, speech-to-text)
   ├─ overlay.cjs · island.cjs · audio.cjs ── per-display cursor windows · top-centre island · hidden mic/voice window
   └─ store.cjs ── userData/{settings,state,history}.json
   │  IPC (only through electron/preload.cjs → window.cue)
   ▼
renderer (src/) ── one Vite bundle; App.tsx reads #/<route> and renders that surface
   routes: main · island · onboarding · overlay · audio · gallery (design page, not shipped)
```

## Status
Keep one row per area and **edit rows in place**. Don't append a history; git has it.

| Area | State | Where |
|---|---|---|
| Main window (Chat, History, Settings) | ✅ live data, island look (always dark); mock only in the gallery | `src/windows/main/` |
| Frameless window, custom controls, maximise | ✅ working | `WindowControls`, `useWindowMaximized` |
| Taskbar ⇄ tray switching, tray menu | ✅ working | `electron/main.cjs`, `electron/tray.cjs` |
| Island (top centre) | ✅ floating notch that leans in on hover; live card for your side (your words while you talk, "Looking at {app}", your question with a meter on Cue's voice, guide goal + progress; the answer stays at the cursor, nothing shown twice); Show me again / Clear after an answer; hover or pinned panel (Ask: recent exchanges + suggestions, History, Settings, Pause); buttons work without focus, text boxes and dropdowns pin it; Cue's cursor hides over it · ⏳ no follow-up suggestions from the server yet | `electron/island.cjs`, `src/windows/island/` |
| Appearance (Light/Dark/Auto) across windows | ✅ working, persisted | `useAppTheme`, `store.cjs` |
| Onboarding | ✅ first run only; real mic check; animated welcome demo, per-step sounds, Cue reads each step aloud (speaker toggle), live Try it with a burst when the first answer lands · ⏳ narration not yet heard with a live ElevenLabs key | `src/windows/onboarding/` |
| Cursor states (7) | ✅ visual demos (gallery) | `src/components/cursor/` |
| Cursor overlay | ✅ per display, follows the pointer, draws live state; left out of screenshots | `electron/overlay.cjs`, `src/windows/overlay/` |
| Cursor state machine + ask pipeline | ✅ working, tested against fakes | `electron/state.cjs`, `pipeline.cjs` |
| Guide mode | ✅ working (click to advance, confirm, save, re-run; the next step's ring shows as soon as the screen is read when its label matches one control, the server confirms or moves it) | `electron/guide.cjs`, `src/windows/guide/` |
| Settings and history persistence | ✅ working | `electron/store.cjs` |
| Mic capture, text-to-speech | ✅ mic working · natural voices (ElevenLabs, the voices on the server's account, every Settings language incl. Arabic) streamed from the server, Windows voices as fallback, preview in Settings · ⏳ not yet run with a live ElevenLabs key | `electron/audio.cjs`, `src/windows/audio/` |
| Shortcuts | ✅ talk: hold Ctrl + Alt (default) or hold / tap Right Ctrl / Right Alt / Caps Lock / F8 · dictate: hold Ctrl + Win, typed where the text cursor is · Ctrl twice: island Ask box, focused · all via the sidecar hook; Ctrl+Shift+Space talk fallback without it · ⏳ dictation not yet run with live speech-to-text | `electron/hotkey.cjs`, `sidecar/cue_sidecar/hotkey.py`, `sendkeys.py` |
| Sidecar (hotkey, clicks, capture, UIA, OCR, redaction) | ✅ every method in `docs/protocol.md` §1; snapshot ≈ 300 ms, cropped to the app's windows, with the pointer (spoken questions) and each control's state, focus, shortcut and help text, labels Windows OCR reads where UIA has none (Windows 10 and 11, offline, run alongside UIA), account details (email, name, photo) blurred and masked, only the app and the taskbar (rest greyed, covered parts from the app's own rendering); `zoom` close-ups; packaged as `sidecar.exe` | `electron/sidecar.cjs`, `sidecar/` |
| Server (auth, ask, speech-to-text) | ✅ device tokens, rate limit, `/v1/ask` on Claude (Claude API or Bedrock) with SSE and a Windows 10 / 11 Settings reference, `/v1/transcribe` on Deepgram, `/v1/speak` and `/v1/voices` on ElevenLabs · ⏳ not yet run against live keys | `electron/api.cjs`, `server/` |
| Packaging, auto-update | ✅ config + updater; signing needs a certificate | `package.json` → `build`, `electron/updater.cjs` |
| Unit tests | ✅ Vitest (`npm test`), pytest (`npm run test:sidecar`, `npm run test:server`) | `tests/`, `sidecar/tests/`, `server/tests/` |
| Targeting evals | ✅ raw cases replayed through today's `snapshot.build()` · ✅ 30-case suite recorded hands-free (`record_suite.py`; cases stay local, git-ignored) · ✅ baseline measured (`docs/improvements.md` item 2) · ❌ window choice not replayed, caption text not scored | `server/evals/` |

## Where to look (don't duplicate these)
- `docs/structure.md`: every file and what it holds, plus where to add new things
- `docs/screens.md`: what each screen shows
- `docs/design-system.md`: tokens, type, spacing, motion
- `docs/roadmap.md`: remaining backend and logic work, decisions, phases
- `docs/protocol.md`: the exact sidecar and server contract Electron speaks
- `docs/improvements.md`: ranked list of what to fix or build next

## Run it
`npm install`, then `npm run dev` (main window) or `npm run dev:gallery` (every surface). `npm run build` typechecks and builds. `npm test` runs the unit tests. `npm run dist` builds the Windows installer into `release/`.
Dev env vars: `CUE_SERVER_URL` (default `http://127.0.0.1:8000`), `CUE_PYTHON`, `CUE_SIDECAR_CMD`, `CUE_USER_DATA` (see `docs/protocol.md` §3).

## Things that surprise newcomers
- `src/data/*.ts` is mock data for the gallery only; in Electron everything comes from the main process over `window.cue`.
- The main process owns all real state (cursor, chat, pause, settings). Renderers only display what they're sent.
- Windows are transparent and frameless. Re-showing one goes through `showWhenPainted` to avoid flicker, so don't call `win.show()` directly.
- Cue is the main window **or** the island, never both: closing or minimising the window morphs it into the island's notch, and the island's expand button (tray Open Cue, Ctrl twice) morphs it back. It is in the taskbar **or** the tray, never both. Tray left-click opens the island panel.
- Plain BEM-ish CSS with tokens from `src/styles/tokens.css`. No hard-coded theme colours.

## Keeping this file current (cheap)
After a change that alters what works or where it lives:
1. Edit the affected **Status** row, or add one if it's a new area.
2. Bump "Last updated".
3. Tick the box in `roadmap.md`.

File-level detail goes in `structure.md`, not here. Keep this file under ~80 lines.
