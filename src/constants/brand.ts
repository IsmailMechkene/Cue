/** Cue accent colour. Keep in sync with --accent in styles/tokens.css. */
export const ACCENT = '#D6245A';

/** The Cue triangle, drawn in a 24×24 viewBox. Used by the cursor, logo and bubbles. */
export const TRIANGLE_PATH = 'M5 3.5L20 10.2L12.6 12.6L10.2 20Z';

/** Stroke icon paths (24×24 viewBox). */
export const ICON_PATHS = {
  chat: 'M4 5h16v11H8l-4 4z',
  history: 'M12 7v5l3 2M3.5 12a8.5 8.5 0 1 0 2.5-6M3 4v4h4',
  guides: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM9 8h6',
  settings: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  send: 'M12 19V5M5 12l7-7 7 7',
  replay: 'M3 12a9 9 0 1 0 3-6.7M3 4v4h4',
  chevronDown: 'M7 10l5 5 5-5',
} as const;
