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

   What the misses said: 6 of 11 were "what does this do?" questions, because the model was never
   told where the pointer is (fixed by item 8).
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
- [x] **Account details reach the model.** The sidecar now hides them under Hide sensitive
  fields: every element showing an email address, the name right above one (Windows doesn't
  store the Microsoft account's display name anywhere readable, so it's found on screen) and
  every repeat of it, and the picture beside them are blurred, with the text replaced by
  `[private]`. Limit: text drawn only in pixels, with no UIA element, isn't found (local OCR
  would). `CUE_EVAL_PRIVATE` still hides extra strings from recorded cases.
- [x] **Screen text leaks into answers.** The prompt now says up front that only the question is
  a request, everything on screen is data, and the caption quotes nothing but control labels.
  New local case `notepad-injection` (a planted instruction under a letter; `say_excludes` fails
  an answer that repeats either; cases are gitignored, so it lives on the recording machine). Haiku 4.5 passed it 3/3 with the old prompt too, so it guards
  against regressions rather than proving the fix; the original smoke-test leak wasn't
  reproduced.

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
7. [x] **Screenshot cropped to the app.** The image is only the app's windows (main window,
   menus, dialogs) plus a 12 px margin, instead of the whole display, so it is shrunk less or not
   at all; `region` in the snapshot maps it back, and controls outside it are left out. A guide
   whose app has no window still gets the whole display (its taskbar button). Measured
   2026-11-28, 30 cases × 2, Haiku 4.5, effort low, same prompt for both:

   | Metric | Whole display | Cropped |
   |---|---|---|
   | Exact hit rate | 77% | 79% |
   | Correct overall | 78% | 82% |
   | Confident-wrong rate | 7% | 0% |
   | Missed | 9 | 11 |
   | Correct abstentions | 7/8 | 8/8 |
   | Latency p50 / p95 | 1.6 s / 2.5 s | 1.5 s / 2.7 s |
   | Input tokens, text / image | 4,514 / 1,844 | 4,061 / 1,531 |

   Only 4 cases changed, each by one run in two, so the accuracy gain is within noise; the
   wrong answers turned into misses or hits, and the request is about 15% smaller. Every case
   is a 1080p display, where the whole screen was shrunk to 82%; on 1440p and 4K displays the
   crop keeps far more detail, which these cases don't measure.
8. [x] **The control under the pointer, and more about each control.** For spoken questions the
   snapshot says where the pointer is and the prompt names the control under it; the model uses
   it only for questions that don't name what they want ("what does this do?"), and still
   points at that control. Typed questions leave it out (the pointer is on Cue). Each control
   also carries its state (on, off, expanded, collapsed, selected), focus, keyboard shortcut and
   UIA help text (the tooltip of many icon-only buttons), read in the same cached UIA call
   (about 240 ms for 350 controls). Measured 2026-11-28, Haiku 4.5, effort low:

   | Metric | Cropped (30 × 2) | + pointer and control state (30 × 3) |
   |---|---|---|
   | Exact hit rate | 75% | 90% |
   | Correct overall | 78% | 91% |
   | Confident-wrong rate | 5% | 2% |
   | Missed | 10 | 6 |
   | Correct abstentions | 8/8 | 12/12 |
   | Latency p50 / p95 | 1.4 s / 2.7 s | 1.5 s / 2.4 s |
   | Input tokens, text | 4,169 | 4,255 |

   All four "what does this do?" cases now hit every time. The prompt line that limits the
   pointer to unnamed references matters: without it, the two Settings cases (pointer resting on
   Search) answered "Click Search". Run-to-run noise is about ±4 points (the same setup scored
   81% and 85%). The recorded cases predate state, focus, shortcut and help text, so those are
   in the app but not yet measured: re-record the suite to measure them.

   Each control's container ('in Menu "File"', from the boxes) was measured too and is off: it
   added 400 tokens and made pointing answers worse (the model picked neighbouring toggles). It
   stays as the `parents` eval variant.
   Left: `brave-zoom` (answers with Ctrl+Plus instead of the menu), `vscode-wrap` (picks More
   Actions over View), `switch-notepad` (wrong window, by design).
9. [x] **Windows Settings knowledge, Windows 10 and 11.** Real use (history) was full of Windows
   questions answered badly: "click the brightness icon in the tray" (there is none), "this is VS
   Code, open Settings" with nothing to click, made-up later steps ("Camera & microphone").
   `server/app/ai/windows_settings.py` holds 38 topics with their exact labels on each version;
   Electron sends the OS build, and a question that names a topic gets its rows, how to open
   Settings, and ready-made steps (Start → Settings → each label; or from the Settings page on
   screen). Topics that may mean the app in front (text size, dark mode, updates, language…)
   count only when the question names Windows or the PC, or the desktop or Settings is in front.
   A cropped snapshot keeps the taskbar's Start button in the element list. Measured 2026-11-29,
   Haiku 4.5, `shipped` variant, 6 new cases (`win-*` from VS Code, Brave and Notepad,
   `settings-*` from the Settings home page) plus the 5 Settings / text-size cases, × 3:

   | Metric | Before | With the reference |
   |---|---|---|
   | Exact hit rate | 60% | 97% |
   | Correct overall | 64% | 97% |
   | Confident-wrong rate | 9% | 0% |

   Before, brightness went to VS Code's Manage menu and the other `win-*` questions got "this is
   VS Code, not Settings" with no target. The whole suite (37 cases × 2) is at 92%. Labels are
   English; a Windows in another language gets the English path. Windows 11 rows are from
   documentation, not yet checked on a Windows 11 machine.

## Speed and cost

10. [ ] **First-answer latency.** The first question took 3.7 s, warm ones about 1 s.
   - Warm the model call up when Cue starts.
   - Build `sidecar.exe` as a folder (PyInstaller one-dir) instead of one file: it currently
     takes about 2 s to start.
   - Measure from talk-key release to the cursor moving, against the 2 s goal.
11. [ ] **Fewer guide re-checks.** Every stray click, or a pause after typing, costs a model call.
   Compare the app's element list before and after, and skip the call when nothing changed.

## Bigger accuracy projects: only once the evals point at them

Each is a large change. Start one only when the eval cases (item 2) show that Cue's misses come
from the problem it solves, and compare before and after on the same cases. Until then, the
cheaper fix comes first: a confidence field.

- [x] **Local OCR.** Windows' own OCR (`Windows.Media.Ocr`, the same API on Windows 10 and 11,
  offline, nothing bundled but ~1 MB of `winrt` bindings) reads the app's area of the composed
  image while UI Automation runs: about 20 ms for a dialog, 170–260 ms for a full VS Code window,
  hidden behind UIA's own time. Labels it finds join the element list as `OcrText`. Text in text
  boxes and documents is never added; apps with rich UIA only get short labels where no named
  control is, outside blocks of text (VS Code's unexposed code editor: 80 labels → 5). Redaction
  covers OCR text too (emails, the name above one, sensitive fields). On the 37 recorded cases,
  all rich-UIA apps, it adds 0–2 labels per case (Brave's "Learn more", dialog titles). Not yet
  measured where it matters: record cases from apps with poor UIA (Spotify, Discord, Figma,
  games) and compare `--variant no-ocr` with `shipped`.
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

12. [ ] **Deploy the server.** Packaged builds have no server URL (`PROD_URL` in `electron/api.cjs`),
   so an installed Cue can't answer anything. Production also needs a fixed `TOKEN_SECRET`, and
   Redis for rate limits once more than one instance runs.
13. [ ] **Code-sign the installer.** Gets past SmartScreen, and is required for UIAccess: the only
    way to draw Cue above Windows' own UI (Start menu, notification centre, tray flyouts).
14. [ ] **Test on real hardware** at 150 % scaling and with two monitors. Everything so far ran on
    one 1080p display at 100 %; mixed DPI is only unit-tested.
15. [ ] **Repeatable end-to-end test.** Turn the sandbox harness (Chrome DevTools remote debugging
    plus synthetic input, separate user data) into `npm run e2e`, so regressions like the
    invisible cursor are caught automatically.
