# Cue

Windows desktop app: a second cursor (an accent triangle) that answers "how do I…" questions by pointing at the control to click. Built with **Electron + Vite + React 19 + TypeScript**.

**Current state: UI only.** No voice, screen capture, AI, hotkey or persistence yet. Electron plumbing that *is* wired: window controls, the **system tray** (icon; left-click opens the main window; right-click menu Quick ask (popover anchored above the tray) / Open Cue / Pause (no-op) / Quit). The main window and the popover are **never visible together**: `main.cjs` hides one whenever the other's `show` fires, popover → "Open Cue", and **minimise/close to tray** (both hide the main window and its taskbar button; quit from the tray menu). Renderer talks to the main process only through `electron/preload.cjs` → `window.cue`. The `useState` you see only drives view state (selected page, toggles, guide step).

## Read these instead of exploring

- `docs/structure.md`: every folder and file and what it holds. Check it before you open files.
- `docs/design-system.md`: tokens, type, spacing, motion, CSS conventions.
- `docs/screens.md`: each screen's content and the files that render it.

The original design export (`Cue.html`, ~1 MB of base64) is **not** in the repo and should not be needed. These docs and the code replace it.

## Commands

```
npm run dev              # Vite + Electron, main window
npm run dev:gallery      # design overview page with every surface
npm run dev:popover | dev:onboarding | dev:overlay
npm run build            # tsc --noEmit + vite build -> dist/
npm start                # Electron on the built dist/
```

If Electron says "failed to install correctly", run `npx install-electron --no`. From a VS Code terminal, unset `ELECTRON_RUN_AS_NODE` before launching Electron by hand.

## How windows work

A normal launch (`--route` omitted) creates the tray icon (`electron/tray.cjs`), a hidden popover window, and the main window. `--route=<name>` instead opens just that one surface for development. Sizes and flags live in `electron/windows.cjs`. The renderer reads the hash (`#/popover` and so on) in `src/App.tsx` and renders that surface. Routes: `main`, `popover`, `onboarding`, `overlay`, `gallery`.

## Conventions

- One component per file. Each feature folder has one plain `.css` file with BEM-ish classes (`block__elem--mod`). No CSS-in-JS and no inline styles, except computed positions.
- Colours, shadows and radii come from CSS variables in `src/styles/tokens.css`. Never hard-code theme colours.
- Mock content lives in `src/data/*.ts`. Components import data from there instead of embedding strings.
- Shared primitives: `src/components/icons` (CueTriangle, CueLogo, Icon, MousePointer) and `src/components/ui` (Toggle, Segmented, Kbd, StatusDot, Chip, TargetRing, Waveform, WindowControls). Reuse them before writing new ones.
- The main window is frameless **and transparent**: `.main-window--standalone` draws the rounded corners (`--window-radius`, 14px) and a 1px `--window-edge` outline, both dropped while maximised (`useWindowMaximized`). Cue-styled window controls (`WindowControls`: 28px rounded buttons, accent close on hover) sit at the right of the header after a divider; there are no mac traffic lights anywhere.
- Frameless windows: add `.drag` to draggable areas; buttons, inputs and links are already no-drag via `.app-window`.
- Commits are authored by the repo owner only. Do not add co-author trailers.
