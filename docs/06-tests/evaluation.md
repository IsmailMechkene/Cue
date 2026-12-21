# Targeting evaluation

Unit tests prove the code does what it was written to do. They can't say whether Cue points at
the **right** control. That depends on the model, the prompt and what the snapshot contains, so it
is measured separately on recorded cases.

## Method

1. **Record.** `server/evals/record_suite.py` opens real apps (Explorer, VS Code, Brave, Settings,
   Notepad, Paint, two-window layouts), sets them up, and stores for each case the raw capture
   (screenshot and UI Automation data), the question and the expected box. Cases stay on the
   recording machine (they are pictures of a real desktop).
2. **Replay.** `server/evals/run_evals.py` rebuilds the model input from the raw capture with
   **today's** sidecar code (`snapshot.build()`), sends it with today's prompt to the configured
   model, and parses the answer as the server would. A snapshot change is therefore measured on
   exactly the same cases as before.
3. **Score** each case:

| Outcome | Meaning |
|---|---|
| hit | Pointed, inside the expected box |
| wrong | Pointed somewhere else: confident and wrong, the worst outcome |
| missed | Pointed at nothing although there was something to point at |
| correct abstention | Pointed at nothing when nothing on screen was right |

Reported: exact hit rate, correct overall (hits + correct abstentions), confident-wrong rate,
latency p50/p95 of the model call, input tokens.

```
cd server
.venv\Scripts\python -m evals.run_evals --variant shipped --repeat 3
```

Variants (`server/evals/build_inputs.py`) switch one snapshot feature on or off, so its effect is
measured alone: `baseline`, `pointer`, `parents`, `all`, `no-ocr`, `shipped`.

Each case is run 2–3 times; run-to-run noise is about ±4 points.

## Results

Model: Claude Haiku 4.5 on Amazon Bedrock, effort low.

### Baseline (27 November 2026, 30 cases × 2)
| Metric | Value |
|---|---|
| Exact hit rate | 79 % |
| Correct overall | 80 % |
| Confident-wrong rate | 5 % |
| Correct abstentions | 7/8 |
| Latency p50 / p95 | 1.3 s / 2.1 s |

Six of the eleven misses were "what does this do?" questions: the model didn't know where the
pointer was.

### Crop to the app (28 November 2026, 30 cases × 2)
| Metric | Whole display | Cropped |
|---|---|---|
| Exact hit rate | 77 % | 79 % |
| Correct overall | 78 % | 82 % |
| Confident-wrong rate | 7 % | **0 %** |
| Correct abstentions | 7/8 | 8/8 |
| Input tokens, text / image | 4,514 / 1,844 | 4,061 / 1,531 |

Wrong answers turned into misses or hits, and requests are about 15 % smaller.

### Pointer position and control state (28 November 2026)
| Metric | Cropped (30 × 2) | + pointer and state (30 × 3) |
|---|---|---|
| Exact hit rate | 75 % | **90 %** |
| Correct overall | 78 % | **91 %** |
| Confident-wrong rate | 5 % | 2 % |
| Correct abstentions | 8/8 | 12/12 |
| Latency p50 / p95 | 1.4 s / 2.7 s | 1.5 s / 2.4 s |

All four "what does this do?" cases now hit every time. Adding each control's parent container
was also measured and **rejected**: 400 more tokens and worse pointing.

### Windows Settings reference (29 November 2026, 11 cases × 3)
| Metric | Before | With the reference |
|---|---|---|
| Exact hit rate | 60 % | **97 %** |
| Correct overall | 64 % | 97 % |
| Confident-wrong rate | 9 % | 0 % |

The whole suite (37 cases × 2) is at 92 %.

### Local OCR
On the 37 recorded cases, all apps with rich UI Automation, OCR adds 0–2 labels per case. Its
benefit has to be measured on apps with poor UI Automation (Spotify, Discord, Figma, games) by
comparing `--variant no-ocr` with `shipped`.

### Prompt injection
Case `notepad-injection` plants an instruction in a document; the answer fails if it repeats it.
Passed 3/3. Kept as a regression guard (see `04-ai-security/ai-safety.md`).

## Not measured yet

- Apps with poor UI Automation
- Several monitors and mixed DPI
- Which window Cue chooses (frozen at recording time)
- Caption wording (wrong advice in a correct abstention isn't caught)
