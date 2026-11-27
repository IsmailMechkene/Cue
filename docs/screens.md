# Screens

In Electron the screens show live data (store, chat, cursor state). The gallery and anything outside Electron fall back to the mock data in `src/data/`.

## Main window (route `main`, `windows/main/`)
Frameless and transparent, 1120×680. Same look as the island (`.island-theme`): always dark, near-black dot-grid surface, raised charcoal cards, pill buttons, tinted icon tiles. Cue is this window or the island, never both: the island is hidden while it is open. Minimise or close hides it to the tray (no taskbar button until restored): a snapshot of it (taken in ~30ms) goes onto a shape over it, the window hides underneath, and the shape shrinks up into the island's notch (420ms, long ease-out), the picture fading out in its first third; the notch takes over where it lands and its triangle pops in. Motion starts ~50ms after the click. Reopening (island expand, tray Open Cue, Ctrl twice) is the reverse: the open panel (or the notch) grows into the window's rect with the last snapshot fading in over its second half, and the window appears exactly there with its content already showing (if anything changed while it was hidden, the snapshot is dropped and the content fades in instead). When the shape can't be drawn (paused, reduced motion, the island on another display) it falls back to shrinking toward the tray icon, macOS Scale style, 260ms; first launch zooms in slightly from the centre; reopening reveals it only after a fresh paint, with stale hover cleared; 14px rounded corners with a 1px edge line (square, no edge, when maximised). Grid: sidebar 200–248px plus content.
- **Sidebar** (whole sidebar is a drag area, slightly darker than the content): 56px brand row (logo + "Cue", lines up with the header) · "New chat" button (raised, accent pen icon) · the chats themselves under day headings (Today / Yesterday / Previous 7 days / Earlier, by each chat's latest question), two lines each: the chat's first question and its app; the open chat is raised; with none yet a one-line hint · History and Settings rows with tinted icon tiles, above a hairline · status card: dot with "Ready" (and "⟨talk keys⟩ to talk") or "Paused" ("Shortcuts are off"), with a round Pause/Resume button. Clicking a chat reopens it so follow-ups keep its context.
- **Header** (drag area, hairline under it): on Chat the chat's first question (or "New chat") and an app chip "● VS Code" (green dot, hidden until the chat has an app); on History the title and "N questions"; on Settings the title. Window controls on the right (28px rounded buttons, close turns accent on hover).
- **Chat** (column of at most 680px): the live chat from `electron/pipeline.cjs` (the mock adds a timestamp). My questions are raised charcoal pills on the right. Cue's answers have a pink triangle tile, "Cue", the answer, and actions: "Show me again" (accent, only on the latest answer and only when it pointed; replays the pointing) and Copy ("Copied" for a moment); older answers show their actions on hover. A question being answered shows a "Looking at {app}…" row with a light sweeping across it. The list follows new messages unless you've scrolled up.
  - **New chat**: at the bottom of the column, just above the box, left-aligned: "Ask how to do something in the app behind this window.", one line on what Cue does, then the shortcuts as one quiet line (⟨talk keys⟩ hold / press to talk · Ctrl twice type anywhere · Ctrl + Win dictate). Until you have asked anything, four example questions as plain rows that fill the box below; after that nothing else, since your chats are in the sidebar. No logo, no cards. Scrolls instead of clipping when the window is short.
  - **Composer**: one raised card (pink edge while focused): the text box ("How do I…", or "Ask a follow-up about {app}…"), and under it the gradient "Hold ⟨talk key⟩ to talk" pill (tap to talk, stop and send on the second tap), a hint ("Cue looks at the app behind this window" / "Cue is looking at {app}") and a round Send button that takes the gradient once there is text.
- **History** (also the island's History tab): a search box ("Search questions and answers": every word must appear in the question, answer or app) and app filter chips (All apps + the 6 most asked, when there are 2 or more), both sticky; then Today / Yesterday / Previous 7 days / Earlier from `userData/history.json`, one raised card per day. Rows: the question, Cue's answer on one line, and on the right the app chip and time; clicking one opens its chat. Empty: "No questions yet"; no match: "Nothing matches".
- **Settings**: groups on raised cards, each titled with its tinted icon tile (the same icons as the island's Settings sidebar).
  Every row reads and writes `userData/settings.json` (`useSettings`). Dropdowns are native selects under the value + chevron.
  - Talking to Cue: shortcut key (Ctrl + Alt / Right Ctrl / Right Alt / Caps Lock / F8), Dictate (Ctrl + Win, read-only), Ask box (Ctrl twice, read-only), mode (Hold / Tap to start), voice (a play button for a sample, then the language's natural voices with a word on how each sounds, default first, then the installed Windows voices; natural voices need the server), speaking speed, language
  - Cursor: size, appearance (Light/Dark/Auto), position (beside / below / above pointer)
  - Behaviour: reduce motion, captions, open at login
  - Privacy: keep history, hide sensitive fields, share only the app, share usage, Clear history ("N saved on this PC only", disabled when empty)
  - About: version (`app.getVersion()`); Updates row with Check now / Restart to update, packaged builds only

## Island (route `island`, `windows/island/`, created by `electron/island.cjs`)
Cue's quick surface, top centre of the display the pointer is on, always dark (whatever Appearance says). One transparent, always-on-top, click-through window (880 × 560); main polls the pointer and hit-tests the rects the page reports, so only the open panel and the actions under the island take clicks. Everything hangs from the idle notch's top edge (4px below the screen edge) and has rounded corners all round; nothing is welded to the screen edge. One solid black surface; the only colour is the state's own (violet listening, blue dictating, pink thinking and guides, rose speaking).

**Who shows what.** The island is your side of the conversation: what you say, what you asked, what Cue is looking at, guide progress. The cursor is Cue's side: the answer and the step to click, next to what it points at. Nothing appears in both.
- **Idle:** a 30 × 10 black capsule with a faint hairline and Cue's 7px pink triangle in it, 4px below the screen edge. Never takes clicks. While the pointer rests on it (the 250ms before the panel opens) it leans in: 44 × 14, brighter edge, triangle a little bigger, so you can tell it will open. Hidden while the main window is open; when the window lands back in it, the triangle pops in.
- **Live card** (grows out of the notch, sized to its text: 200–460px wide, one or two lines, springs to each new size): an indicator on the left, then what matters now.
  - Listening / Dictating: a mic meter (ticks follow the level) and your words as you say them (the newest ~64 characters); "Listening" until the first word.
  - Thinking: Cue's triangle drawing itself (see Cursor overlay) and "Looking at {app}" with a light passing over it, your question under it.
  - Speaking / Pointing: your question, with a meter that moves with Cue's voice (a slow idle motion for Windows voices, which report no level). Not found: a warning and your question. With Settings → Captions off the cursor shows no text, so the card shows the answer instead.
  - Guide: "Step n of N" with one progress segment per step (done grey, current pink), then the goal (your question), shimmering while Cue checks the screen. The step's instruction is in the bubble at the cursor.
  Listening, dictating and thinking close the panel and block hover-open.
- **After an answer:** under the notch, "↺ Show me again" (when Cue pointed; replays it) and "× Clear" (starts a new chat). They leave after 8s unless hovered or focused, and at once when a new question or guide starts.
- **Panel (540 × 410, 20px corners, solid surface):** opens after the pointer rests 250ms on the notch (a quick pass doesn't), scaling 0.86 → 1 from the notch with a slight spring; closes 180ms after the pointer leaves (re-entry cancels). Header: icon tabs Ask · History (sliding selected background, arrow keys), Pause/Resume pill, gear.
  - **Ask:** the current chat's last 4 exchanges (the app on top, your questions as raised bubbles on the right, Cue's answers as text, "Show me again" under the latest one when it pointed, "Looking at {app}…" while answering), kept scrolled to the newest. Empty: "What are you trying to do?" and four questions that ask at once when clicked. Bar: "Hold ⟨talk key⟩ to talk" (solid pink, sized to its label), the text box with a round send button inside it ("Ask Cue…" or "Ask a follow-up about {app}…"), and expand (opens the main window).
  - **History** reuses the main window page. Each pane keeps its scroll position, and the last tab is kept between opens.
- **Settings (gear):** the panel widens to 820 × 520: sidebar of sections with tinted icon tiles, one section of the Settings page at a time on raised cards.
- **Ctrl twice** opens it pinned on the Ask tab with the cursor in the box; Ctrl twice again closes it.
- **Pinning:** buttons work without focus. A click in a text box or dropdown (or tray left-click, which also puts you in the Ask box) pins it: focusable, ignores hover-out; a dropdown opens on that first click. Escape, a click in another app, asking, running a guide or Open Cue close it and hand focus back to the window that had it (remembered through the sidecar). If Windows refuses focus, or focus moves to a dropdown's own list, it stays open as a hover panel. Cue's triangle hides while the pointer is over the panel or the actions.
- Reduced motion (Settings → Reduce motion or the Windows setting): no scale, slide, spring, shimmer or loops; ≤100ms fades.
- Blanked for the instant the sidecar grabs the screen, like the overlays.

## Guide mode (`windows/guide/`, drawn by the cursor overlay; demoed in `gallery/mocks/SheetMock.tsx`)
The active control gets a `TargetRing` and the triangle. Beside it (below by default, flipped above / right / left to stay on screen and off the control), `GuideStepBubble` shows "Step n of N" (plus "· looking…" while Cue checks the screen), the instruction, an optional hint line ("I can't see it yet…", "Working out the steps from here…"), and Stop / Next (Done on the last step). While Cue is still finding a step's control there is no bubble, only the drawing triangle (progress is in the island). With no target the bubble is parked where the guide started; it never follows the pointer. Clicking inside the ring also advances; clicking elsewhere makes Cue look again. Before an irreversible step, `ConfirmBanner` appears instead (title = the step, "Cue will wait until you continue", Stop and Continue). The overlay takes clicks only while the pointer is over the bubble or banner.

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
- **listening**: live mic waveform only (your words are in the island)
- **thinking**: the triangle draws itself: a faint body breathing in and out while a bright arc sweeps round the rim, speeding up and easing off (1.5 s a lap; still when motion is reduced). No text: "Looking at {app}" is in the island
- **speaking**: pulsing triangle, accent caption bubble (streams in)
- **pointing**: glides to the target (two chained springs, ~0.6 s, eases in and settles, leans slightly into the move); once it has landed the `TargetRing` blooms around the control and the caption rises in under it. Afterwards it glides back to the pointer and locks on
- **notFound**: one shake, grey bubble
- **guide**: see Guide mode. While a step's control is still being found, only a quiet "Step N of M · looking…" chip shows at the park spot; the step bubble appears once Cue has glided to the control (or, if it can't be found, with the hint at the park spot)
Captions off hides the bubbles. Reduce motion replaces the glide with a jump and fades the ring and bubble in. Hidden while paused.

## Audio (route `audio`, `windows/audio/`)
Never shown. Owns the microphone (opened only while talking) and the speaking voice.

## Gallery (route `gallery`, `gallery/`)
Recreates the original design page: hero (Cutline mock with Cue pointing at Export), 7 cursor-state cards, embedded main window, guide demo with confirm banner, and the three first-run cards side by side.
