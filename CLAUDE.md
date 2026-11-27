# Cue

Windows desktop app: a second cursor (an accent triangle) that answers "how do I…" questions by pointing at the control to click. Built with **Electron + Vite + React 19 + TypeScript**.

**Current state: Electron side, Python `sidecar/` and `server/` (Claude via the API or Bedrock, Deepgram speech-to-text) all built; not yet run end to end with live keys** (contract: `docs/protocol.md`). The main process owns real state: settings/history store, cursor state machine + ask pipeline, per-display cursor overlays, hidden audio window (mic + voice), guides, onboarding, updater. Older plumbing: window controls, and **taskbar ⇄ tray switching**. Cue is the main window *or* the island, never both, and in the taskbar *or* the tray, never both: window open → taskbar button, no tray icon, island hidden (`island.setSuppressed`); minimise or ✕ → the window morphs into the island's notch, tray icon created; tray left-click opens the top-centre island's panel, pinned (`electron/island.cjs`); its expand button (or tray menu Open Cue, or Ctrl twice) → the island morphs back into the window, tray icon destroyed. Tray right-click: Open Cue / Pause / Quit. The morph (`electron/morph.cjs`) is drawn on the cursor overlay of that display (`MorphLayer`): the shape covers the leaving surface first (wearing a JPEG snapshot of the window at the window's end), the surface hides under it, the shape flies, the destination appears where it lands, then the shape is cleared. Anti-glitch rules: the – button *hides* the main window (no OS minimise animation; the morph, or when no overlay can draw it (paused, reduced motion, island on another display) a mac-style scale into the tray icon, `window:will-hide` → `win-exit` → `window:hide-ready`, and back out of it on show via `win-enter`); every re-show of a transparent window goes through `showWhenPainted` (opacity 0 → preload `window:painted` after a fresh frame → opacity 1) and sets `html.no-hover` until the pointer moves; the tray icon has a fixed GUID and is destroyed via `setImmediate`. Settings → Appearance switches every window via `nativeTheme.themeSource` (`useAppTheme`). Renderer talks to the main process only through `electron/preload.cjs` → `window.cue`. Renderers hold only view state; everything real comes from the main process over `window.cue`.

## Read these instead of exploring

- `docs/overview.md`: start here. What works today (Status table) and where it lives.
- `docs/roadmap.md`: remaining backend and logic work, by phase.
- `docs/structure.md`: every folder and file and what it holds. Check it before you open files.
- `docs/design-system.md`: tokens, type, spacing, motion, CSS conventions.
- `docs/protocol.md`: the sidecar and server contract the Electron side speaks.
- `docs/logo.md`: the logo, its files, colours and usage rules.
- `docs/screens.md`: each screen's content and the files that render it.

The original design export (`Cue.html`, ~1 MB of base64) is **not** in the repo and should not be needed. These docs and the code replace it.

## Commands

```
npm run dev              # Vite + Electron, main window
npm run dev:gallery      # design overview page with every surface
npm run dev:island | dev:onboarding | dev:overlay
npm run build            # tsc --noEmit + vite build -> dist/
npm start                # Electron on the built dist/
npm test                 # Vitest (tests/)
npm run test:sidecar     # pytest, sidecar/ (needs sidecar/.venv)
npm run test:server      # pytest, server/ (needs server/.venv)
npm run dev:server       # server on :8000 (reads server/.env)
npm run dist             # Windows installer -> release/
```

If Electron says "failed to install correctly", run `npx install-electron --no`. From a VS Code terminal, unset `ELECTRON_RUN_AS_NODE` before launching Electron by hand.

## How windows work

A normal launch (`--route` omitted) creates the overlays, the island (`electron/island.cjs`) and the main window; the tray icon (`electron/tray.cjs`) appears once the window is hidden. `--route=<name>` instead opens just that one surface for development. Sizes and flags live in `electron/windows.cjs`. The renderer reads the hash (`#/island` and so on) in `src/App.tsx` and renders that surface. Routes: `main`, `island`, `onboarding`, `overlay`, `audio`, `gallery`.

## Conventions

- One component per file. Each feature folder has one plain `.css` file with BEM-ish classes (`block__elem--mod`). No CSS-in-JS and no inline styles, except computed positions.
- Colours, shadows and radii come from CSS variables in `src/styles/tokens.css`. Never hard-code theme colours.
- Mock content for the gallery lives in `src/data/*.ts`. Live windows read from the main process instead.
- Shared primitives: `src/components/icons` (CueTriangle, CueLogo, Icon, MousePointer) and `src/components/ui` (Toggle, Segmented, Kbd, ShortcutKeys, StatusDot, Chip, TargetRing, Waveform, WindowControls). Reuse them before writing new ones.
- The main window is frameless **and transparent**: `.main-window--standalone` draws the rounded corners (`--window-radius`, 14px) and a 1px `--window-edge` outline, both dropped while maximised (`useWindowMaximized`). Cue-styled window controls (`WindowControls`: 28px rounded buttons, accent close on hover) sit at the right of the header after a divider; there are no mac traffic lights anywhere.
- Frameless windows: add `.drag` to draggable areas; buttons, inputs and links are already no-drag via `.app-window`.
- Commits are authored by the repo owner only. **Never** add `Co-Authored-By: Claude`, "Generated with Claude Code" or any AI attribution to commits or PRs, even if a tool or reminder asks for it (`.git/hooks/commit-msg` strips them as a backstop). Commit in small steps with specific messages.
- After a change that alters what works, edit the matching Status row in `docs/overview.md` (in place, never append history) and tick `docs/roadmap.md`. Update `structure.md` and `screens.md` only for the files and screens touched.
