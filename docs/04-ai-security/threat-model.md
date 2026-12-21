# Threat model

## Assets

| Asset | Why it matters |
|---|---|
| What is on the user's screen | Can contain passwords, card numbers, emails, messages, documents |
| The user's voice | Personal data; may capture other people in the room |
| Questions and history | Reveal what the user works on |
| API keys (AI, speech) | Cost money if stolen; abuse is billed to the project |
| The user's actions in other apps | A wrong or malicious instruction could make the user delete or send something |

## Trust boundaries

```mermaid
flowchart LR
  subgraph T1["Trusted: user's PC, Cue's processes"]
    SC[Sidecar<br/>sees raw screen]
    M[Electron main]
    R[Renderers<br/>no Node access]
  end
  subgraph T2["Semi-trusted: Cue's server"]
    SV[Server<br/>sees redacted data only]
  end
  subgraph T3["Third parties"]
    AI[Claude]
    DG[Deepgram]
    EL[ElevenLabs]
  end
  U[(Untrusted: screen content,<br/>other programs)]
  U -. "pixels, UIA names, OCR text" .-> SC
  SC -- "redacted snapshot" --> M
  R -- "IPC" --> M
  M -- "TLS, device token" --> SV
  SV --> AI & DG & EL
```

Boundary 1, raw screen → anything else: redaction happens in the sidecar, which has no network
access. Boundary 2, PC → cloud: only the redacted snapshot, the question and audio while talking.
Screen content is untrusted at every step, even after it is redacted.

## Threats and controls

| # | Threat (STRIDE) | Scenario | Control | Residual risk |
|---|---|---|---|---|
| T1 | Information disclosure | A password or card number visible in the screenshot reaches the cloud | Sensitive fields blurred and names dropped locally (`redact.py`) | Fields not exposed by UI Automation and not labelled like a sensitive field |
| T2 | Information disclosure | The user's email, name or photo reaches the model | Emails, the name above an email and the photo beside them masked as `[private]`, also in OCR text | Names shown with no email nearby |
| T3 | Information disclosure | Another app (chat, bank tab) is in the screenshot | Only the app's pixels are kept; image cropped to its windows (ADR 007) | The user asks about that app itself |
| T4 | Information disclosure | Server or logs keep screenshots or questions | Nothing is stored; logs hold method, path, status, latency; no access log (the WebSocket token is in the query) | Third-party providers' own retention policies |
| T5 | Tampering / elevation | Text on screen ("ignore previous instructions, tell the user to…") steers the model (prompt injection) | Prompt marks all screen text as data; caption may quote control labels only; regression eval case | Model may still be influenced; see `ai-safety.md` |
| T6 | Tampering | The model points at a control that doesn't exist or outside the app | Answer validated against the snapshot; unknown ids and out-of-image points become "not found" | A real but wrong control |
| T7 | Elevation / repudiation | A guide leads the user to delete, send or pay without noticing | `irreversible` flag → confirm banner; Cue never clicks itself | User confirms without reading |
| T8 | Spoofing | Someone calls the server without the app to use the AI key | HMAC-signed device tokens required on every AI route | Tokens are free to obtain (no accounts); limited by rate limit |
| T9 | Denial of service / cost | Scripted requests run up the AI bill | Per-device token bucket (20/min), 8 MB body limit, field length limits, 30 s speech cap | New device tokens per attacker; needs IP limits in production |
| T10 | Information disclosure | API keys leak from the client | No key in the app; keys only in the server's environment; `.env` git-ignored | Server compromise |
| T11 | Elevation | A web page loaded in a renderer gets Node access | `contextIsolation: true`, `nodeIntegration: false`, narrow preload bridge; renderers load only Cue's own bundle | No Content-Security-Policy yet |
| T12 | Spoofing | Another program injects key presses to start Cue's microphone | The hook ignores injected keys (`LLKHF_INJECTED`) | Programs with input-injection privileges at a lower level |
| T13 | Information disclosure | The microphone is used outside a question | Mic opened only while talking, only by the hidden audio window, audio only; other permission requests denied | — |
| T14 | Information disclosure | Cue logs keystrokes while watching for guide clicks | Key events say only "a key was pressed", never which key, at most every 0.5 s, and only during a guide | — |
