# Project charter

## Context

Desktop software keeps growing, and the controls people need are often a few menus deep. When
someone doesn't know where a setting is, they search the web, read a text answer written for a
different version of the app, and then have to find the control themselves. Text tutorials say
*what* to click but not *where* it is on the user's own screen.

## The product

**Cue** is a Windows 10/11 desktop assistant that adds a second cursor, a small accent triangle,
beside the user's pointer. The user holds a talk key and asks a question out loud ("how do I
export this as PDF?"). Cue looks at the app under the pointer, flies its cursor to the control to
click, draws a ring around it and says what to do, in voice and in a caption. Tasks that take
several clicks become **guides**: Cue points at step 1, waits for the user's click, reads the
screen again and points at step 2.

## Objectives

| # | Objective | Measured by |
|---|---|---|
| O1 | Point at the right control for a "how do I…" question | Exact hit rate on the evaluation suite (target ≥ 85 %) |
| O2 | Answer fast enough to feel like a conversation | Model latency p50 ≤ 1.5 s, end to end goal < 2 s |
| O3 | Never point confidently at the wrong thing | Confident-wrong rate ≤ 5 %; Cue says it can't find it instead |
| O4 | Protect what is on the user's screen | Sensitive fields and account details never leave the PC; no screenshot is stored |
| O5 | Work in any Windows app, not just a list of supported ones | UI Automation plus screenshot plus OCR, no app-specific code |

## Scope

**In scope**
- Voice and typed questions; spoken and captioned answers
- Pointing at one control, and multi-step guides with click-to-advance
- Confirmation before irreversible steps (delete, send, pay)
- Dictation (speech typed into the focused field)
- Chat history, settings, first-run onboarding, tray and the top-centre "island"
- Privacy controls: hide sensitive fields, share only the app, keep or clear history
- A cloud proxy server that holds the AI and speech keys
- Windows installer and auto-update

**Out of scope**
- macOS and Linux
- Clicking or typing *for* the user (Cue shows, the user acts)
- User accounts and payments
- Apps drawn above Windows' own shell (Start menu, notification centre) until the app is code-signed

## Stakeholders

| Role | Who |
|---|---|
| Product owner, developer | Ismail Mechkene |
| Academic supervisor | Course professor |
| Target users | Office workers, students and older users who know what they want to do but not where the control is |

## Constraints

- Windows only (UI Automation, Windows OCR and the low-level keyboard hook are Windows APIs)
- Screenshots leave the PC, so redaction has to happen locally, before the network
- API keys must never ship inside the installer
- Free or low-cost tiers for speech-to-text and text-to-speech
- Fixed deadline: 11 December 2026

## Deliverables

1. The Cue desktop app (Electron) and its Windows installer
2. The local helper (`sidecar.exe`, Python)
3. The cloud server (Python, FastAPI, Docker image)
4. Automated tests and an evaluation suite for targeting accuracy
5. This documentation: scoping, analysis, architecture, contracts, security, design, tests, guides

## Schedule

Weekly sprints from 8 October 2026, tracked in Jira (project SCRUM).

| Milestone | Content |
|---|---|
| M1 | UI built: main window, island, onboarding, cursor states, design system |
| M2 | Foundations: settings store, cursor state machine, per-display overlays, DPI mapping |
| M3 | Voice in: talk key, mic capture, streaming speech-to-text |
| M4 | Seeing the screen: capture, UI Automation, redaction |
| M5 | AI: proxy server, prompt, structured answers, streaming |
| M6 | Voice out, chat, guides, history |
| M7 | Evaluation suite and accuracy work (pointer context, crop to app, Windows Settings reference, OCR) |
| M8 | Packaging, auto-update, documentation, demo |

## Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Targeting accuracy too low | Product is useless | Evaluation suite from early on; every prompt or snapshot change is measured |
| DPI and multi-monitor bugs | Cursor points a few pixels off | All coordinates in physical pixels; mapping unit-tested at 100 %, 150 % and mixed DPI |
| Private data in screenshots | Loss of user trust, legal exposure | Local redaction, only the app is sent, server stores nothing (see `04-ai-security/`) |
| Prompt injection from screen text | Cue says or points at what a web page tells it to | Screen text marked as data; output validated against the snapshot |
| Cloud costs | Running costs grow with use | Rate limit per device, budget model, cached voices |
