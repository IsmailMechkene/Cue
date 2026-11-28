// The easter egg's drawings (CursorDoodle): single strokes in a 240 × 180 box, drawn from where
// the path starts. Kept to one continuous line each, so the cursor never jumps mid-drawing.

export interface Doodle {
  name: string;
  d: string;
}

export const DOODLE_BOX = { width: 240, height: 180 };

export const DOODLES: Doodle[] = [
  {
    // A loop-the-loop that flicks off to the top right, like a signature.
    name: 'loop',
    d: 'M24 128 C 56 126 84 92 104 74 C 126 54 156 66 146 96 C 138 120 104 122 104 98 C 104 68 150 50 178 44 C 196 40 208 36 220 26',
  },
  {
    // A question mark, the dot reached by a short hop down the stem.
    name: 'question',
    d: 'M86 68 C 84 38 112 24 134 30 C 160 38 162 68 142 82 C 126 94 120 102 120 118 C 120 126 120 132 120 138 C 119 144 121 146 120 150',
  },
  {
    // A five-point star in one stroke.
    name: 'star',
    d: 'M120 26 L 141 82 L 200 82 L 152 116 L 170 170 L 120 136 L 70 170 L 88 116 L 40 82 L 99 82 Z',
  },
  {
    // A heart, drawn from the bottom point and back.
    name: 'heart',
    d: 'M120 160 C 92 140 50 112 52 74 C 54 44 94 34 120 66 C 146 34 186 44 188 74 C 190 112 148 140 120 160',
  },
  {
    // A spiral winding out from the middle.
    name: 'spiral',
    d: 'M120 92 C 120 84 132 84 132 94 C 132 108 110 110 106 94 C 100 72 136 64 146 88 C 158 116 120 134 98 118 C 70 98 86 54 122 52 C 168 50 180 102 160 130',
  },
  {
    // Cue's own triangle, big, tip first.
    name: 'cue',
    d: 'M88 38 L 186 98 L 136 110 L 112 160 Z',
  },
];
