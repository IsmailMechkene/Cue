# Flows and states

## Ask by voice: sequence

```mermaid
sequenceDiagram
  actor U as User
  participant S as Sidecar (local)
  participant E as Electron main
  participant A as Audio window
  participant SV as Server (cloud)
  participant AI as Claude
  participant STT as Deepgram

  U->>S: holds talk key
  S->>E: talk_down
  E->>A: start mic
  E->>SV: WS /v1/transcribe (start)
  A-->>E: PCM16 chunks
  E-->>SV: audio frames
  SV-->>STT: audio
  STT-->>SV: partial text
  SV-->>E: {partial}
  U->>S: releases key
  S->>E: talk_up
  E->>SV: {stop}
  SV-->>E: {final}
  E->>S: snapshot(pointer)
  S-->>E: redacted image + element list
  E->>SV: POST /v1/ask
  SV->>AI: prompt + image + elements
  AI-->>SV: streamed JSON
  SV-->>E: event: say (deltas)
  SV-->>E: event: answer
  E->>S: element_rect(id)
  S-->>E: fresh bounds
  E->>U: cursor flies, ring, voice + caption
```

The snapshot is taken while speech-to-text finishes, and the answer's `say` text is spoken while
the target is still being resolved, so the steps overlap rather than add up.

## Guide: sequence

```mermaid
sequenceDiagram
  actor U as User
  participant E as Electron main
  participant S as Sidecar
  participant SV as Server

  E->>U: Step 1 of N, ring on control
  E->>S: watch_clicks(true)
  U->>S: click
  S->>E: click {x, y}
  alt click inside the ring
    E->>S: snapshot
    E->>SV: POST /v1/ask with guide {steps, index}
    SV-->>E: guide_status ready / done / off_track
    E->>U: Step 2 of N
  else click elsewhere or 15 s idle
    E->>S: snapshot
    E->>SV: re-check current step
  end
  E->>S: watch_clicks(false) at the end
```

## Cursor state machine

Owned by the main process (`electron/state.cjs`), pure and unit-tested. Renderers only draw the
state they're sent.

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> listening: talk_down
  listening --> idle: cancelled / too short
  listening --> thinking: talk_up
  idle --> thinking: typed question
  thinking --> speaking: answer, kind info
  thinking --> pointing: answer with a target
  thinking --> notFound: no target
  thinking --> guide: 2+ steps
  speaking --> idle
  pointing --> idle
  notFound --> idle
  guide --> guide: next step
  guide --> idle: done / cancelled
  idle --> dictating: dictate_down
  dictating --> idle: text typed
  dictating --> notFound: nothing heard
```

Not drawn, to keep the diagram readable: from any busy state a new talk press goes to
`listening` (or `dictating`) and a new typed question to `thinking`, so the user can always
interrupt. Any move not in the `TRANSITIONS` table is rejected.

## Answer handling

| Answer from the server | What the user sees |
|---|---|
| `steps` has 2 or more items | Guide mode, step 1 |
| `target` is a control in the snapshot, or a point | Cursor flies there, ring, voice and caption |
| `target` null and `kind: "info"` | Spoken answer in place |
| `target` null otherwise | Shake and a grey "can't find it" bubble |
| `irreversible: true` | Confirm banner before pointing |

## Data model (main process)

```mermaid
classDiagram
  class Settings {
    talkKey
    talkMode
    language
    voice
    speechRate
    cursorSize
    cursorPosition
    theme
    reduceMotion
    captions
    keepHistory
    hideSensitive
    shareOnlyApp
    shareUsage
  }
  class State {
    firstRunDone
    deviceToken
  }
  class HistoryEntry {
    question
    answer
    app
    time
    chatId
  }
  class Chat {
    id
    turns
    app
  }
  Chat "1" --> "*" HistoryEntry
```

Stored as JSON in the user's profile folder (`settings.json`, `state.json`, `history.json`),
written atomically (temp file + rename). History is capped at 500 entries.
