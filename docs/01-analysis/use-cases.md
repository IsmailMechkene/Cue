# Use cases

## Actors

| Actor | Description |
|---|---|
| **User** | A person working in any Windows app who wants to know where a control is |
| **Target app** | The app the user is asking about (Excel, Settings, a browser…). Cue only reads it |
| **AI service** | Claude (Claude API or Amazon Bedrock), reached only through Cue's server |
| **Speech services** | Deepgram (speech-to-text) and ElevenLabs (text-to-speech), reached only through Cue's server |

## Use case diagram

```mermaid
flowchart LR
  user([User])
  subgraph Cue
    uc1(Ask by voice)
    uc2(Ask by typing)
    uc3(Follow a guide)
    uc4(Confirm an irreversible step)
    uc5(Dictate text)
    uc6(Replay an answer)
    uc7(Browse and clear history)
    uc8(Change settings)
    uc9(Pause Cue)
    uc10(Complete first-run setup)
  end
  ai([AI service])
  speech([Speech services])
  user --- uc1 & uc2 & uc3 & uc5 & uc6 & uc7 & uc8 & uc9 & uc10
  uc3 -. include .-> uc4
  uc1 --- speech
  uc1 --- ai
  uc2 --- ai
  uc3 --- ai
  uc5 --- speech
```

## Main use cases

### UC1: Ask by voice
- **Precondition:** Cue is running and not paused; the microphone is allowed.
- **Main flow:**
  1. The user points at the app and holds the talk key.
  2. Cue shows a waveform at the cursor and the user's words live in the island.
  3. The user releases the key. Cue reads the screen under the pointer.
  4. Cue sends the question and the redacted snapshot to its server, which asks the AI.
  5. The answer streams back: Cue speaks it and its cursor flies to the control and rings it.
  6. The cursor glides back to the user's pointer.
- **Alternative flows:**
  - 3a. The press was shorter than 250 ms, or another key was pressed with it (a shortcut): nothing is asked.
  - 5a. The answer needs no click: Cue only speaks.
  - 5b. The control isn't on screen: the cursor shakes and a grey bubble says so.
  - 5c. The answer has two or more steps: continue with UC3.
- **Postcondition:** the exchange is in the chat and, if Keep history is on, in the history.

### UC2: Ask by typing
Same as UC1 from step 3, started from the main window's composer or the island's Ask box (Ctrl
twice). The pointer position is not sent, since it is on Cue's own window.

### UC3: Follow a guide
- **Main flow:**
  1. Cue shows "Step 1 of N" and points at the first control.
  2. The user clicks inside the ring.
  3. Cue takes a new snapshot and asks the server where step 2 is on the new screen.
  4. Repeat until the last step; the guide ends with a short confirmation.
- **Alternative flows:**
  - 2a. The user clicks elsewhere or pauses 15 s: Cue re-checks the screen.
  - 3a. The screen already shows the step's result: Cue skips the step.
  - 3b. The screen no longer fits the plan: Cue re-plans from the current screen.
  - 1a. The step is irreversible: UC4 runs first.

### UC4: Confirm an irreversible step
Cue shows a banner ("This will delete…") and waits for Continue before pointing. Cancel ends the
guide.

### UC5: Dictate text
The user holds Ctrl + Win, speaks, and releases. The transcript is typed where the text cursor
is, as if typed on the keyboard. Nothing is sent to the AI.

### UC7: Browse and clear history
The user searches questions and answers, filters by app and clears the history. With Keep history
off, nothing is written to disk.

### UC8: Change settings
Every setting applies immediately and is saved in the user's profile folder (see `05-design/screens.md`
for the full list).

## User stories

| As a… | I want to… | So that… |
|---|---|---|
| user | ask "how do I…" without leaving my app | I don't lose my place searching the web |
| user | see *where* the control is on my own screen | I don't have to translate a text tutorial into clicks |
| user | be told when Cue can't find something | I'm not sent to the wrong control |
| user | be warned before a step that deletes or sends | a guide can't make me lose work |
| user | know that my passwords and email aren't sent anywhere | I can use Cue on my real accounts |
| user | turn off history and clear it | nothing I asked stays on the PC |
| user with reduced vision | have every answer spoken and captioned | I can follow either |
| user sensitive to motion | turn animations off | the moving cursor doesn't bother me |
