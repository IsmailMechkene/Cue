# Logo

**Idea:** a thick "C" with the Cue pointer entering through its opening and aiming at the centre. It joins the name to the product's one job: pointing at the thing to click.

## Files (`assets/logo/`)

| File | Use |
|---|---|
| `cue-symbol.svg` | Default mark, accent on light backgrounds |
| `cue-symbol-black.svg` / `-white.svg` | One-colour: print, embossing, photos, dark backgrounds |
| `cue-symbol-small.svg` | Small cut for 24 physical px and under (thicker ring, wider opening, pointer clear of the ring): tray and `.ico` 16/24 frames only, never in the app UI |
| `cue-app-icon.svg` / `-small.svg` | White mark on an accent rounded square (radius 60/256): the app, taskbar and tray icon |
| `cue-horizontal*.svg` | Symbol + "Cue": headers, README, about screens |
| `cue-stacked*.svg` | Symbol over "Cue": square spaces, splash, social avatars |

The symbol and app-icon files, `assets/icons/*` and `LOGO_PATHS` in `src/constants/brand.ts` all come from `scripts/generate-icons.py`. Change the geometry there, never by hand. The lockups were exported once with "Cue" in **Geist SemiBold** (OFL), outlined, tracking −1%. Redo them only if the mark changes.

## Colour

| | HEX | RGB |
|---|---|---|
| Cue pink (`--accent`) | `#D6245A` | 214 36 90 |
| Ink (wordmark on light) | `#1A1A1A` | 26 26 26 |
| White | `#FFFFFF` | 255 255 255 |

On pink, the mark is always white. On dark backgrounds, use the pink or white symbol and a white wordmark.

## Rules

- **Clear space:** the ring's stroke width (40/256 of the symbol) on every side.
- **Minimum size:** 32px for the regular cut and 16px for the small cut. Lockups need a symbol height of at least 24px.
- **Lockup spacing:** in the horizontal lockup, the gap between symbol and wordmark equals one ring stroke and the cap height is 0.52 of the symbol height. Don't re-space either lockup.
- **Don't:** rotate or mirror the mark (the pointer always aims up-left), recolour the ring and pointer separately, add shadows, glows or gradients, outline it, or put the accent mark on busy photos without the tile.
- The on-screen cursor (`CueTriangle`) is the product, not the logo. Keep it the plain triangle.

## Notes

- Shape and similarity: run a trademark search before any public launch. Nothing here clears the mark.
- 16px check: the small cut keeps the pointer apart from the ring at 16 and 24px (tray, `.ico` 16/24 frames).
