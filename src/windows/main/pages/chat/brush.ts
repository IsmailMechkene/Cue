// The doodle easter egg's brush (CursorDoodle): turns a clean SVG path into a hand-drawn stroke.
// Pure except for sampling, which needs an SVGPathElement. Units are the doodle box's (240 × 180).

export interface BrushPoint {
  x: number;
  y: number;
  /** Distance along the stroke. */
  s: number;
  /** When the tip reaches this point, 0..1 of the drawing time. */
  t: number;
  /** Stroke width here: thin where the hand is quick and at the ends, fuller where it slows. */
  w: number;
  /** How sharply the stroke turns here, 0..1 (sparks fly off the sharp turns). */
  turn: number;
}

export interface Stroke {
  points: BrushPoint[];
  length: number;
}

/** Small seeded random, so one run's wobble is smooth and consistent across its frames. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STEP = 1.2;
const MAX_WIDTH = 3.6;
/** How much a tight turn slows the hand. */
const TURN_DRAG = 9;

/**
 * Samples \`path\` into a hand-drawn stroke: a slight smooth wobble, the whole drawing a touch
 * rotated and scaled (no two runs alike), a flick past the end, speed that eases off into turns
 * and picks up on straights, and width that follows the speed and tapers at both ends.
 */
export function buildStroke(path: SVGPathElement, random: () => number, center = { x: 120, y: 90 }): Stroke {
  const total = path.getTotalLength();
  const n = Math.max(8, Math.ceil(total / STEP));

  // The whole drawing: a little rotation and scale around the box centre.
  const angle = ((random() - 0.5) * 10 * Math.PI) / 180;
  const scale = 0.94 + random() * 0.12;
  const cos = Math.cos(angle) * scale;
  const sin = Math.sin(angle) * scale;
  const place = (x: number, y: number) => ({
    x: center.x + (x - center.x) * cos - (y - center.y) * sin,
    y: center.y + (x - center.x) * sin + (y - center.y) * cos,
  });

  // A smooth wobble across the stroke: two slow waves with random phases.
  const amp = 1.1 + random() * 0.6;
  const [f1, f2] = [1.5 + random() * 1.5, 4 + random() * 3];
  const [p1, p2] = [random() * Math.PI * 2, random() * Math.PI * 2];

  const raw: { x: number; y: number }[] = [];
  for (let i = 0; i <= n; i++) {
    const a = path.getPointAtLength((i / n) * total);
    const b = path.getPointAtLength(Math.min(total, (i / n) * total + 0.5));
    const tx = b.x - a.x || 1e-6;
    const ty = b.y - a.y;
    const len = Math.hypot(tx, ty) || 1;
    const u = i / n;
    const off = amp * (0.6 * Math.sin(u * f1 * Math.PI * 2 + p1) + 0.4 * Math.sin(u * f2 * Math.PI * 2 + p2));
    raw.push(place(a.x - (ty / len) * off, a.y + (tx / len) * off));
  }

  // The flick: carry on past the end along the last direction, curling slightly.
  const last = raw[raw.length - 1];
  const prev = raw[raw.length - 4] ?? raw[0];
  let dx = last.x - prev.x;
  let dy = last.y - prev.y;
  const dl = Math.hypot(dx, dy) || 1;
  dx /= dl;
  dy /= dl;
  const curl = (random() - 0.5) * 0.08;
  const flick = 9 + random() * 5;
  let fx = last.x;
  let fy = last.y;
  for (let d = STEP; d <= flick; d += STEP) {
    const ndx = dx * Math.cos(curl) - dy * Math.sin(curl);
    dy = dx * Math.sin(curl) + dy * Math.cos(curl);
    dx = ndx;
    fx += dx * STEP;
    fy += dy * STEP;
    raw.push({ x: fx, y: fy });
  }
  const flickStart = n;

  // Distance along, and how sharply it turns at each point (over a few points either side).
  const s: number[] = [0];
  for (let i = 1; i < raw.length; i++) s.push(s[i - 1] + Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y));
  const length = s[s.length - 1];
  const turn: number[] = raw.map((_, i) => {
    const a = raw[Math.max(0, i - 3)];
    const b = raw[i];
    const c = raw[Math.min(raw.length - 1, i + 3)];
    const a1 = Math.atan2(b.y - a.y, b.x - a.x);
    const a2 = Math.atan2(c.y - b.y, c.x - b.x);
    let d = Math.abs(a2 - a1);
    if (d > Math.PI) d = Math.PI * 2 - d;
    return Math.min(1, d / 1.2);
  });

  // Speed: slow to start, eases off into turns, quick on straights, fast through the flick.
  const speed = raw.map((_, i) => {
    const u = s[i] / length;
    const start = Math.min(1, 0.35 + u / 0.12);
    const turnDrag = 1 / (1 + TURN_DRAG * turn[i] * turn[i]);
    const flicking = i >= flickStart ? 1.7 : 1;
    return start * (0.35 + 0.65 * turnDrag) * flicking;
  });
  const time: number[] = [0];
  for (let i = 1; i < raw.length; i++) time.push(time[i - 1] + (s[i] - s[i - 1]) / ((speed[i] + speed[i - 1]) / 2));
  const duration = time[time.length - 1] || 1;
  const maxSpeed = Math.max(...speed);

  const points = raw.map((p, i) => {
    const slowness = 1 - speed[i] / maxSpeed;
    const head = Math.min(1, s[i] / (0.07 * length)) ** 0.6;
    const tail = Math.min(1, (length - s[i]) / (0.14 * length)) ** 0.9;
    return { x: p.x, y: p.y, s: s[i], t: time[i] / duration, w: Math.max(0.35, MAX_WIDTH * (0.55 + 0.45 * slowness) * head * tail), turn: turn[i] };
  });
  return { points, length };
}

/** The index of the last point the tip has passed at drawing time \`t\` (0..1). */
export function reached(points: BrushPoint[], t: number): number {
  let lo = 0;
  let hi = points.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (points[mid].t <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}
