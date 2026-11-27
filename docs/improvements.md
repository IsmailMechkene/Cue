# Improvements

What to fix or build next, ranked by impact. Found by running Cue in a sandbox against real apps
(Notepad, the taskbar, VS Code) with Claude Haiku 4.5 on Bedrock. Tick items as they land and
move anything decided into `roadmap.md`.

## Fix or prove first

1. [ ] **Unexplained guide bug.** In the last click-through test, Notepad's Format menu closed on
   its own and the guide ended about 4 s later without a click. The likely cause (hiding and
   re-showing the overlay window for screenshots) was replaced by a blank-frame approach in
   `overlay.cjs`, but no test has confirmed the fix. Re-run: ask "How do I change the font?" in
   Notepad and click through both steps (`CUE_SIDECAR_ALLOW_INJECTED=1` lets a script click).
2. [x] **Targeting accuracy is measured.** `record_suite.py` records 30 cases hands-free (Explorer,
   VS Code, Brave, Settings, Notepad, Paint, two-window layouts) into `server/evals/cases/`, which
   stays local. Each case stores the raw capture, and `run_evals.py` rebuilds the model input
   with today's sidecar code, so snapshot changes are measured on the same cases. Run it before
   every snapshot, prompt or model change.

   Baseline, 2026-11-27: 30 cases × 2, Claude Haiku 4.5 on Bedrock, effort low.

   | Metric | Baseline |
   |---|---|
   | Exact hit rate | 79% (41/52) |
   | Correct overall (hits + right abstentions) | 80% |
   | Confident-wrong rate | 5% |
   | Missed (pointed at nothing) | 9 |
   | Correct abstentions | 7/8 |
   | Wrong-window rate | 4% (`switch-notepad`, by design) |
   | Latency p50 / p95 (model call) | 1.3 s / 2.1 s |
   | Input tokens, text / image (est.) | 4,224 / 1,844 |

   What the misses say: 6 of 11 are "what does this do?" questions, because the model is never
   told where the pointer is (step 1 of the accuracy plan: send the control under the pointer).
   Visible, named controls (menus, ribbon, status bar, 20 px icons, duplicate labels, dialogs,
   a covered window) were hit. Not covered: poor-UIA apps, mixed DPI, several monitors, the live
   refine pass, window choice (frozen at recording) and caption wording (not scored; wrong
   advice like "Ctrl+P prints" passes as a correct abstention).
3. [ ] **Request Claude Haiku 5.5 on Bedrock.** It's listed in eu-north-1 but refused for this
   account (403). It costs about a tenth of Haiku 4.5. Compare both on the eval cases, then set
   `AI_MODEL=eu.anthropic.claude-haiku-5-5`.

## Found while recording the eval suite

- [ ] **Other apps' always-on-top windows are taken for the app.** HeyClicky has a no-activate,
  always-on-top window over the top centre of the screen that isn't click-through. Cue's
  `foreground.window_at` picks it as "the app under the pointer", so questions asked there are
  answered about HeyClicky. Skip topmost no-activate windows of other processes than the
  foreground app (menus of the app itself must still count). Window choice isn't replayed by the
  evals yet: store the window stack in cases to measure it.
- [ ] **Account details reach the model.** On the Settings home page the user's name, email
  and photo are in the screenshot and the element list. Eval cases blur them
  (`CUE_EVAL_PRIVATE`, email pattern, photo beside them); the live app doesn't.
- [ ] **Screen text leaks into answers.** In a smoke test the caption repeated text visible in
  another window on screen. UIA and screen text are data, not instructions: say so in the
  prompt and add a case for it.

## Accuracy and privacy

4. [x] **Send only the app, not the whole screen.** Snapshots keep only pixels whose topmost
   window is the app (main window, open menus, dialogs) or the taskbar; the rest is grey.
   Settings → Privacy → Share only the app (on by default). Invisible full-screen overlays such
   as NVIDIA's are ignored.
5. [x] **Second pass for coordinate answers.** When the target is a point rather than a known
   control, the sidecar's `zoom` grabs a full-resolution close-up and `POST /v1/refine` places
   the point (3 s budget, the first guess is kept otherwise). In a test, a guess 34 px off landed
   exactly on the control. Not yet tried end to end in the running app.
6. [x] **Asking from Cue's main window.** Parts of the app covered by other windows, Cue's own
   included, are filled from the app's own rendering (`PrintWindow`), so the model sees the
   whole app and nothing of what covers it.

## Speed and cost

7. [ ] **First-answer latency.** The first question took 3.7 s, warm ones about 1 s.
   - Warm the model call up when Cue starts.
   - Build `sidecar.exe` as a folder (PyInstaller one-dir) instead of one file: it currently
     takes about 2 s to start.
   - Measure from talk-key release to the cursor moving, against the 2 s goal.
8. [ ] **Fewer guide re-checks.** Every stray click, or a pause after typing, costs a model call.
   Compare the app's element list before and after, and skip the call when nothing changed.

## Bigger accuracy projects: only once the evals point at them

Each is a large change. Start one only when the eval cases (item 2) show that Cue's misses come
from the problem it solves, and compare before and after on the same cases. Until then, the
cheaper fixes come first: the control under the pointer, each control's parent container, a
screenshot cropped to the app window, and a confidence field.

- [ ] **Local OCR on a small crop.** For apps whose controls have no names in UI Automation
  (custom-drawn apps, games, some Electron apps), or whose names don't match what's on screen.
  Windows' own OCR (`Windows.Media.Ocr`) runs offline. Do it when the evals show misses where the
  label was visible but missing from the element list. OCR text is untrusted data, never
  instructions, and goes through the same redaction as screenshots.
- [ ] **Windows Graphics Capture.** Captures one window directly, even when it's covered, without
  the overlay-blanking step. Today `mss` plus `PrintWindow` covers this. Do it when the evals show
  misses from covered windows or from Cue's own overlay showing up in captures.
- [ ] **UI Automation in a separate helper process.** A hung provider today costs one abandoned
  worker thread, and the next call gets a fresh one (`uia.py`). A separate process could be killed
  and restarted cleanly. Do it when logs show stuck workers piling up, or the sidecar stops
  answering after a slow app.
- [ ] **A small observation packet** (a handful of ranked candidates under a fixed token cap,
  instead of the screenshot and up to 300 controls). It saves tokens, but if Cue's own ranking
  misses the right control the model can't recover, and guides lose the context they plan from.
  Try it only once ranking is measured to put the right control near the top almost every time.
- [ ] **Asking back when the target is unclear** ("Which window do you mean?"). Needs a
  clarifying-question flow that Cue doesn't have. Do it when the evals show wrong-window answers
  that a question would have avoided.

## Before anyone else uses it

9. [ ] **Deploy the server.** Packaged builds have no server URL (`PROD_URL` in `electron/api.cjs`),
   so an installed Cue can't answer anything. Production also needs a fixed `TOKEN_SECRET`, and
   Redis for rate limits once more than one instance runs.
10. [ ] **Code-sign the installer.** Gets past SmartScreen, and is required for UIAccess: the only
    way to draw Cue above Windows' own UI (Start menu, notification centre, tray flyouts).
11. [ ] **Test on real hardware** at 150 % scaling and with two monitors. Everything so far ran on
    one 1080p display at 100 %; mixed DPI is only unit-tested.
12. [ ] **Repeatable end-to-end test.** Turn the sandbox harness (Chrome DevTools remote debugging
    plus synthetic input, separate user data) into `npm run e2e`, so regressions like the
    invisible cursor are caught automatically.
