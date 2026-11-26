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
2. [ ] **Targeting accuracy is unmeasured.** There are no eval cases. Record 15–20 with
   `server/evals/capture_case.py` across everyday apps (Excel, a browser, Settings, Explorer,
   VS Code), then run `run_evals.py` before every prompt or model change.
3. [ ] **Request Claude Haiku 5.5 on Bedrock.** It's listed in eu-north-1 but refused for this
   account (403). It costs about a tenth of Haiku 4.5. Compare both on the eval cases, then set
   `AI_MODEL=eu.anthropic.claude-haiku-5-5`.

## Accuracy and privacy

4. [ ] **Send only the app, not the whole screen.** Snapshots are the full display today, so other
   windows, chats and tabs go to the model too. Crop to the target app's windows (main window
   plus open menus and dialogs): better privacy, less noise for the model, smaller and cheaper
   requests.
5. [ ] **Second pass for coordinate answers.** Apps that expose no UI Automation tree (Electron
   apps such as Discord, games, canvas apps) rely on the model guessing x, y. Crop around the
   guess at full resolution and ask again to fix near-misses.
6. [ ] **Asking from Cue's main window.** The window covers the app in the screenshot, so the model
   may see Cue's chat instead of the app. Either fill the covered part from the app's own window
   image (`PrintWindow`), or send Cue to the tray while it answers.

## Speed and cost

7. [ ] **First-answer latency.** The first question took 3.7 s, warm ones about 1 s.
   - Warm the model call up when Cue starts.
   - Build `sidecar.exe` as a folder (PyInstaller one-dir) instead of one file: it currently
     takes about 2 s to start.
   - Measure from talk-key release to the cursor moving, against the 2 s goal.
8. [ ] **Fewer guide re-checks.** Every stray click, or a pause after typing, costs a model call.
   Compare the app's element list before and after, and skip the call when nothing changed.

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
