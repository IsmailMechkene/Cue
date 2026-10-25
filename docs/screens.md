# Screens

All content below is mock data from `src/data/`. Nothing is wired to real behaviour.

## Main window (route `main`, `windows/main/`)
Frameless and transparent, 1120×680. Minimise or close hides it to the tray (no taskbar button until restored; – and ✕ shrink it toward the tray icon (into the window corner nearest it), macOS Scale style, 260ms, and reopening grows it back from there; first launch zooms in slightly from the centre; reduced motion = fade only; reopening reveals it only after a fresh paint, with stale hover cleared); 14px rounded corners with a 1px edge line (square, no edge, when maximised). Grid: sidebar 170–230px plus content.
- **Sidebar** (whole sidebar is a drag area): 52px brand row (logo + "Cue", lines up with the header) · nav Chat/History/Guides/Settings · "Recent chats" list (titles only; the open chat gets a light grey fill, lighter than the pink active nav item) · footer: status dot, "Ready".
- **Header** (drag area): page title; on Chat also a "Looking at Cutline" chip (text only) and a new-chat button; then a divider and the window controls (minimise, maximise/restore, close): 28px rounded buttons in the app style, close turns accent on hover. Everything is vertically centred in the 52px bar.
- **Chat**: timestamp, then alternating bubbles. Mine are accent and right-aligned. Cue's are grey and left-aligned, with a small triangle; only the latest one keeps its "Show me again" chip. A thinking row ("Looking at your screen…") can appear. The empty state shows the logo, "What do you want to do?" and 3 suggestion chips. Composer: pill input, round mic button that turns into Send when text is typed.
- **History**: grouped by day (Today / Earlier). Rows show question, app and time.
- **Guides**: intro line, then one rounded row per saved guide (title, "App · N steps", last run, chevron). Clicking a row expands it to numbered steps and an accent "Run guide" pill; one open at a time. With no guides: book icon, "No guides yet" and a hint.
- **Settings**: grouped rows.
  - Talking to Cue: shortcut key, mode (Hold / Tap to start), voice, speaking speed, language
  - Cursor: size, appearance (Light/Dark/Auto), position
  - Behaviour: reduce motion, captions, open at login
  - Privacy: keep history, hide sensitive fields, share usage, Clear history
  - About: version, Check now

## Taskbar popover (route `popover`, `windows/popover/`, opened by `electron/tray.cjs`)
The tray icon only exists while the main window is minimised/closed to the tray. Left-clicking it toggles the popover, which appears above the tray icon (12px from the taskbar) and hides on blur or Escape. "Open Cue" brings the window back and removes the tray icon. Right-click on the tray icon: Open Cue · Pause Cue (checkbox, no effect yet) · Quit Cue. Opening is flicker-free: `tray.cjs` shows the window at opacity 0, `PopoverWindow` replays a 140ms fade/slide-up and signals `popover:ready` after a fresh paint, then the window is revealed (150ms fallback). The popover renderer has background throttling off.
320px card in a transparent window. Ask input with mic · "Recent" with 4 questions and times · footer: status, Pause/Resume, filled accent Open Cue button (shows the main window; recent items do the same for now).

## Guide mode (`windows/guide/`, demoed in `gallery/mocks/SheetMock.tsx`)
The active control gets a `TargetRing` and the triangle. Below it, `GuideStepBubble` shows "Step n of N", the instruction, and Stop / Next (Done on the last step). Before an irreversible step, `ConfirmBanner` appears: warning icon, "This deletes the sheet", "Cue paused so you can check first", and Continue.

## First run (route `onboarding`, `windows/onboarding/`)
Step dots at the top of the window (current one is a wide accent pill).
360×480 window, one step at a time.
1. **Meet Cue**: logo, one-line pitch, Continue.
2. **Allow two things**: Microphone and Screen rows, each with Allow or a green check + "Allowed". Continue stays disabled until both are allowed.
3. **Try it**: Right Ctrl key plus waveform, instructions for "Turn on Night light", Done.

## Cursor overlay (route `overlay`, `windows/overlay/`)
Transparent, click-through, full work-area window. For now it shows the Idle state centred. Following the real pointer is not wired yet.

## Gallery (route `gallery`, `gallery/`)
Recreates the original design page: hero (Cutline mock with Cue pointing at Export), 7 cursor-state cards, embedded main window, popover on a fake desktop with taskbar, guide demo with confirm banner, and the three first-run cards side by side.
