# Screens

In Electron the screens show live data (store, chat, cursor state). The gallery and anything outside Electron fall back to the mock data in `src/data/`.

## Main window (route `main`, `windows/main/`)
Frameless and transparent, 1120×680. Minimise or close hides it to the tray (no taskbar button until restored; – and ✕ shrink it toward the tray icon (into the window corner nearest it), macOS Scale style, 260ms, and reopening grows it back from there; first launch zooms in slightly from the centre; reduced motion = fade only; reopening reveals it only after a fresh paint, with stale hover cleared); 14px rounded corners with a 1px edge line (square, no edge, when maximised). Grid: sidebar 170–230px plus content.
- **Sidebar** (whole sidebar is a drag area): 52px brand row (logo + "Cue", lines up with the header) · nav Chat/History/Guides/Settings · "Recent chats" list (titles only; the open chat gets a light grey fill, lighter than the pink active nav item) · footer: status dot, "Ready" or "Paused". Recent chats come from history (titled by each chat's first question); clicking one reopens that chat so follow-ups keep its context.
- **Header** (drag area): page title; on Chat also a "Looking at {app}" chip (hidden until the chat has an app) and a new-chat button; then a divider and the window controls (minimise, maximise/restore, close): 28px rounded buttons in the app style, close turns accent on hover. Everything is vertically centred in the 52px bar.
- **Chat**: the live chat from `electron/pipeline.cjs` (the mock adds a timestamp), as alternating bubbles. Mine are accent and right-aligned. Cue's are grey and left-aligned, with a small triangle; only the latest one has a "Show me again" chip, and only when that answer pointed at something (it replays the pointing). A question being answered shows as my bubble plus the thinking row ("Looking at your screen…"). The empty state shows the logo, "What do you want to do?" and "Hold Right Ctrl and ask about any app, or type below." (the mock shows 3 suggestion chips instead). Composer: pill input that sends a typed question about the app behind Cue, and a round mic button (tap to talk, stop and send on the second tap) that turns into Send when text is typed.
- **History**: grouped Today / Earlier from `userData/history.json`. Rows show question, app and time; clicking one opens its chat. Empty: "No questions yet".
- **Guides**: guides saved when a multi-step answer is finished. Intro line, then one rounded row per saved guide (title, "App · N steps", last run, chevron). Clicking a row expands it to numbered steps and an accent "Run guide" pill (minimises the window and re-targets every step live); one open at a time. With no guides: book icon, "No guides yet" and a hint.
- **Settings**: grouped rows.
  Every row reads and writes `userData/settings.json` (`useSettings`). Dropdowns are native selects under the value + chevron.
  - Talking to Cue: shortcut key (Right Ctrl / Right Alt / Caps Lock / F8), mode (Hold / Tap to start), voice (installed Windows voices for the language, or Default), speaking speed, language
  - Cursor: size, appearance (Light/Dark/Auto), position (beside / below / above pointer)
  - Behaviour: reduce motion, captions, open at login
  - Privacy: keep history, hide sensitive fields, share only the app, share usage, Clear history ("N saved on this PC only", disabled when empty)
  - About: version (`app.getVersion()`); Updates row with Check now / Restart to update, packaged builds only

## Taskbar popover (route `popover`, `windows/popover/`, opened by `electron/tray.cjs`)
The tray icon only exists while the main window is minimised/closed to the tray. Left-clicking it toggles the popover, which appears above the tray icon (12px from the taskbar) and hides on blur or Escape. "Open Cue" brings the window back and removes the tray icon. Right-click on the tray icon: Open Cue · Pause Cue (checkbox, same flag as the popover) · Quit Cue. Opening is flicker-free: `tray.cjs` shows the window at opacity 0, `PopoverWindow` replays a 140ms fade/slide-up and signals `popover:ready` after a fresh paint, then the window is revealed (150ms fallback). The popover renderer has background throttling off.
320px card in a transparent window. Ask input (Enter asks about the app under the popover, which hides first) with a mic button (hides the popover, starts talking) · "Recent" with the last 4 questions and times (click opens that chat in the main window) · footer: status, Pause/Resume (hides the cursor and ignores the talk key), filled accent Open Cue button.

## Guide mode (`windows/guide/`, drawn by the cursor overlay; demoed in `gallery/mocks/SheetMock.tsx`)
The active control gets a `TargetRing` and the triangle. Beside it (below by default, flipped above / right / left to stay on screen and off the control), `GuideStepBubble` shows "Step n of N" (plus "· looking…" while Cue checks the screen), the instruction, an optional hint line ("I can't see it yet…", "Working out the steps from here…"), and Stop / Next (Done on the last step). With no target the bubble is parked where the guide started; it never follows the pointer. Clicking inside the ring also advances; clicking elsewhere makes Cue look again. Before an irreversible step, `ConfirmBanner` appears instead (title = the step, "Cue will wait until you continue", Stop and Continue). The overlay takes clicks only while the pointer is over the bubble or banner.

## First run (route `onboarding`, `windows/onboarding/`)
Step dots at the top of the window (current one is a wide accent pill).
360×480 window, one step at a time.
1. **Meet Cue**: logo, one-line pitch, Continue.
2. **Allow two things**: Microphone and Screen rows, each with Allow or a green check + "Allowed". Microphone Allow opens the mic for a moment ("Checking…"); on failure a red line says why (blocked by Windows → "Open mic settings" link, no mic, no sound) and the button becomes "Try again". Screen Allow records consent. Continue stays disabled until both are allowed.
3. **Try it**: the configured talk key plus a waveform that lights up while you're talking, "Hold/Tap {key} and say “Turn on Night light”", Done.

Shown only on first launch (`firstRunDone` in `userData/state.json`); Done or ✕ opens the main window.

## Cursor overlay (route `overlay`, `windows/overlay/`, created by `electron/overlay.cjs`)
One transparent, click-through, always-on-top window per display, covering the whole display. Draws the live cursor state:
- **idle**: triangle drifting beside the pointer (offset from Settings → Position, size from Settings → Size)
- **listening**: live mic waveform, plus the transcript so far in a quiet grey bubble
- **thinking**: tracing outline, "Looking at {app}" chip
- **speaking**: pulsing triangle, accent caption bubble (streams in)
- **pointing**: flies to the target (520 ms), `TargetRing` around it, caption under it
- **notFound**: one shake, grey bubble
- **guide**: see Guide mode
Captions off hides the bubbles. Reduce motion replaces the flight with a fade. Hidden while paused.

## Audio (route `audio`, `windows/audio/`)
Never shown. Owns the microphone (opened only while talking) and the speaking voice.

## Gallery (route `gallery`, `gallery/`)
Recreates the original design page: hero (Cutline mock with Cue pointing at Export), 7 cursor-state cards, embedded main window, popover on a fake desktop with taskbar, guide demo with confirm banner, and the three first-run cards side by side.
