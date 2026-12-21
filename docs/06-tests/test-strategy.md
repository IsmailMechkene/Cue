# Test strategy

## Levels

| Level | What | Tool | Runs |
|---|---|---|---|
| Unit: desktop logic | State machine, guide logic, coordinate mapping, SSE parsing, island model, bubble placement | Vitest | `npm test`, every change |
| Unit: sidecar | Wire protocol, key hook, click watcher, displays and DPI, capture, compositing, UI Automation, OCR, redaction, snapshot building | pytest | `npm run test:sidecar` |
| Unit / API: server | Auth, `/v1/ask` event order, answer parsing and validation, refine, speech, transcription relay, Windows Settings reference | pytest + FastAPI `TestClient`, providers mocked | `npm run test:server` |
| Evaluation | Targeting accuracy against the real model on recorded cases | `server/evals/run_evals.py` | Before and after every prompt, snapshot, schema or model change (costs money) |
| Manual / exploratory | Click-through of real apps (Notepad, Explorer, VS Code, Brave, Settings, Paint) | Sandbox with a separate user profile | Before a demo or release |

The core rule: **pure logic is separated from Windows and network calls so it can be tested
without them.** `state.cjs`, `stepMatch.cjs`, `geometry.cjs` on the Electron side, and
`snapshot.build()`, `redact`, `ocr.segments()/merge()` in the sidecar take plain data in and
return plain data out. The live parts (hooks, capture, COM, HTTP) are thin wrappers around them.
External services (Claude, Deepgram, ElevenLabs) are mocked in tests; only the evaluation suite
calls the real model.

## Current results

Run on 21 December 2026, all passing:

| Suite | Files | Tests | Time |
|---|---|---|---|
| Desktop (Vitest) | 10 | 99 | 1.6 s |
| Sidecar (pytest) | 11 | 120 | 9.3 s |
| Server (pytest) | 8 | 105 | 19.1 s |
| **Total** | **29** | **324** | |

## What each suite covers

### Desktop (`tests/`)
| File | Covers |
|---|---|
| `state.test.ts` | Allowed and rejected cursor state transitions, sequence numbers |
| `guide.test.ts` | Advance on a click inside the target, skipping done steps, re-checks after stray clicks, typing and idle time, re-planning when off track (at most twice) |
| `geometry.test.ts` | Model image px → physical px → DIP, with crop regions and scaling |
| `sse.test.ts` | Server-sent event parsing across chunk boundaries |
| `island.test.ts` | Island hover, pin, unpin and focus rules |
| `placement.test.ts` | Caption and step bubble placement that stays on screen and off the target |
| `glide.test.ts`, `brush.test.ts` | Cursor glide and doodle animation maths |
| `format.test.ts`, `voiceMoods.test.ts` | Time formatting, voice grouping |

### Sidecar (`sidecar/tests/`)
| File | Covers |
|---|---|
| `test_protocol.py` | Every message shape round-trips through JSON; unknown method → error, loop survives |
| `test_hotkey.py` | Hold and tap modes, chords, shortcut detection, dictation chord, nothing sent while paused |
| `test_redact.py` | Sensitive fields blurred and names dropped; emails, account names and photos masked; other pixels untouched |
| `test_snapshot.py` | Element list, downscaling, crop region, pointer sharing, redaction applied |
| `test_ocr.py` | Grouping OCR words into labels, which labels join the list, redaction of OCR text |
| `test_compose.py`, `test_capture.py` | Only-the-app compositing, image encoding and scale |
| `test_displays.py` | Coordinate mapping at 100 %, 150 %, mixed DPI, negative-origin monitors |
| `test_uia.py`, `test_foreground.py`, `test_mouse.py` | Element filtering, app naming, click detection |

### Server (`server/tests/`)
| File | Covers |
|---|---|
| `test_auth.py` | Token issue and verify, forged tokens rejected, token bucket refill, `401` / `429` / `413` responses, provider settings |
| `test_ask.py` | SSE event order (`say` deltas then one `answer`), upstream errors, refusals as spoken answers, token required, how the prompt is built from the snapshot |
| `test_parse.py` | Fenced JSON, missing fields, unknown element ids, out-of-image points → safe fallback |
| `test_refine.py`, `test_speak.py`, `test_transcribe.py` | Close-up refinement, speech streaming and errors, transcription relay and caps |
| `test_windows_settings.py` | Topic matching and version-specific labels |
| `test_evals.py` | The evaluation scorer itself |

## Not covered yet

- An automated end-to-end test of the running app (`npm run e2e`)
- Real mixed-DPI and multi-monitor hardware (unit-tested only)
- A full run with live speech keys (Deepgram, ElevenLabs)
