# Protocol: Electron ⇄ sidecar ⇄ server

The Electron side is finished and tested against fakes. This file is the contract the Python
side has to meet. When the Python code changes a shape, update this file and the JSDoc in
`electron/*.cjs` together. `sidecar/cue_sidecar/protocol.py` and `server/app/ai/schema.py`
become the source of truth once they exist.

```
renderer ⇄ electron/main.cjs ─┬─ stdio JSON lines ─► sidecar   (local: keys, mouse, screen, UIA, redaction)
                              └─ HTTPS / WebSocket ─► server    (cloud: AI, speech-to-text, auth, limits)
```

All coordinates the sidecar sends or receives are **physical screen pixels** (the sidecar is
per-monitor DPI aware). Electron converts them to DIPs itself (`electron/coords.cjs`).

---

## 1. Sidecar (`sidecar/`, client: `electron/sidecar.cjs`)

### Launch
| Mode | Command | cwd |
|---|---|---|
| dev | `sidecar/.venv/Scripts/python.exe -u -m cue_sidecar` (falls back to `python` if there is no venv) | `sidecar/` |
| dev override | `CUE_PYTHON=<exe>` picks the interpreter. `CUE_SIDECAR_CMD=<file>` runs any `.py`, `.js` or `.exe` instead | the file's folder |
| packaged | `resources/sidecar.exe` (PyInstaller, see `package.json` → `build.extraResources`) | `resources/` |

Electron starts it when the app launches. If it exits, Electron restarts it with backoff (0.5 s → 30 s, reset after 10 s of healthy running). On quit, Electron closes **stdin**, so the sidecar must exit on EOF. It is killed after 1 s otherwise.

### Wire format
- One JSON object per line, UTF-8, `\n` terminated, flushed after every line.
- **stdout carries protocol messages only.** Logs go to stderr (Electron prints them prefixed `[sidecar]`).
- Writes from several threads (key hook, click watcher, request loop) must not interleave. Use one lock.

```jsonc
// Electron → sidecar
{"id": 7, "method": "snapshot", "params": {...}}
// sidecar → Electron: exactly one reply per request id
{"id": 7, "result": {...}}
{"id": 7, "error": {"code": "not_found", "message": "element e12 is gone"}}
// sidecar → Electron: unsolicited events (no id)
{"event": "talk_down", "data": {}}
```

An unknown method must return an `error` with code `unknown_method`. It must never crash the loop.

### Methods
| Method | Params | Result | Electron's timeout |
|---|---|---|---|
| `ping` | `{}` | anything, e.g. `{"ok": true}` | 3 s |
| `snapshot` | `{pointer: {x, y}, exclude_pids: int[], hide_sensitive: bool, prefer_pid?: int, only_app?: bool, crop_to_app?: bool, share_pointer?: bool, read_text?: bool}` | `Snapshot` (below) | 4 s |
| `zoom` | `{center: {x, y}, size?: int (400), prefer_pid?: int, only_app?: bool, hide_sensitive?: bool}` | `{image_png, image_size, region: Rect, scale}`: a full-resolution close-up around `center`, clipped to its display; same greying and redaction as `snapshot` (fields from the latest snapshot). Sends `captured` too | 4 s |
| `element_rect` | `{id: str}`, an id from the **latest** snapshot | `{rect: Rect}`, or error `not_found` | 0.8 s |
| `set_hotkey` | `{key: "CtrlAlt" \| "RightCtrl" \| "RightAlt" \| "CapsLock" \| "F8", mode: "hold" \| "tap"}` | `{"ok": true}` | 5 s |
| `type_text` | `{text: str (≤ 5000)}` | `{"ok": true, "typed": int}`, or error `modifiers_held` if Ctrl / Alt / Win / Shift stay down for 3 s | 5 s |
| `foreground_window` | `{}` | `{hwnd: int}` (0 if none) | 0.3 s |
| `focus_window` | `{hwnd: int}` | `{"ok": bool}` | 1 s |
| `set_paused` | `{paused: bool}` | `{"ok": true}` | 5 s |
| `watch_clicks` | `{enabled: bool}` (also turns `key` events on and off) | `{"ok": true}` | 5 s |

Notes:
- **`snapshot`**: the target window is the topmost visible window under or near `pointer` whose pid is **not** in `exclude_pids` (those are Cue's own processes, so typing in Cue's window asks about the app behind it). If none qualifies, use the foreground window. With `prefer_pid` (guides), that app's windows are used wherever the pointer is, falling back to the pointer rule if it has none. Elements come from the app's main window **and** its windows above it (an open menu, a dropdown, a dialog), up to 4. The `captured` event is sent the moment the screen has been grabbed. With `only_app` (default true), the image keeps only pixels whose topmost window is the app's or the taskbar; everything else is grey (48, 48, 48), and parts of the app's main window covered by other windows (Cue's own included) are filled from the app's own rendering (`PrintWindow`). Taskbar controls are added to `elements`. With `crop_to_app` (default true), the image is only the app's windows (main window, menus, dialogs) plus a 12 px margin, so a big display is shrunk less; `region` says where it is, and controls outside it are left out. A guide whose `prefer_pid` app has no window gets the whole display, so its taskbar button can be pointed at. With `share_pointer` (default true; Electron turns it off for typed questions, where the pointer is on Cue) the snapshot says where the pointer is, and the server tells the model which control is under it. With `read_text` (default true) Windows' own OCR (`Windows.Media.Ocr`, the same on Windows 10 and 11, offline) reads the app's area of the composed image while UI Automation runs, and the labels it adds become elements with role `OcrText` (after the UIA ones; `element_rect` has nothing to re-read for them, so their `rect` is used as is). Text inside text boxes and documents, prose, and labels UIA already has are left out; when the app exposes 20 or more named controls, only short labels where no named control is, outside blocks of text, are added; at most 80. Without an OCR language on the PC this is silently off. When `hide_sensitive` is true, blur sensitive areas and drop their `name` before replying, and hide account details: elements showing an email address, the name right above one (an account header) and every repeat of it, and the picture beside them are blurred, with the email or name in `name` and `help` replaced by `[private]`. When it is false, skip redaction.
- **`element_rect`** re-queries one element so pointing uses fresh bounds (the window may have moved). Electron falls back to the snapshot rect on error or timeout.
- **`set_hotkey` / `set_paused`** are sent once the sidecar answers `ping` (or emits `ready`), and again whenever they change. Defaults until then: `CtrlAlt`, `hold`, not paused. `CtrlAlt` means Ctrl and Alt held together, either side. Paused stops talking and dictating; Ctrl twice still sends `prompt`.
- **Chords** (`CtrlAlt`, and Ctrl + Win for dictation) start once both keys have been held 0.18 s with no other key: AltGr + e (Windows sends Ctrl + Alt for AltGr) or Ctrl + Alt + T never start. Another key while one is active sends `…_cancel`. When a chord starts, the sidecar presses the unassigned key 0xE8 so letting go of Win doesn't open Start and letting go of Alt doesn't focus a menu bar. The hook ignores 0xE8 and `VK_PACKET` (typed text) always, and other injected keys unless `CUE_SIDECAR_ALLOW_INJECTED=1`.
- **`type_text`** (dictation) waits until no modifier is held, then types into whatever has keyboard focus as Unicode `SendInput` (one line: newlines and tabs become spaces).
- **`foreground_window` / `focus_window`**: the island remembers the focused window before taking focus and gives it back on close. `focus_window` presses 0xE8 first, because Windows only lets the process behind the last input take the foreground; that is also how Ctrl twice can focus the island's Ask box. If Windows still refuses, it briefly attaches to the foreground window's input queue and tries again; `ok` is true only when the window really is in front.
- **`watch_clicks`** is enabled only while a guide is on screen. Keep the click watcher off otherwise. Never use a low-level mouse hook for it: the hook makes every click on the system wait for the sidecar.

### Events
| Event | Data | When |
|---|---|---|
| `ready` | `{}` | Optional, once the hooks are running. A successful `ping` counts as ready too |
| `talk_down` | `{}` | Hold mode: talk key pressed. Tap mode: 1st, 3rd, … tap. Ignore key auto-repeat. Send nothing while paused |
| `talk_up` | `{}` | Hold mode: talk key released. Tap mode: 2nd, 4th, … tap |
| `talk_cancel` | `{}` | Another key went down while the talk chord was held: it was a shortcut. Electron drops the press without asking |
| `dictate_down` | `{}` | Ctrl + Win held 0.18 s (no other key) |
| `dictate_up` | `{}` | Ctrl or Win released |
| `dictate_cancel` | `{}` | Another key went down while Ctrl + Win was held |
| `prompt` | `{}` | Ctrl pressed twice (each ≤ 0.3 s, ≤ 0.4 s apart, nothing else in between) |
| `click` | `{x, y, button: "left" \| "right" \| "middle"}` | Mouse **down**, only while `watch_clicks` is enabled |
| `key` | `{}` | Any key down other than the talk key, only while `watch_clicks` is enabled, at most every 0.5 s. Never says which key |
| `captured` | `{}` | During `snapshot`, right after the screen grab (Electron hides its overlays until then) |

Electron treats a press shorter than 250 ms as accidental and drops it.

### Shapes
```jsonc
Rect     = {"x": int, "y": int, "width": int, "height": int}          // physical px
Element  = {"id": str, "name": str, "role": str, "rect": Rect, "enabled": bool, "is_password": bool,
            // role "OcrText": text Windows OCR read on screen where UIA has no control
            // context, each empty when unknown:
            "parent": str,      // smallest named container around it, from the boxes: 'Menu "File"'
            "state": str,       // "on" | "off" | "mixed" | "expanded" | "collapsed" | "selected", comma-joined
            "help": str,        // UIA HelpText (≤ 80 chars; dropped for sensitive fields)
            "shortcut": str,    // UIA AcceleratorKey, else AccessKey
            "focused": bool}
Snapshot = {
  "app_name":   str,                // friendly name: "Excel", not "EXCEL.EXE"
  "pid":        int,                // the app's process id (0 if no window), for prefer_pid
  "display":    {"id": int, "bounds": Rect, "scale": float},   // bounds in physical px; scale = DPI factor (1.5 at 150 %)
  "image_png":  str,                // base64 PNG of that display, downscaled (longest side ≤ 1568), redacted
  "image_size": {"width": int, "height": int},
  "scale":      float,              // image px per physical px (e.g. 1568 / 3840)
  "elements":   Element[],          // ≤ 300, visible and on screen; ids stable within this snapshot only
  "region":     Rect | null,        // the screen area the image shows (physical px); null = display.bounds
  "pointer":    {"x": int, "y": int} | null   // the pointer (physical px) when inside the image and share_pointer is on
}
```
Electron maps a model point `(x, y)` in image pixels back with
`physical = (region ?? display.bounds).origin + (x, y) / scale` (`electron/geometry.cjs`, unit-tested).

---

## 2. Server (`server/`, client: `electron/api.cjs`)

Base URL: `CUE_SERVER_URL`, or `http://127.0.0.1:8000` in dev. Packaged builds have no default yet (`PROD_URL` in `api.cjs`).

### `POST /v1/device`
Request `{"app_version": str, "platform": "win32"}` → `200 {"token": str}`.
Electron calls it once and saves the token in `userData/state.json`.

### Auth on every other route
`Authorization: Bearer <token>`. The WebSocket sends `?token=<token>` instead, because Node's WebSocket can't set headers.
- `401` → Electron registers again **once** and retries.
- `429` with `Retry-After: <seconds>` → the user sees "Too many questions in a row".

### `POST /v1/ask`
```jsonc
AskRequest = {
  "question": str,                       // ≤ 2000 chars
  "snapshot": Snapshot | null,           // exactly what the sidecar returned; null if the sidecar is down
  "turns":    [{"question": str, "answer": str}],   // ≤ 4, oldest first: same chat, same app, < 10 min apart
  "guide":    {"steps": [str], "index": int}         // only when re-targeting step `index` of a guide (see below)
  "app":      str                                    // optional: the app the question is about (guides), when another may be in front
  "windows":  str                                    // optional: the OS build ("10.0.22631") or "10" / "11", for the Windows Settings reference
}
```
**Reply A, preferred:** `Content-Type: text/event-stream`
```
event: say
data: {"text": "Click "}          ← deltas; Electron appends them and shows the caption while you stream

event: say
data: {"text": "Export."}

event: answer
data: <Answer>                    ← exactly one, last

event: error                      ← instead of answer, if it failed
data: {"code": "...", "message": "..."}
```
Error codes: `upstream_auth` (the server's AI key was rejected), `upstream_busy`, `upstream_rejected`, `upstream_error`, `upstream_unreachable`. A model refusal is not an error: it comes back as an `info` answer that says so.
Bodies over `MAX_BODY_BYTES` get `413`; a malformed body gets FastAPI's `422`.
**Reply B:** plain `application/json` `<Answer>`. Accepted too, which is handy before streaming works.

```jsonc
Answer = {
  "say":          str,                                  // one or two short sentences, spoken and captioned
  "target":       {"element_id": str} | {"x": num, "y": num} | null,   // x, y in screenshot image px
  "irreversible": bool,                                 // delete / send / pay
  "steps":        [{"say": str, "target": Target | null, "irreversible": bool}],  // ≥ 2 → guide mode
  "kind":         "point" | "info",                     // optional; see below
  "follow_ups":   [str]                                 // optional: ≤ 3 questions to ask next, ≤ 48 chars each (chips under the island)
}
```
How Electron reacts:
| Answer | Cursor |
|---|---|
| `steps` has 2 or more items | guide mode, starting at step 1 |
| `target` resolves (element exists, or a point) | flies there, rings it, speaks `say` |
| `target: null` and `kind: "info"` | speaks `say` in place (a plain answer, nothing to click) |
| `target: null` otherwise | "can't find it": shake plus grey bubble with `say` |

An `element_id` that isn't in the snapshot counts as not found, so validate on the server first.

**Guide re-targeting.** For steps 2…n (and any re-check while a step is showing), Electron takes a fresh snapshot and sends the original `question`, `turns: []`, and `guide: {steps, index}`. The reply is an `Answer` for `steps[index]` on the **new** screen, plus `guide_status`:

| `guide_status` | Meaning | Electron |
|---|---|---|
| `ready` | the screen is where this step expects; `target` is the control, or null if it has to be revealed first | points at it; `say` (a hint) shows under the step when there's no target |
| `done` | the screen already shows this step's result | moves on to the next step |
| `off_track` | the screen no longer fits the plan | re-plans: a normal ask on the current screen, whose steps replace the rest of the guide |

`steps` is empty in that reply. A point (x, y) that lands on a control-sized element is returned as that element's `element_id`, so the ring fits it exactly.

### `WS /v1/transcribe?token=…`
```
client → {"type": "start", "language": "en-GB"}       text frame, first
client → <binary>                                      PCM16 LE, 16 kHz, mono; ~100 ms = 3200 bytes per frame
client → {"type": "stop"}                              text frame, talk key released
server → {"partial": "how do I exp"}                   any number; the FULL text so far, not a delta
server → {"final": "How do I export this?"}           exactly one, after stop
server → {"error": {"code": str, "message": str}}      instead of final
```
Error codes: `unauthorized`, `bad_request`, `stt_unconfigured`, `stt_auth`, `stt_unreachable`, `stt_error`. Talking past `STT_MAX_SECONDS` (30) ends the take as if `stop` arrived.
Electron closes the socket after `final` or `error`. Audio may start arriving within a few ms of `start`. An empty `final` ("") shows "I didn't catch that".

### `POST /v1/refine`
A second look when an answer's target is a point (x, y) rather than an element: Electron sends a
full-resolution close-up from the sidecar's `zoom`.
```jsonc
RefineRequest = {"question": str, "say": str, "image_png": str, "image_size": {"width": int, "height": int}}
RefineAnswer  = {"found": bool, "x": num | null, "y": num | null}   // close-up px, inside the image
```
Plain JSON. Errors: `502 {"error": {code, message}}` with the same codes as `/v1/ask`. Electron
keeps the first guess when this fails, says `found: false`, or takes longer than 3 s.

### `GET /v1/voices`
The natural voices on offer: those on the server's ElevenLabs account (My Voices), default first
(`ELEVENLABS_VOICE_ID`, else the first one). Cached for 10 minutes.
```jsonc
NaturalVoices = {"voices": [{"id": str, "name": str, "tone": str}], "default": str}
```
Errors as for `/v1/speak`. Electron shows no natural voices when this fails.

### `POST /v1/speak`
Natural speech (ElevenLabs, `eleven_flash_v2_5`) for what Cue says.
```jsonc
SpeakRequest = {"text": str,            // 1–2000 chars
                "voice": str,           // an id from GET /v1/voices; "" or unknown = the default voice
                "language": str,        // BCP 47, sent as language_code; every voice speaks every language
                "speed": num}           // 0.5–2, Settings → Speaking speed; clamped to ElevenLabs' 0.7–1.2
```
Reply: `200`, `content-type: audio/L16;rate=24000;channels=1`, raw PCM16 LE mono **streamed** (the
first chunk arrives in ~0.3 s), with `x-cue-voice` (the voice used) and `x-cue-sample-rate`.
Errors before any audio, as `{"error": {code, message}}`: `404 no_voice` (a language ElevenLabs
doesn't speak, or a voice not on the account), `503 tts_unavailable` (no `ELEVENLABS_API_KEY`, or
no voices), `502` `upstream_auth` / `upstream_error` / `upstream_unreachable`, `429 upstream_busy` /
`upstream_quota` (the month's free characters are used up). Electron then
speaks with a Windows voice instead, and skips the server for 60 s unless the error was `404`.
No rate limit beyond the device token: one call per answer or guide step.

### `GET /health`
`{"ok": true, "version": str}`. Not called by Electron yet.

---

## 3. Testing the Python side against Electron

- `npm run dev` with `CUE_SERVER_URL` set (or a server on `:8000`) uses the real pipeline. Until the sidecar exists, **Ctrl+Shift+Space** toggles talking. Without a sidecar, snapshots are `null`.
- `CUE_USER_DATA=<folder>` keeps a test run away from your real settings and history.
- `CUE_SIDECAR_CMD=path\to\fake.py` swaps in any sidecar that speaks section 1.
