/**
 * Hand-pose geometry on MediaPipe's 21 hand landmarks.
 *
 *  0 wrist · thumb 1–4 (CMC, MCP, IP, tip) · index 5–8 · middle 9–12 · ring 13–16 · pinky 17–20
 *  (finger joints in order MCP, PIP, DIP, tip)
 *
 * Features use the world landmarks (metres, model-estimated 3D) so they do not
 * depend on how far the hand is from the camera.
 */

export interface Pt {
  x: number;
  y: number;
  z: number;
}

export const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const;
export type Finger = (typeof FINGERS)[number];
const BASE: Record<Finger, number> = { index: 5, middle: 9, ring: 13, pinky: 17 };
const THUMB_TIP = 4;

/** Bone connections for drawing the tracked skeleton. */
export const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];
export const FINGERTIPS = [4, 8, 12, 16, 20];

const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: Pt, b: Pt) => a.x * b.x + a.y * b.y + a.z * b.z;
const len = (a: Pt) => Math.hypot(a.x, a.y, a.z);
const cross = (a: Pt, b: Pt): Pt => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const norm = (a: Pt): Pt => {
  const l = len(a) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};
const deg = (r: number) => (r * 180) / Math.PI;
/** Angle between two vectors in degrees (0 = same direction). */
export const angleBetween = (a: Pt, b: Pt) => deg(Math.acos(Math.max(-1, Math.min(1, dot(norm(a), norm(b))))));

export interface FingerFlex {
  mcp: number;
  pip: number;
  dip: number;
}

export interface HandFeatures {
  flex: Record<Finger, FingerFlex>;
  /** Angle between index and pinky directions, degrees. */
  spread: number;
  /** Thumb tip distance from index MCP, in palm lengths. */
  thumbOut: number;
  /** Thumb tip distance to each fingertip, in palm lengths. */
  thumbTo: Record<Finger, number>;
  /** Hand pitch about the wrist, degrees. Positive = fingers tipped away from the camera. */
  pitch: number;
}

export function handFeatures(w: Pt[]): HandFeatures {
  const wrist = w[0];
  const palmLen = len(sub(w[9], wrist)) || 1;
  const palmNormal = norm(cross(sub(w[5], wrist), sub(w[17], wrist)));

  const flex = {} as Record<Finger, FingerFlex>;
  for (const f of FINGERS) {
    const b = BASE[f];
    const prox = sub(w[b + 1], w[b]);
    // MCP flexion = how far the proximal bone leaves the palm plane (ignores the natural finger fan).
    const mcp = deg(Math.asin(Math.min(1, Math.abs(dot(norm(prox), palmNormal)))));
    const pip = angleBetween(prox, sub(w[b + 2], w[b + 1]));
    const dip = angleBetween(sub(w[b + 2], w[b + 1]), sub(w[b + 3], w[b + 2]));
    flex[f] = { mcp, pip, dip };
  }

  const thumbTo = {} as Record<Finger, number>;
  for (const f of FINGERS) thumbTo[f] = len(sub(w[THUMB_TIP], w[BASE[f] + 3])) / palmLen;

  const up = sub(w[9], wrist);
  return {
    flex,
    spread: angleBetween(sub(w[8], w[5]), sub(w[20], w[17])),
    thumbOut: len(sub(w[THUMB_TIP], w[5])) / palmLen,
    thumbTo,
    pitch: deg(Math.atan2(up.z, -up.y)),
  };
}

/* ---------- fuzzy scoring helpers: 1 = fully in range, 0 = clearly out ---------- */

/** 1 when v ≤ ok, 0 when v ≥ bad. */
export const low = (v: number, ok: number, bad: number) => Math.max(0, Math.min(1, (bad - v) / (bad - ok)));
/** 1 when v ≥ ok, 0 when v ≤ bad. */
export const high = (v: number, bad: number, ok: number) => Math.max(0, Math.min(1, (v - bad) / (ok - bad)));
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
/** Geometric mean of joint scores: any clearly wrong joint still gives 0, but small misses don't compound. */
const all = (...xs: number[]) => xs.reduce((a, b) => a * b, 1) ** (1 / xs.length);
/** Mean of the best three fingers, so one stiff or badly tracked finger doesn't block the pose. */
const fingers = (f: HandFeatures, fn: (x: FingerFlex) => number) => {
  const v = FINGERS.map((k) => fn(f.flex[k])).sort((a, b) => b - a);
  return mean(v.slice(0, 3));
};
const avg = (f: HandFeatures, joint: keyof FingerFlex) => mean(FINGERS.map((k) => f.flex[k][joint]));

/* ---------- guide-hand shape (drawn by guideHand.ts) ---------- */

export interface GuideShape {
  mcp: number;
  pip: number;
  dip: number;
  /** 0 = fingers together, 1 = wide spread */
  spread: number;
  /** 0 = thumb resting along index, 1 = thumb out wide */
  thumbOut: number;
  /** 0 = straight, 1 = tucked across the fingers */
  thumbTuck: number;
  wrist: number;
  /** Thumb touches this fingertip (cycles in the guide animation). */
  oppose?: boolean;
}

export const RELAXED: GuideShape = { mcp: 8, pip: 12, dip: 8, spread: 0.25, thumbOut: 0.35, thumbTuck: 0, wrist: 0 };

/* ---------- the nine poses ---------- */

export interface PoseContext {
  /** Wrist pitch when the hand was upright, captured during the first poses. */
  neutralPitch: number;
  /** Thumb-to-fingertip progress for the opposition pose (0–4). */
  touched: number;
}

export interface PoseDef {
  id: string;
  name: string;
  /** One or two words for small labels. */
  short: string;
  cue: string;
  guide: GuideShape;
  /** 0–1 match for one frame. */
  score: (f: HandFeatures, ctx: PoseContext) => number;
  /** Range-of-motion number recorded at the best moment. */
  measure: (f: HandFeatures, ctx: PoseContext) => number;
  unit: string;
  /** Wrist pitch is sampled during this pose to set the neutral reference. */
  calibrates?: boolean;
  /** Smaller measure is better (e.g. residual bend in a straight hand). */
  lowerIsBetter?: boolean;
}

export const POSES: PoseDef[] = [
  {
    id: 'open',
    name: 'Open spread',
    short: 'Spread',
    cue: 'Palm to the camera. Stretch your fingers and thumb wide apart.',
    guide: { mcp: 0, pip: 0, dip: 0, spread: 1, thumbOut: 1, thumbTuck: 0, wrist: 0 },
    score: (f) =>
      Math.min(
        fingers(f, (x) => all(low(x.pip, 30, 65), low(x.dip, 35, 70))),
        high(f.spread, 15, 32),
        high(f.thumbOut, 0.45, 0.75)
      ),
    measure: (f) => f.spread,
    unit: '° spread',
    calibrates: true,
  },
  {
    id: 'straight',
    name: 'Straight hand',
    short: 'Straight',
    cue: 'Fingers straight and together, thumb resting alongside.',
    guide: { mcp: 0, pip: 0, dip: 0, spread: 0, thumbOut: 0.2, thumbTuck: 0, wrist: 0 },
    score: (f) => Math.min(fingers(f, (x) => all(low(x.mcp, 30, 55), low(x.pip, 30, 60), low(x.dip, 35, 65))), low(f.spread, 28, 45)),
    measure: (f) => avg(f, 'pip'),
    unit: '° PIP bend',
    calibrates: true,
    lowerIsBetter: true,
  },
  {
    id: 'hook',
    name: 'Hook fist',
    short: 'Hook',
    cue: 'Keep the knuckles straight and curl the fingertips down to touch the top of your palm.',
    guide: { mcp: 0, pip: 95, dip: 70, spread: 0, thumbOut: 0.2, thumbTuck: 0, wrist: 0 },
    score: (f) => fingers(f, (x) => all(low(x.mcp, 35, 60), high(x.pip, 40, 70), high(x.dip, 25, 45))),
    measure: (f) => avg(f, 'pip') + avg(f, 'dip'),
    unit: '° PIP+DIP',
  },
  {
    id: 'fist',
    name: 'Full fist',
    short: 'Fist',
    cue: 'Make a gentle full fist, thumb wrapped over the fingers.',
    guide: { mcp: 85, pip: 100, dip: 60, spread: 0, thumbOut: 0, thumbTuck: 1, wrist: 0 },
    score: (f) => fingers(f, (x) => all(high(x.mcp, 35, 58), high(x.pip, 50, 75), high(x.dip, 35, 55))),
    measure: (f) => avg(f, 'mcp') + avg(f, 'pip') + avg(f, 'dip'),
    unit: '° total flexion',
  },
  {
    id: 'tabletop',
    name: 'Tabletop',
    short: 'Tabletop',
    cue: 'Bend only at the big knuckles. Fingers stay straight, like a flat table.',
    guide: { mcp: 85, pip: 0, dip: 0, spread: 0, thumbOut: 0.25, thumbTuck: 0, wrist: 0 },
    score: (f) => fingers(f, (x) => all(high(x.mcp, 40, 62), low(x.pip, 30, 60), low(x.dip, 30, 60))),
    measure: (f) => avg(f, 'mcp'),
    unit: '° MCP bend',
  },
  {
    id: 'straightFist',
    name: 'Straight fist',
    short: 'Straight fist',
    cue: 'Bend the big and middle knuckles so your fingertips rest on your palm, fingertips straight.',
    guide: { mcp: 80, pip: 95, dip: 5, spread: 0, thumbOut: 0.2, thumbTuck: 0.3, wrist: 0 },
    score: (f) => fingers(f, (x) => all(high(x.mcp, 40, 62), high(x.pip, 50, 75), low(x.dip, 25, 45))),
    measure: (f) => avg(f, 'mcp') + avg(f, 'pip'),
    unit: '° MCP+PIP',
  },
  {
    id: 'oppose',
    name: 'Thumb to fingertips',
    short: 'Thumb touch',
    cue: 'Touch your thumb to each fingertip in turn: index, middle, ring, little.',
    guide: { mcp: 15, pip: 20, dip: 10, spread: 0.2, thumbOut: 0.5, thumbTuck: 0, wrist: 0, oppose: true },
    score: (_f, ctx) => ctx.touched / 4,
    measure: (_f, ctx) => ctx.touched,
    unit: 'of 4 fingertips',
  },
  {
    id: 'wristUp',
    name: 'Wrist up',
    short: 'Wrist up',
    cue: 'Rest your forearm still, palm to the camera. Tip your hand back so the fingers point away.',
    guide: { ...RELAXED, wrist: 45 },
    score: (f, ctx) => high(f.pitch - ctx.neutralPitch, 10, 35),
    measure: (f, ctx) => f.pitch - ctx.neutralPitch,
    unit: '° extension',
  },
  {
    id: 'wristDown',
    name: 'Wrist down',
    short: 'Wrist down',
    cue: 'Forearm still. Bend your hand forward so the fingers point toward the camera.',
    guide: { ...RELAXED, wrist: -45 },
    score: (f, ctx) => high(ctx.neutralPitch - f.pitch, 10, 35),
    measure: (f, ctx) => ctx.neutralPitch - f.pitch,
    unit: '° flexion',
  },
];

/** Fingertip the thumb should touch next in the opposition pose. */
export const OPPOSE_ORDER: Finger[] = ['index', 'middle', 'ring', 'pinky'];
/** Thumb tip within this many palm lengths of a fingertip counts as a touch. */
export const TOUCH_DIST = 0.28;

/* ---------- live matching: smoothing + forgiving hold ---------- */

/** Hold rules: start counting at `enter`, keep counting down to `keep`; dips shorter than `graceMs` only pause. */
export const HOLD = { enter: 0.75, keep: 0.6, needMs: 1200, graceMs: 400 };

export interface HoldState {
  holding: boolean;
  heldMs: number;
  dipMs: number;
}
export const freshHold = (): HoldState => ({ holding: false, heldMs: 0, dipMs: 0 });

export function stepHold(h: HoldState, match: number, dtMs: number): HoldState {
  if (!h.holding) return match >= HOLD.enter ? { holding: true, heldMs: dtMs, dipMs: 0 } : h;
  if (match >= HOLD.keep) return { holding: true, heldMs: h.heldMs + dtMs, dipMs: 0 };
  const dipMs = h.dipMs + dtMs;
  return dipMs > HOLD.graceMs ? freshHold() : { ...h, dipMs };
}

/**
 * Per-frame pose matcher. Smooths the tracked landmarks (MediaPipe's depth is noisy),
 * scores the pose, smooths the score, and runs the hold timer.
 */
export function createMatcher(landmarkAlpha = 0.4, scoreAlpha = 0.5) {
  let prev: Pt[] | null = null;
  let match = 0;
  let hold = freshHold();
  return {
    /** New pose: clear the score and hold, keep the smoothed hand. */
    resetPose() {
      match = 0;
      hold = freshHold();
    },
    /** Hand left the view. */
    lost() {
      prev = null;
    },
    step(world: Pt[], pose: PoseDef, ctx: PoseContext, dtMs: number) {
      prev = prev
        ? world.map((p, i) => ({
            x: prev![i].x + (p.x - prev![i].x) * landmarkAlpha,
            y: prev![i].y + (p.y - prev![i].y) * landmarkAlpha,
            z: prev![i].z + (p.z - prev![i].z) * landmarkAlpha,
          }))
        : world;
      const features = handFeatures(prev);
      match += (pose.score(features, ctx) - match) * scoreAlpha;
      hold = stepHold(hold, match, dtMs);
      return { features, hand: prev, match, holding: hold.holding, heldMs: hold.heldMs, done: hold.heldMs >= HOLD.needMs };
    },
  };
}

export type PoseStatus = 'matched' | 'partial' | 'skipped' | 'painful';

export interface PoseResult {
  id: string;
  name: string;
  status: PoseStatus;
  /** Best 0–1 match reached. */
  best: number;
  /** Range-of-motion measure at the best moment, rounded. */
  measure: number | null;
  unit: string;
  /** Hand position at the best moment: 21 landmarks, flattened, from normalizeHand(). */
  shape?: number[];
}

/** Wrist at the origin, palm length 1, rounded: compact enough to save with each pose. */
export function normalizeHand(w: Pt[]): number[] {
  const o = w[0];
  const palm = Math.hypot(w[9].x - o.x, w[9].y - o.y, w[9].z - o.z) || 1;
  return w.flatMap((p) => [p.x, p.y, p.z].map((v, i) => Math.round(((v - [o.x, o.y, o.z][i]) / palm) * 1000) / 1000));
}

/**
 * Puts a saved hand into the guide hand's frame: removes the person's own resting
 * wrist tilt (neutral pitch) and rolls it upright so it overlays the target pose.
 */
export function alignHand(flat: number[], side: 'right' | 'left', neutralPitch = 0): Pt[] {
  let pts: Pt[] = Array.from({ length: 21 }, (_, i) => ({ x: flat[i * 3], y: flat[i * 3 + 1], z: flat[i * 3 + 2] }));
  const a = (-neutralPitch * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  pts = pts.map((p) => ({ x: p.x, y: p.y * c + p.z * s, z: -p.y * s + p.z * c }));
  // Roll so the wrist → middle knuckle line matches the guide hand's.
  const target = Math.atan2(-1, side === 'right' ? 0.08 : -0.08);
  const roll = target - Math.atan2(pts[9].y, pts[9].x);
  const rc = Math.cos(roll);
  const rs = Math.sin(roll);
  return pts.map((p) => ({ x: p.x * rc - p.y * rs, y: p.x * rs + p.y * rc, z: p.z }));
}

/** Overall score: matched = 1, partial = best match, skipped = 0; painful poses are left out. */
export function mirrorScore(results: PoseResult[]) {
  const counted = results.filter((r) => r.status !== 'painful');
  if (!counted.length) return 0;
  const pts = counted.reduce((s, r) => s + (r.status === 'matched' ? 1 : r.status === 'partial' ? r.best : 0), 0);
  return Math.round((pts / counted.length) * 100);
}

/**
 * Picks the hand to score. MediaPipe sees the raw (unmirrored) camera frame,
 * where your right hand appears on the left side of the image.
 */
export function pickHand(imageHands: Pt[][], side: 'right' | 'left'): number {
  if (imageHands.length <= 1) return imageHands.length - 1;
  const xs = imageHands.map((h) => h[0].x);
  const leftmost = xs[0] <= xs[1] ? 0 : 1;
  return side === 'right' ? leftmost : 1 - leftmost;
}
