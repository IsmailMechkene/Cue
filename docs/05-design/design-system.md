# Design system

Source of truth: `src/styles/tokens.css`. This file summarises it.

## Colour

| Token | Light | Dark | Use |
|---|---|---|---|
| `--accent` | #D6245A | same | Cue cursor, primary buttons, my chat bubbles, toggle on, focus ring |
| `--accent-ink` | #A8123F | #FF6B93 | accent text and links (text only; ≥4.5:1 on `--card` and `--sel`) |
| `--accent-press` | #B8164A | same | hover/pressed accent fills under white text, accent text on white |
| `--bg` | #F5F5F7 | #161617 | page background |
| `--card` | #FFFFFF | #1E1E1E | windows, cards |
| `--ink` / `--ink2` | #1D1D1F / #6E6E73 | #F5F5F7 / #98989D | primary / secondary text |
| `--line` | rgba(0,0,0,.1) | rgba(255,255,255,.12) | 0.5px hairlines |
| `--side` | rgba(232,232,236,.85) | #262628 | main-window sidebar |
| `--fill` / `--fill2` | grey 12% / 24% | 24% / 36% | inputs, chips, Cue bubbles, open chat in the sidebar / segmented track |
| `--sel` | accent 12% | accent 24% | active nav item, hover on suggestions |
| `--stage` | #232325 | same | dark demo backdrops (`.stage-bg` adds a 16px dot grid) |
| `--ok` / `--ok-ink` | #28C840 / #1F8F3A | ink #30D158 | Ready dot / "Allowed" text |
| `--danger` | #D70015 | #FF453A | Clear history |
| `--overlay-surface` / `--overlay-ink2` | #3A3A3C / #C7C7CC | same | grey cursor bubble, confirm banner (always dark, they float over any app) |
| `--idle` | #8E8E93 | same | paused status dot |
| `--window-edge` | rgba(0,0,0,.22) | rgba(255,255,255,.16) | 1px outline around the frameless main window |
| `--scroll-thumb` / `-hover` | black 24% / 42% | white 26% / 44% | custom scrollbar thumb (global `::-webkit-scrollbar` in global.css: 12px gutter, 4px rounded thumb that widens to 6px on hover, no track or arrows) |

Theme: dark follows `prefers-color-scheme`. In Electron, Settings → Appearance sets `nativeTheme.themeSource` in the main process (`useAppTheme` → `theme:set`), which changes `prefers-color-scheme` for **every window** at once (onboarding, gallery, …; the main window and the island are always dark). In a plain browser it falls back to `<html data-theme="light|dark">` on the current page.

## Type

Geist (from `@fontsource/geist`, weights 400/500/600/700).
11px labels and meta, 13px body and controls, 15px titles and bubbles, 20–28px headings (700, letter-spacing −0.02em), hero `clamp(36px,6vw,56px)` at −0.035em.

## Shape and depth

Radii: 5 (segment), 6–7 (buttons, inputs), 10 (groups, cards), 12 (mock windows), 14 (`--window-radius`, the real frameless main window), 16–18 (bubbles, top-left 4 for Cue speech), 20 (composer), pills = half height.
Shadows: `--shadow-card`, `--shadow-window`.
Control heights: 22 (segmented), 24 (settings button), 28 (small buttons), 30 (nav, suggestions), 32 (primary), 40 (talk pill, text boxes, send).

## Logo

A thick C ring open to the lower right with the Cue pointer entering it. Rules, files and sizes: `docs/05-design/logo.md`. The on-screen cursor below stays the plain triangle.

## The Cue cursor

One accent triangle (`TRIANGLE_PATH`, 24×24 viewBox) with a pink glow. Its colour never changes; shape and motion show state:

idle drift · listening waveform · thinking tracing outline · speaking pulse + bubble · pointing fly + target ring · not-found shake + grey bubble · reduced motion fades between positions.

Keyframes are in `animations.css`. Every duration is divided by `--speed` (default 1).

## Icons

Lucide paths in `ICON_PATHS` (`constants/brand.ts`), drawn by `Icon` with a constant 1.5px line at any size (same as the window controls). Sizes: 16 (nav, buttons), 14 (small round buttons), 12 (inline chips, chevrons). Add new icons from Lucide, never hand-draw. The window controls use `lucide-react` directly (Minus, Square / Copy for restore, X) with `absoluteStrokeWidth` 1.5, at 14px (Square / Copy at 12px, as they fill their box).

## The island (and the main window)
Shared in `src/styles/island-theme.css`, used by the island and the main window. Always dark, whatever the theme: `.island-theme` re-points `--bg`, `--ink`, `--card`, `--line`, `--fill` … at the `--island-*` tokens, so reused pages render dark inside it.
- Surfaces: `--island-bg` (notch, live card, actions: black), `--island-surface` (panel, solid; the main window keeps a faint `--island-dots` grid), `--island-raised` / `-hover` (cards, buttons, selected rows), `--island-line` hairlines, `--island-edge` (idle sliver outline). Shadows: `--island-shadow` (panel), `--island-sliver-shadow`, `--island-pill-shadow`, `--island-tip-shadow`, `--island-chip-shadow`.
- State colours (indicator only, no glows): `--island-listen` (violet), `--island-dictate` (blue), `--island-think` (pink), `--island-speak` (rose). Each state also differs by shape (meter, drawing triangle, bars, warning) and its words, never by colour alone.
- Accents: `--island-primary` + `--island-primary-ink` (the one filled button: talk, send; solid, no gradient), `--island-accent-ink` (Show me again, current guide step), `--island-tint-*` (icon tiles: settings sections, main window nav).
- Shared classes: `.island-theme`, `.island-surface` (dot grid), `.island-round`, `.island-pill-btn`, `.island-tip` (tooltip from `data-tip`), `.island-talk`, `.island-input`, `.island-tile` (+ `--lg` and one modifier per section / page).
- Sizes (mirrored in `islandView.ts` and `electron/island.cjs`): everything from `--top` 4px (the notch's top edge); notch 30 × 10 (with Cue's 7px triangle), live card 200–460 wide (measured), panel 540 × 410, wide 820 × 520, `--island-radius` 20px on every corner.
- Motion: `--island-open-ms` 250 (scale 0.85 → 1, `--island-spring`), `--island-close-ms` 180, `--island-tab-ms` 160, `--island-fade-ms` 140, `--island-chip-in-ms` 200 (6px rise, 0.98 → 1), `--island-chip-out-ms` 130. Reduced motion: opacity only, ≤100ms, no loops.

## Layout and states

Page content is centred with a max width however wide the window gets: chat column and composer 720px, Settings and History 640px (`padding-inline: max(20px, calc((100% - Wpx) / 2))`).
Every button fades background and colour over .12s (global `button` rule). Clickable rows and cards get a `--fill` hover (`--fill2` on cards already filled). Keyboard focus: 2px accent outline on `button:focus-visible`; text fields show a 1px `--accent-soft` inset ring on their container (`:focus-within`).

## CSS conventions

Plain CSS, one file per feature folder, BEM-ish class names. Use tokens, not literals. State goes through attributes where it makes sense (`aria-checked`, `aria-current`).
