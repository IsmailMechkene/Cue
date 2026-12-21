# 007: Send only the app, cropped to its windows

**Status:** Accepted

## Context
A full-screen screenshot can contain other apps: a chat, an email, a bank tab. Only the app being
asked about is needed.

## Decision
The sidecar keeps only pixels whose topmost window belongs to the app (its main window, open menus,
dialogs) or the taskbar; everything else is filled grey. Parts of the app covered by other windows
are filled from the app's own rendering (`PrintWindow`). The image is then cropped to the app's
windows plus a 12 px margin. On by default (Settings → Privacy → Share only the app).

## Consequences
- Other apps never reach the server.
- The image is shrunk less, so small controls stay readable; requests got about 15 % smaller.
- Measured on the evaluation suite: confident-wrong answers fell from 7 % to 0 %.
