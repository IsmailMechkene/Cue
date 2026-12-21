# Design

| Document | Covers |
|---|---|
| [design-system.md](design-system.md) | Colour tokens (light and dark), type, spacing, radii, shadows, motion, CSS conventions |
| [logo.md](logo.md) | The logo idea, its files in `assets/logo/`, colours, sizes and usage rules |
| [screens.md](screens.md) | Every surface (main window, island, cursor overlay, guide, onboarding) and what it shows |

## Principles

- **The answer is on the screen, not in a panel.** Cue's cursor goes to the control; text stays
  short and next to it.
- **Two sides, never repeated.** The island at the top centre shows the user's side (what they
  said, what Cue is looking at, guide progress). The cursor shows Cue's side (the answer, the step
  to click). Nothing appears in both.
- **Calm by default.** One accent colour, short spoken sentences, motion that settles. Reduce
  motion turns every glide into a jump and stops loops.
- **Accessible.** Accent text meets 4.5:1 contrast on its backgrounds; every spoken answer is also
  a caption; keyboard-only use works (talk key, Ctrl twice, Escape).

## Seeing every surface

`npm run dev:gallery` opens a page with every surface and all seven cursor states side by side,
on mock data from `src/data/`.

Design tokens live in `src/styles/tokens.css`; each feature folder has one plain CSS file with
BEM-style class names. Colours, shadows and radii always come from tokens.
