# Screens

In Electron the screens show live data (store, chat, cursor state). The gallery and anything outside Electron fall back to the mock data in `src/data/`.

## Main window (route `main`, `windows/main/`)
Frameless and transparent, 1120×680. Same look as the island (`.island-theme`): always dark, near-black dot-grid surface, raised charcoal cards, pill buttons, tinted icon tiles. Minimise or close hides it to the tray (no taskbar button until restored; – and ✕ shrink it toward the tray icon (into the window corner nearest it), macOS Scale style, 260ms, and reopening grows it back from there; first launch zooms in slightly from the centre; reduced motion = fade only; reopening reveals it only after a fresh paint, with stale hover cleared); 14px rounded corners with a 1px edge line (square, no edge, when maximised). Grid: sidebar 170–230px plus content.
- **Sidebar** (whole sidebar is a drag area): 56px brand row (logo + "Cue", lines up with the header) · nav Chat/History/Guides/Settings, 40px rows each with a tinted icon tile, the active one raised with a hairline · "Recent chats" list (titles only, muted; the open chat gets a light fill) · footer: status dot with "Ready" or "Paused", and a Pause/Resume pill. Recent chats come from history (titled by each chat's first question); clicking one reopens that chat so follow-ups keep its context.
- **Header** (drag area, no rule under it): the page's tinted icon tile and title; on Chat also a "Looking at {app}" chip (hidden until the chat has an app) and a round new-chat button; then a divider and the window controls (minimise, maximise/restore, close): 28px rounded buttons in the app style, close turns accent on hover. Everything is vertically centred in the 56px bar.
- **Chat**: the live chat from `electron/pipeline.cjs` (the mock adds a timestamp), as alternating messages. Mine are raised charcoal pills, right-aligned. Cue's are plain text with a left rule (as in the island's Ask tab), with a small triangle; only the latest one has a "Show me again" chip, and only when that answer pointed at something (it replays the pointing). A question being answered shows as my bubble plus the thinking row ("Looking at your screen…"). The empty state shows the logo, "What do you want to do?" and "Hold ⟨talk key⟩ and ask about any app, or type below." (the mock shows 3 suggestion chips instead). Composer: the island's Ask bar: a gradient "Hold ⟨talk key⟩ to talk" pill (tap to talk, stop and send on the second tap), a pill text box that sends a typed question about the app behind Cue, and a round Send button (dimmed until there is text).
- **History**: grouped Today / Earlier from `userData/history.json`, one raised card per group. Rows show question, app and time; clicking one opens its chat. Empty: "No questions yet".
- **Guides**: guides saved when a multi-step answer is finished. Intro line, then one raised card per saved guide (title, "App · N steps", last run, chevron). Clicking a row expands it to numbered steps and a gradient "Run guide" pill (minimises the window and re-targets every step live); one open at a time. With no guides: book icon, "No guides yet" and a hint.
- **Settings**: groups on raised cards, each titled with its tinted icon tile (the same icons as the island's Settings sidebar).
  Every row reads and writes `userData/settings.json` (`useSettings`). Dropdowns are native selects under the value + chevron.
  - Talking to Cue: shortcut key (Ctrl + Alt / Right Ctrl / Right Alt / Caps Lock / F8), Dictate (Ctrl + Win, read-only), Ask box (Ctrl twice, read-only), mode (Hold / Tap to start), voice (installed Windows voices for the language, or Default), speaking speed, language
  - Cursor: size, appearance (Light/Dark/Auto), position (beside / below / above pointer)
  - Behaviour: reduce motion, captions, open at login
  - Privacy: keep history, hide sensitive fields, share only the app, share usage, Clear history ("N saved on this PC only", disabled when empty)
  - About: version (`app.getVersion()`); Updates row with Check now / Restart to update, packaged builds only

## Island (route `island`, `windows/island/`, created by `electron/island.cjs`)
Cue's quick surface, top centre of the display the pointer is on, always dark (whatever Appearance says). One transparent, always-on-top, click-through window (880 × 560); main polls the pointer and hit-tests the rects the page reports, so only the open panel and the Clear chip take clicks.
- **Idle:** a 60 × 7 black sliver with a light hairline, 4px from the top edge. Never takes clicks.
- **Status pill (156 × 34):** label on the left, an indicator over a colour glow on the right. Listening (violet ticks driven by the mic level), Dictating (blue ticks), Thinking (pink dots), Speaking / Pointing (rose bars), Not found (warning), guide "Step n of N" (triangle). Listening, dictating and thinking close the panel and block hover-open.
- **Panel (540 × 410, flat top, 20px bottom corners, dot grid):** opens after the pointer rests 250ms on the sliver (a quick pass doesn't), scaling 0.85 → 1 from the top centre with a slight spring; closes 180ms after the pointer leaves (re-entry cancels). Header: icon tabs Ask · History · Guides (sliding selected background, arrow keys), Pause/Resume pill, gear. Ask: last exchange (question muted, answer with a left rule), "Hold ⟨talk key⟩ to talk" gradient pill, "Ask Cue…" box, expand button (opens the main window). History and Guides reuse the main window pages. Each pane keeps its scroll position, and the last tab is kept between opens.
- **Settings (gear):** the panel widens to 820 × 520: sidebar of sections with tinted icon tiles, one section of the Settings page at a time on raised cards.
- **Ctrl twice** opens it pinned on the Ask tab with the cursor in the box; Ctrl twice again closes it.
- **Pinning:** buttons work without focus. A click in a text box or dropdown (or tray left-click, which also puts you in the Ask box) pins it: focusable, ignores hover-out; a dropdown opens on that first click. Escape, a click in another app, asking, running a guide or Open Cue close it and hand focus back to the window that had it (remembered through the sidecar). If Windows refuses focus, or focus moves to a dropdown's own list, it stays open as a hover panel. Cue's triangle hides while the pointer is over the panel or the Clear chip.
- **After an answer:** a "× Clear" pill under the island (starts a new chat); leaves after 8s unless hovered or focused, and at once when the talk key is pressed again. Suggestion chips go under it once the server sends any.
- Reduced motion (Settings → Reduce motion or the Windows setting): no scale, slide, spring or loops; ≤100ms fades.
- Blanked for the instant the sidecar grabs the screen, like the overlays.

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
- **pointing**: glides to the target (two chained springs, ~0.6 s, eases in and settles, leans slightly into the move); once it has landed the `TargetRing` blooms around the control and the caption rises in under it. Afterwards it glides back to the pointer and locks on
- **notFound**: one shake, grey bubble
- **guide**: see Guide mode. While a step's control is still being found, only a quiet "Step N of M · looking…" chip shows at the park spot; the step bubble appears once Cue has glided to the control (or, if it can't be found, with the hint at the park spot)
Captions off hides the bubbles. Reduce motion replaces the glide with a jump and fades the ring and bubble in. Hidden while paused.

## Audio (route `audio`, `windows/audio/`)
Never shown. Owns the microphone (opened only while talking) and the speaking voice.

## Gallery (route `gallery`, `gallery/`)
Recreates the original design page: hero (Cutline mock with Cue pointing at Export), 7 cursor-state cards, embedded main window, guide demo with confirm banner, and the three first-run cards side by side.
