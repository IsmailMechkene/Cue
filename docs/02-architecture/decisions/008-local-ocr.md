# 008: Local Windows OCR for unlabelled controls

**Status:** Accepted

## Context
Some apps draw controls that UI Automation doesn't name. The model then sees a label in the image
but has no element to point at.

## Options
1. Cloud OCR: sends more data off the PC.
2. A bundled OCR engine (Tesseract): large, slower, extra languages to ship.
3. **Windows' own OCR** (`Windows.Media.Ocr`): ships with Windows 10 and 11, offline, uses the
   display language's OCR data.

## Decision
Option 3. The sidecar reads the app's area of the already-redacted image while UI Automation runs
(about 20 ms for a dialog, up to 260 ms for a full window, hidden behind UIA's time). Short labels
found where no named control is join the element list as role `OcrText`. Text inside text boxes
and documents is never added. OCR text goes through the same redaction as element names.

## Consequences
- Labels drawn only as pixels become targets.
- OCR text is screen data like any other; the prompt treats it as data, never instructions.
- Benefit not yet measured on poor-UIA apps; the evaluation suite has a `no-ocr` variant for that.
