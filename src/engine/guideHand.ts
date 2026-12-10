/**
 * Procedural guide hand. Builds the 21 MediaPipe landmarks from a GuideShape with
 * simple forward kinematics, so the same geometry drives both the animated guide
 * and the pose-matching unit tests.
 *
 * Frame matches MediaPipe's raw camera frame: x right, y down, z away from the
 * camera; the palm faces the camera; units are palm lengths (wrist → middle MCP).
 */
import { FINGERS, type Finger, type GuideShape, type Pt } from './handPose';

const MCP: Record<Finger, [number, number]> = {
  index: [0.3, -0.95],
  middle: [0.08, -1],
  ring: [-0.13, -0.95],
  pinky: [-0.32, -0.85],
};
const BONES: Record<Finger, [number, number, number]> = {
  index: [0.45, 0.27, 0.2],
  middle: [0.5, 0.3, 0.21],
  ring: [0.46, 0.28, 0.2],
  pinky: [0.36, 0.22, 0.18],
};
const FAN: Record<Finger, number> = { index: 6, middle: 1, ring: -4, pinky: -9 };
const THUMB_CMC: [number, number] = [0.2, -0.18];
const THUMB_BONES = [0.42, 0.32, 0.27];

const rad = (d: number) => (d * Math.PI) / 180;
const add = (a: Pt, b: Pt, k = 1): Pt => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k });
const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
const unit = (p: Pt): Pt => {
  const l = Math.hypot(p.x, p.y, p.z) || 1;
  return { x: p.x / l, y: p.y / l, z: p.z / l };
};

/**
 * @param side which hand (right hand has the thumb at +x in the raw camera frame)
 * @param opposeFinger fingertip the thumb touches (0–3), or a fraction for in-between frames
 */
export function guideLandmarks(s: GuideShape, side: 'right' | 'left' = 'right', opposeFinger: number | null = null): Pt[] {
  const pts: Pt[] = new Array(21);
  const wrist: Pt = { x: 0, y: 0, z: 0 };
  pts[0] = wrist;

  FINGERS.forEach((f, i) => {
    const base = 5 + i * 4;
    const a = rad(FAN[f] * (0.6 + 2.2 * s.spread));
    const d0: Pt = { x: Math.sin(a), y: -Math.cos(a), z: 0 };
    const toPalm: Pt = { x: 0, y: 0, z: -1 };
    const dir = (phi: number) => add({ x: d0.x * Math.cos(rad(phi)), y: d0.y * Math.cos(rad(phi)), z: 0 }, toPalm, Math.sin(rad(phi)));
    let p: Pt = { x: MCP[f][0], y: MCP[f][1], z: 0 };
    pts[base] = p;
    // In opposition the target finger curls to meet the thumb.
    const meet = opposeFinger != null && Math.round(opposeFinger) === i;
    const [m, pp, dd] = meet ? [s.mcp + 30, s.pip + 30, s.dip + 10] : [s.mcp, s.pip, s.dip];
    const angles = [m, m + pp, m + pp + dd];
    BONES[f].forEach((boneLen, j) => {
      p = add(p, dir(angles[j]), boneLen);
      pts[base + j + 1] = p;
    });
  });

  // Thumb
  const cmc: Pt = { x: THUMB_CMC[0], y: THUMB_CMC[1], z: -0.05 };
  pts[1] = cmc;
  const outA = rad(22 + 40 * s.thumbOut);
  let tdir = unit({ x: Math.sin(outA), y: -Math.cos(outA), z: -0.25 });
  const tucked = unit({ x: -0.5, y: -0.7, z: -0.55 });
  tdir = unit(lerp(tdir, tucked, s.thumbTuck));
  if (opposeFinger != null) {
    const i = Math.max(0, Math.min(3, Math.round(opposeFinger)));
    const target = add(pts[8 + i * 4], { x: 0, y: 0, z: -0.04 });
    const mcpJ = add(cmc, unit(lerp(tdir, unit(add(target, cmc, -1)), 0.5)), THUMB_BONES[0]);
    const ip = add(lerp(mcpJ, target, 0.5), { x: 0, y: 0, z: -0.12 });
    pts[2] = mcpJ;
    pts[3] = ip;
    pts[4] = target;
  } else {
    const bend = (k: number) => unit(lerp(tdir, tucked, Math.min(1, s.thumbTuck * 0.6 * k)));
    pts[2] = add(cmc, tdir, THUMB_BONES[0]);
    pts[3] = add(pts[2], bend(1), THUMB_BONES[1]);
    pts[4] = add(pts[3], bend(2), THUMB_BONES[2]);
  }

  // Wrist pitch: positive tips the fingers away from the camera (+z).
  const c = Math.cos(rad(s.wrist));
  const sn = Math.sin(rad(s.wrist));
  for (let k = 1; k < 21; k++) {
    const q = pts[k];
    pts[k] = { x: q.x, y: q.y * c + q.z * sn, z: -q.y * sn + q.z * c };
  }

  if (side === 'left') for (let k = 0; k < 21; k++) pts[k] = { ...pts[k], x: -pts[k].x };
  return pts;
}

export function blendShape(a: GuideShape, b: GuideShape, t: number): GuideShape {
  const m = (x: number, y: number) => x + (y - x) * t;
  return {
    mcp: m(a.mcp, b.mcp),
    pip: m(a.pip, b.pip),
    dip: m(a.dip, b.dip),
    spread: m(a.spread, b.spread),
    thumbOut: m(a.thumbOut, b.thumbOut),
    thumbTuck: m(a.thumbTuck, b.thumbTuck),
    wrist: m(a.wrist, b.wrist),
    oppose: b.oppose,
  };
}

/* ---------------- drawing ---------------- */

interface DrawOpts {
  stroke: string;
  fill: string;
  /** Mirror for the on-screen "mirror" view. */
  mirror?: boolean;
  /** Viewing angle in degrees; about -70 shows the hand side-on. */
  yaw?: number;
  /** Tucked or opposing thumb crosses in front of the palm. */
  thumbFront?: boolean;
  /** Keep what is already on the canvas (to layer two hands). Default false. */
  keep?: boolean;
  /** Hand size as a share of the canvas. Default 0.3. */
  zoom?: number;
}

export const VIEW_3Q = -26;
export const VIEW_SIDE = -72;
const VIEW_TILT = rad(14);

/** Draws the guide hand as line art (outlined capsules), in the logo's style. */
export function drawGuideHand(ctx: CanvasRenderingContext2D, pts: Pt[], w: number, h: number, o: DrawOpts) {
  const scale = Math.min(w, h) * (o.zoom ?? 0.3);
  const cx = w / 2;
  const cy = h * 0.68;
  const yaw = rad(o.yaw ?? VIEW_3Q);
  const project = (p: Pt) => {
    const x = o.mirror ? -p.x : p.x;
    const x1 = x * Math.cos(yaw) + p.z * Math.sin(yaw);
    const z1 = -x * Math.sin(yaw) + p.z * Math.cos(yaw);
    const y1 = p.y * Math.cos(VIEW_TILT) - z1 * Math.sin(VIEW_TILT);
    const z2 = p.y * Math.sin(VIEW_TILT) + z1 * Math.cos(VIEW_TILT);
    return { x: cx + x1 * scale, y: cy + y1 * scale, z: z2 };
  };
  const P = pts.map(project);
  const lineW = Math.max(1.5, scale * 0.022);
  const capsuleW = scale * 0.17;

  const capsule = (chain: number[], width: number) => {
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(P[chain[0]].x, P[chain[0]].y);
      for (const k of chain.slice(1)) ctx.lineTo(P[k].x, P[k].y);
    };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    path();
    ctx.strokeStyle = o.stroke;
    ctx.lineWidth = width + lineW * 2;
    ctx.stroke();
    path();
    ctx.strokeStyle = o.fill;
    ctx.lineWidth = width;
    ctx.stroke();
  };

  if (!o.keep) ctx.clearRect(0, 0, w, h);

  const wr = P[0];
  const half = scale * 0.3;

  const chains: { chain: number[]; width: number; z: number }[] = FINGERS.map((_, i) => {
    const b = 5 + i * 4;
    const chain = [b, b + 1, b + 2, b + 3];
    return { chain, width: capsuleW, z: Math.max(...chain.map((k) => P[k].z)) };
  });
  const thumb = { chain: [1, 2, 3, 4], width: capsuleW * 1.12, z: Math.min(...[3, 4].map((k) => P[k].z)) };
  const thumbInFront = !!o.thumbFront;

  // Palm: convex hull of wrist corners, knuckles and thumb base, grown by half a
  // finger width with round corners so fingers and thumb join it seamlessly.
  const inset = capsuleW / 2;
  const hull = convexHull([
    { x: wr.x - half + inset, y: wr.y },
    { x: wr.x + half - inset, y: wr.y },
    P[1], P[2], P[5], P[9], P[13], P[17],
  ]);
  const palm = () => {
    ctx.beginPath();
    hull.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    ctx.closePath();
  };

  const behind = chains.filter((c) => c.z > P[0].z + 0.02);
  const front = chains.filter((c) => c.z <= P[0].z + 0.02);
  for (const c of behind.sort((a, b) => b.z - a.z)) capsule(c.chain, c.width);
  if (!thumbInFront) capsule(thumb.chain, thumb.width);
  ctx.lineJoin = 'round';
  palm();
  ctx.fillStyle = o.stroke;
  ctx.fill();
  ctx.strokeStyle = o.stroke;
  ctx.lineWidth = capsuleW + lineW * 2;
  ctx.stroke();
  palm();
  ctx.fillStyle = o.fill;
  ctx.fill();
  ctx.strokeStyle = o.fill;
  ctx.lineWidth = capsuleW;
  ctx.stroke();
  // Forearm, drawn over the palm's lower edge so the wrist stays open
  ctx.lineWidth = lineW;
  ctx.strokeStyle = o.stroke;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(wr.x - half, wr.y);
  ctx.lineTo(wr.x - half * 1.05, h + 10);
  ctx.moveTo(wr.x + half, wr.y);
  ctx.lineTo(wr.x + half * 1.05, h + 10);
  ctx.stroke();
  ctx.fillStyle = o.fill;
  ctx.fillRect(wr.x - half + lineW / 2, wr.y, half * 2 - lineW, h);

  for (const c of front.sort((a, b) => b.z - a.z)) capsule(c.chain, c.width);
  if (thumbInFront) capsule(thumb.chain, thumb.width);
}

function convexHull(pts: { x: number; y: number }[]) {
  const p = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: typeof p = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: typeof p = [];
  for (const q of [...p].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}
