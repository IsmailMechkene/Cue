# 009: Physical pixels on the wire

**Status:** Accepted

## Context
Windows scales displays (100 %, 150 %…) and monitors can have different scales. Mixing physical
pixels and device-independent pixels (DIPs) makes the cursor land a few pixels off.

## Decision
The sidecar is per-monitor DPI aware and sends and receives **physical pixels only**. Electron
converts to DIPs in one place (`electron/coords.cjs`, `geometry.cjs`). A model point in image
pixels maps back with `physical = (region ?? display.bounds).origin + (x, y) / scale`.

## Consequences
- One conversion point, unit-tested at 100 %, 150 %, mixed DPI and negative-origin monitors.
- Not yet tested on real mixed-DPI hardware.
