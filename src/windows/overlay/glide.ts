// Pure motion for Cue's triangle (unit-tested). Two chained springs: a "lead" point chases the
// goal and the triangle chases the lead. One spring alone starts at full speed and looks stiff;
// chained, the move eases in, glides and settles, and a goal that changes mid-flight bends the
// path instead of restarting it.

export interface Vec { x: number; y: number }

export interface Glide {
  lead: Vec;
  leadVel: Vec;
  pos: Vec;
  vel: Vec;
}

/** Angular frequency (rad/s) of each spring and damping ratio: ~0.55 s to settle, no visible overshoot. */
export const GLIDE = { omega: 15, zeta: 0.9 } as const;
/** Close enough to call the move finished (px, px/s). */
export const SETTLE = { dist: 0.6, speed: 8 } as const;
/** A goal change bigger than this is a flight (the bubble waits for it); smaller ones just drift. */
export const FLIGHT_MIN_PX = 40;

export const at = (p: Vec): Glide => ({ lead: { ...p }, leadVel: { x: 0, y: 0 }, pos: { ...p }, vel: { x: 0, y: 0 } });

const MAX_STEP_S = 1 / 240;

function spring(p: Vec, v: Vec, goal: Vec, omega: number, zeta: number, dt: number) {
  const k = omega * omega;
  const c = 2 * zeta * omega;
  v.x += (k * (goal.x - p.x) - c * v.x) * dt;
  v.y += (k * (goal.y - p.y) - c * v.y) * dt;
  p.x += v.x * dt;
  p.y += v.y * dt;
}

/** Advances `g` by `dt` seconds toward `goal`, in small sub-steps so long frames stay stable. `boost` > 1 tightens it. */
export function step(g: Glide, goal: Vec, dt: number, boost = 1): Glide {
  const omega = GLIDE.omega * boost;
  let left = Math.min(dt, 0.1); // after a stall, don't teleport
  while (left > 0) {
    const h = Math.min(left, MAX_STEP_S);
    spring(g.lead, g.leadVel, goal, omega, GLIDE.zeta, h);
    spring(g.pos, g.vel, g.lead, omega, GLIDE.zeta, h);
    left -= h;
  }
  return g;
}

export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

/** True once the triangle has come to rest on `goal`. */
export function settled(g: Glide, goal: Vec): boolean {
  return (
    dist(g.pos, goal) < SETTLE.dist &&
    dist(g.lead, goal) < SETTLE.dist &&
    Math.hypot(g.vel.x, g.vel.y) < SETTLE.speed &&
    Math.hypot(g.leadVel.x, g.leadVel.y) < SETTLE.speed
  );
}

/** A slight lean into the direction of travel, in degrees. */
export function lean(g: Glide): number {
  return Math.max(-8, Math.min(8, g.vel.x / 160));
}
