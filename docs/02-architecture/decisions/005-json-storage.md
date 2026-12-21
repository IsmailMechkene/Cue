# 005: JSON files for settings and history

**Status:** Accepted

## Context
Cue stores settings, a little state (first run done, device token) and the question history.

## Options
1. **JSON files** in Electron's `userData` folder.
2. SQLite (`better-sqlite3`): a native module, search built in.

## Decision
JSON: `settings.json`, `state.json`, `history.json`. Writes are debounced and atomic (temp file then
rename), settings are validated against allowed values with defaults, and history is capped at 500
entries. With Keep history off, history is never written.

## Consequences
- No native module; files are readable for support.
- Search is done in memory, which is fine at 500 entries. SQLite becomes worth it if history grows.
