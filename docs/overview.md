# Cue overview

**Start here.** What Cue is, what works today, and where everything lives.
Last updated: 2026-10-24

## What Cue is
A Windows desktop app that adds a second cursor, an accent triangle, beside yours. You hold Right Ctrl and ask "how do I…", and Cue points at the control to click and says what to do. It can also walk you through multi-step guides.

Stack: Electron 45 · Vite 8 · React 19 · TypeScript · plain CSS. No backend yet.

## How it fits together
```
electron/main.cjs ── creates windows, tray, IPC handlers
   │  IPC (only through electron/preload.cjs → window.cue)
   ▼
renderer (src/) ── one Vite bundle; App.tsx reads #/<route> and renders that surface
   routes: main · popover · onboarding · overlay · gallery (design page, not shipped)
```

## Status
Keep one row per area and **edit rows in place**. Don't append a history; git has it.

| Area | State | Where |
|---|---|---|
| Main window UI (Chat, History, Guides, Settings) | ✅ UI with mock data | `src/windows/main/` |
| Frameless window, custom controls, maximise | ✅ working | `WindowControls`, `useWindowMaximized` |
| Taskbar ⇄ tray switching, tray menu | ✅ working | `electron/main.cjs`, `electron/tray.cjs` |
| Tray popover | ✅ UI; Pause is visual only | `src/windows/popover/` |
| Appearance (Light/Dark/Auto) across windows | ✅ working | `useAppTheme`, `theme:set` IPC |
| Onboarding | ✅ UI; permissions are fake | `src/windows/onboarding/` |
| Cursor states (7) | ✅ visual demos | `src/components/cursor/` |
| Cursor overlay following the pointer | ❌ not started | `src/windows/overlay/` |
| Guide mode | ✅ UI demo only | `src/windows/guide/` |
| Settings persistence | ❌ | roadmap Phase 1 |
| Hotkey, mic, speech-to-text | ❌ | roadmap Phase 3 |
| Screen capture, UI Automation | ❌ | roadmap Phase 4 |
| AI targeting | ❌ | roadmap Phase 5 |
| Text-to-speech, history store, packaging | ❌ | roadmap Phases 6–9 |

## Where to look (don't duplicate these)
- `docs/structure.md`: every file and what it holds, plus where to add new things
- `docs/screens.md`: what each screen shows
- `docs/design-system.md`: tokens, type, spacing, motion
- `docs/roadmap.md`: remaining backend and logic work, decisions, phases
- `CLAUDE.md`: commands, conventions, window behaviour rules

## Run it
`npm install`, then `npm run dev` (main window) or `npm run dev:gallery` (every surface). `npm run build` typechecks and builds.

## Things that surprise newcomers
- All list content is mock data in `src/data/*.ts`. `useState` only drives view state.
- Windows are transparent and frameless. Re-showing one goes through `showWhenPainted` to avoid flicker, so don't call `win.show()` directly.
- Cue is in the taskbar **or** the tray, never both, and the popover and main window are never visible together.
- Plain BEM-ish CSS with tokens from `src/styles/tokens.css`. No hard-coded theme colours.

## Keeping this file current (cheap)
After a change that alters what works or where it lives:
1. Edit the affected **Status** row, or add one if it's a new area.
2. Bump "Last updated".
3. Tick the box in `roadmap.md`.

File-level detail goes in `structure.md`, not here. Keep this file under ~80 lines.
