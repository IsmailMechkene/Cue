# Requirements

## Functional requirements

| ID | Requirement | Priority | Status |
|---|---|---|---|
| F1 | The user can ask a question by holding a talk key (Ctrl + Alt by default; Right Ctrl, Right Alt, Caps Lock or F8 configurable) | Must | Done |
| F2 | Tap mode: first tap starts listening, second tap sends | Should | Done |
| F3 | The user can type a question in the main window or the island (Ctrl twice opens the island's Ask box) | Must | Done |
| F4 | Speech is transcribed live; partial words show while the user talks | Must | Done |
| F5 | Cue identifies the app under the pointer and reads its controls | Must | Done |
| F6 | Cue moves its cursor to the control to click and rings it | Must | Done |
| F7 | Cue speaks the answer and shows it as a caption | Must | Done |
| F8 | When the control can't be found, Cue says so instead of guessing | Must | Done |
| F9 | Questions that need no click get a plain spoken answer | Should | Done |
| F10 | Multi-step tasks run as a guide that advances on the user's click | Must | Done |
| F11 | Irreversible steps (delete, send, pay) wait for the user to confirm | Must | Done |
| F12 | Follow-up questions use the context of the current chat | Should | Done |
| F13 | "Show me again" replays the last pointing | Should | Done |
| F14 | Dictation: hold Ctrl + Win and the speech is typed where the text cursor is | Could | Done |
| F15 | History of questions and answers, searchable, filterable by app, clearable | Should | Done |
| F16 | Settings: talk key and mode, language, cursor size and position, theme, voice and speed, captions, reduce motion, open at login, privacy | Must | Done |
| F17 | First-run onboarding with microphone check and a live "Try it" | Should | Done |
| F18 | Pause Cue from the tray or the island | Should | Done |
| F19 | Natural voices, with Windows voices as offline fallback | Could | Done |
| F20 | Automatic updates | Could | Done |

## Non-functional requirements

| ID | Category | Requirement | How it is met |
|---|---|---|---|
| N1 | Performance | Model answer p50 ≤ 1.5 s; first words of the answer stream before targeting finishes | `say` is the first field of the structured output and is forwarded as it arrives (SSE) |
| N2 | Performance | Screen snapshot ≤ 400 ms | UI Automation, capture and OCR run in parallel; measured ≈ 300 ms |
| N3 | Performance | No lag added to the user's own clicks | No low-level mouse hook; clicks are polled only while a guide is on screen |
| N4 | Accuracy | Exact hit rate ≥ 85 % on the evaluation suite | 90 % measured (see `06-tests/evaluation.md`) |
| N5 | Privacy | Passwords, card fields and account details never leave the PC | Local redaction in the sidecar (see `04-ai-security/data-protection.md`) |
| N6 | Privacy | The server stores no screenshots, questions or transcripts | No database; logs hold method, path, status and latency only |
| N7 | Security | No API key in the client | Keys live on the server; the app holds only a signed device token |
| N8 | Security | Abuse of the AI endpoint is limited | Per-device token bucket, body size limit, input length limits |
| N9 | Accessibility | Reduce motion honoured (Settings and the Windows setting) | Glides become jumps, loops stop, fades ≤ 100 ms |
| N10 | Accessibility | Every answer is available as text as well as voice | Captions on by default; island shows the answer when captions are off |
| N11 | Compatibility | Windows 10 and 11, any DPI, several monitors | Per-monitor DPI awareness; one overlay per display |
| N12 | Reliability | A crash of the helper or the audio window doesn't stop the app | Sidecar restarted with backoff; audio window rebuilt |
| N13 | Maintainability | One contract for all three programs | `03-contracts/protocol.md`, mirrored by Pydantic models and JSDoc |
| N14 | Localisation | Questions and answers in the user's language | Language setting drives speech-to-text, the answer and the voice |
