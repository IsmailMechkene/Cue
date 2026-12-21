# 001: UI Automation plus screenshot to find targets

**Status:** Accepted

## Context
Cue has to point at an exact control. A vision model given only a screenshot guesses pixel
coordinates, and a few pixels off on a 20 px icon is a miss.

## Options
1. Screenshot only: the model returns x, y.
2. Windows UI Automation (UIA) tree only: exact bounds, but many apps expose few or no elements.
3. **UIA element list plus screenshot**: the model picks an element id; coordinates are the fallback.

## Decision
Option 3. The sidecar sends up to 300 visible elements (id, role, name, box, state, shortcut,
help text) with the screenshot. The model answers with an `element_id` when one fits and x, y
otherwise. Electron re-queries the element's bounds just before pointing (`element_rect`).

## Consequences
- Pointing at a named control is exact, and the ring fits it.
- Apps with poor UIA (games, canvas apps, some Electron apps) fall back to coordinates. A second,
  full-resolution look (`zoom` + `/v1/refine`) corrects a point answer; OCR (ADR 008) adds labels.
- The element list costs about 4,000 input tokens per question.
