# 002: Python sidecar over stdio for Win32 work

**Status:** Accepted

## Context
Cue needs a low-level keyboard hook (Right Ctrl alone, key-up events), screen capture, UI
Automation, OCR and synthetic typing. Electron's `globalShortcut` has no key-up and can't bind a
lone modifier.

## Options
1. Node native addons: native rebuilds for every Electron upgrade.
2. A C# helper: strong Win32 support, a second toolchain.
3. **A Python helper** talking JSON lines over stdin/stdout.

## Decision
Option 3: `sidecar/`, packaged with PyInstaller as `sidecar.exe`. One JSON object per line,
request ids matched to replies, unsolicited events for keys and clicks. The wire contract is
`docs/03-contracts/protocol.md` §1.

## Consequences
- Electron stays free of native modules.
- The sidecar never opens a network connection, so redaction happens in a process that can't leak.
- Electron restarts it with backoff if it crashes (0.5 s → 30 s).
- `sidecar.exe` (one-file) takes about 2 s to start; a one-folder build would start faster.
