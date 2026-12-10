export interface FittsTrial {
  mtMs: number;
  projPx: number;
  effDistPx: number;
}

export interface FittsResult {
  score: number;       // 0-100 layman control score
  throughput: number;  // bits/s (ISO 9241-9)
  meanMtMs: number;
  effectiveWidthPx: number;
  accuracyPct: number;
}

export interface TapResult {
  score: number;       // 0-100 layman endurance score
  avgRate: number;     // taps/s
  fatigueDecayPct: number;
  rhythmCvPct: number;
  windows: [number, number, number];
}

export interface HoldPoint {
  x: number;
  y: number;
  t: number;
}

export interface HoldResult {
  score: number;       // 0-100 layman steadiness score
  rmsPx: number;
  jitterVelPxPerSec: number;
  tremorResidualPx: number;
  insidePct: number;
}

export function scoreFitts(trials: FittsTrial[], misses: number): FittsResult {
  const n = trials.length;
  if (n < 2) {
    return { score: 0, throughput: 0, meanMtMs: 0, effectiveWidthPx: 0, accuracyPct: 0 };
  }
  const meanMtMs = trials.reduce((s, t) => s + t.mtMs, 0) / n;
  const meanMtSec = Math.max(0.05, meanMtMs / 1000);
  const meanDe = trials.reduce((s, t) => s + t.effDistPx, 0) / n;
  const meanProj = trials.reduce((s, t) => s + t.projPx, 0) / n;
  const variance = trials.reduce((s, t) => s + (t.projPx - meanProj) ** 2, 0) / (n - 1);
  const sdX = Math.max(2, Math.sqrt(variance));
  const we = 4.133 * sdX;
  const ide = Math.log2(meanDe / we + 1);
  const tp = ide / meanMtSec;
  const acc = (n / Math.max(1, n + misses)) * 100;
  const tpNorm = Math.min(100, (tp / 5.5) * 100);
  const score = Math.round(Math.max(10, Math.min(100, tpNorm * 0.65 + acc * 0.35)));

  return {
    score,
    throughput: Number(tp.toFixed(2)),
    meanMtMs: Math.round(meanMtMs),
    effectiveWidthPx: Number(we.toFixed(1)),
    accuracyPct: Number(acc.toFixed(1)),
  };
}

export function scoreRapidTap(tapTimesMs: number[], durationSec = 15): TapResult {
  // Early / middle / late thirds of the run, as taps per second.
  const third = (durationSec * 1000) / 3;
  const rate = (from: number, to: number) =>
    tapTimesMs.filter((t) => t >= from && t < to).length / (third / 1000);
  const w1 = rate(0, third);
  const w2 = rate(third, third * 2);
  const w3 = rate(third * 2, Infinity);
  const avgRate = tapTimesMs.length / durationSec;
  const decay = w1 > 0 ? ((w1 - w3) / w1) * 100 : 0;

  let cv = 0;
  if (tapTimesMs.length >= 3) {
    const itis: number[] = [];
    for (let i = 1; i < tapTimesMs.length; i++) itis.push(tapTimesMs[i] - tapTimesMs[i - 1]);
    const mean = itis.reduce((a, b) => a + b, 0) / itis.length;
    const sd = Math.sqrt(itis.reduce((a, b) => a + (b - mean) ** 2, 0) / (itis.length - 1));
    cv = mean > 0 ? (sd / mean) * 100 : 0;
  }

  const penalty = Math.max(0, decay) * 1.8;
  const speedBonus = Math.min(100, (avgRate / 5.5) * 100);
  const score = Math.round(Math.max(15, Math.min(100, (100 - penalty) * 0.7 + speedBonus * 0.3)));

  return {
    score,
    avgRate: Number(avgRate.toFixed(2)),
    fatigueDecayPct: Number(decay.toFixed(1)),
    rhythmCvPct: Number(cv.toFixed(1)),
    windows: [Number(w1.toFixed(1)), Number(w2.toFixed(1)), Number(w3.toFixed(1))],
  };
}

export function scoreHold(
  pts: HoldPoint[],
  cx: number,
  cy: number,
  targetRadius: number,
  durationSec = 10
): HoldResult {
  if (pts.length < 2) {
    return { score: 0, rmsPx: 0, jitterVelPxPerSec: 0, tremorResidualPx: 0, insidePct: 0 };
  }
  const sqSum = pts.reduce((s, p) => s + (p.x - cx) ** 2 + (p.y - cy) ** 2, 0);
  const rms = Math.sqrt(sqSum / pts.length);

  let pathLen = 0;
  for (let i = 1; i < pts.length; i++) {
    pathLen += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  }
  const jitterVel = pathLen / durationSec;

  let tremorSq = 0;
  for (let i = 0; i < pts.length; i++) {
    const start = Math.max(0, i - 2);
    const end = Math.min(pts.length - 1, i + 2);
    let mx = 0, my = 0;
    for (let j = start; j <= end; j++) {
      mx += pts[j].x;
      my += pts[j].y;
    }
    const cnt = end - start + 1;
    tremorSq += (pts[i].x - mx / cnt) ** 2 + (pts[i].y - my / cnt) ** 2;
  }
  const tremor = Math.sqrt(tremorSq / pts.length);
  const inside = (pts.filter((p) => Math.hypot(p.x - cx, p.y - cy) <= targetRadius).length / pts.length) * 100;
  const score = Math.round(Math.max(10, Math.min(100, 100 - rms * 2.2 - tremor * 12)));

  return {
    score,
    rmsPx: Number(rms.toFixed(1)),
    jitterVelPxPerSec: Number(jitterVel.toFixed(1)),
    tremorResidualPx: Number(tremor.toFixed(2)),
    insidePct: Number(inside.toFixed(1)),
  };
}

export function calcAsymmetryPct(rightVal: number, leftVal: number): number {
  const max = Math.max(Math.abs(rightVal), Math.abs(leftVal));
  if (max === 0) return 0;
  return Number(((Math.abs(rightVal - leftVal) / max) * 100).toFixed(1));
}

/**
 * Baseline drift: is the latest session average more than `sdLimit` standard
 * deviations below the mean of earlier sessions? Needs 3+ earlier sessions.
 */
export function baselineDrift(sessionAverages: number[], sdLimit = 1.5) {
  if (sessionAverages.length < 4) return { status: 'collecting' as const, needed: 4 - sessionAverages.length };
  const prior = sessionAverages.slice(0, -1);
  const latest = sessionAverages[sessionAverages.length - 1];
  const mean = prior.reduce((a, b) => a + b, 0) / prior.length;
  const sd = Math.sqrt(prior.reduce((a, b) => a + (b - mean) ** 2, 0) / (prior.length - 1)) || 1;
  const z = (latest - mean) / sd;
  return { status: z < -sdLimit ? ('drop' as const) : ('stable' as const), z: Number(z.toFixed(2)), mean, latest };
}
