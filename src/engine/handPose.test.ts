import { describe, it, expect } from 'vitest';
import { POSES, RELAXED, OPPOSE_ORDER, TOUCH_DIST, HOLD, alignHand, createMatcher, freshHold, handFeatures, mirrorScore, normalizeHand, pickHand, stepHold, type PoseResult } from './handPose';
import { guideLandmarks } from './guideHand';

const ctx = { neutralPitch: 0, touched: 0 };

describe('Hand pose matching', () => {
  for (const side of ['right', 'left'] as const) {
    it(`each guide pose passes its own detector (${side} hand)`, () => {
      for (const pose of POSES.filter((p) => p.id !== 'oppose')) {
        const f = handFeatures(guideLandmarks(pose.guide, side));
        expect(pose.score(f, ctx), pose.id).toBeGreaterThanOrEqual(0.8);
      }
    });
  }

  it('tendon-glide poses do not match each other', () => {
    const glides = ['straight', 'hook', 'fist', 'tabletop', 'straightFist'];
    for (const a of glides) {
      const f = handFeatures(guideLandmarks(POSES.find((p) => p.id === a)!.guide));
      for (const b of glides.filter((x) => x !== a)) {
        expect(POSES.find((p) => p.id === b)!.score(f, ctx), `${a} scored as ${b}`).toBeLessThan(0.5);
      }
    }
  });

  it('a relaxed hand matches no wrist pose', () => {
    const f = handFeatures(guideLandmarks(RELAXED));
    expect(POSES.find((p) => p.id === 'wristUp')!.score(f, ctx)).toBe(0);
    expect(POSES.find((p) => p.id === 'wristDown')!.score(f, ctx)).toBe(0);
  });

  it('measures wrist pitch in degrees', () => {
    const f = handFeatures(guideLandmarks({ ...RELAXED, wrist: 40 }));
    expect(f.pitch).toBeCloseTo(40, 0);
  });

  it('detects each thumb-to-fingertip touch', () => {
    OPPOSE_ORDER.forEach((finger, i) => {
      const f = handFeatures(guideLandmarks(POSES.find((p) => p.id === 'oppose')!.guide, 'right', i));
      expect(f.thumbTo[finger]).toBeLessThan(TOUCH_DIST);
    });
  });

  it('scores a session and leaves painful poses out', () => {
    const r = (status: PoseResult['status'], best = 1): PoseResult => ({ id: 'x', name: 'x', status, best, measure: null, unit: '' });
    expect(mirrorScore([r('matched'), r('partial', 0.5), r('painful', 0)])).toBe(75);
    expect(mirrorScore([r('painful', 0)])).toBe(0);
  });

  it('picks the right hand from the left side of the raw frame', () => {
    const at = (x: number) => [{ x, y: 0, z: 0 }];
    expect(pickHand([at(0.8), at(0.2)], 'right')).toBe(1);
    expect(pickHand([at(0.8), at(0.2)], 'left')).toBe(0);
    expect(pickHand([at(0.5)], 'left')).toBe(0);
  });

  it('saves a hand compactly and aligns a tilted one back onto the guide', () => {
    for (const side of ['right', 'left'] as const) {
      const guide = guideLandmarks(POSES.find((p) => p.id === 'hook')!.guide, side);
      const roll = (20 * Math.PI) / 180;
      // Tilted 20°, pitched back 10°, in metres, offset in space: as a camera might see it.
      const pitched = guideLandmarks({ ...POSES.find((p) => p.id === 'hook')!.guide, wrist: 10 }, side);
      const seen = pitched.map((p) => ({
        x: 0.3 + (p.x * Math.cos(roll) - p.y * Math.sin(roll)) * 0.085,
        y: 0.1 + (p.x * Math.sin(roll) + p.y * Math.cos(roll)) * 0.085,
        z: 0.05 + p.z * 0.085,
      }));
      const back = alignHand(normalizeHand(seen), side, 10);
      // Within 3% of a palm length: tilt and roll are undone in sequence, not exactly inverted.
      const tol = 0.03;
      const palm = Math.hypot(guide[9].x, guide[9].y);
      back.forEach((p, i) => {
        expect(Math.abs(p.x - guide[i].x / palm), `${side} x${i}`).toBeLessThan(tol);
        expect(Math.abs(p.y - guide[i].y / palm), `${side} y${i}`).toBeLessThan(tol);
      });
    }
  });

  it('a brief dip pauses the hold instead of resetting it', () => {
    let h = freshHold();
    for (let i = 0; i < 20; i++) h = stepHold(h, 0.8, 33); // ~0.66 s held
    const before = h.heldMs;
    for (let i = 0; i < 6; i++) h = stepHold(h, 0.5, 33); // 0.2 s dip
    expect(h.holding).toBe(true);
    expect(h.heldMs).toBe(before);
    for (let i = 0; i < 20; i++) h = stepHold(h, 0.5, 33); // long dip
    expect(h.holding).toBe(false);
    expect(h.heldMs).toBe(0);
    expect(HOLD.enter).toBeGreaterThan(HOLD.keep);
  });
});

/* Seeded noise, sized like MediaPipe world landmarks from a webcam (depth noisiest). */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}
function gauss(r: () => number) {
  return Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());
}
/** Seconds until the pose completes (Infinity if it never does within `secs`). */
function timeToComplete(target: string, held: string, noiseXY: number, noiseZ: number, secs: number, seed = 7) {
  const r = rng(seed);
  const m = createMatcher();
  const pose = POSES.find((p) => p.id === target)!;
  const base = guideLandmarks(POSES.find((p) => p.id === held)!.guide, 'right');
  for (let k = 0; k < secs * 30; k++) {
    const pts = base.map((q) => ({ x: q.x + gauss(r) * noiseXY, y: q.y + gauss(r) * noiseXY, z: q.z + gauss(r) * noiseZ }));
    if (m.step(pts, pose, { neutralPitch: 0, touched: 0 }, 1000 / 30).done) return k / 30;
  }
  return Infinity;
}

describe('Pose completion under webcam noise', () => {
  const poses = POSES.filter((p) => p.id !== 'oppose').map((p) => p.id);
  for (const id of poses) {
    it(`${id} completes within 4 s when held`, () => {
      for (const seed of [1, 2, 3]) expect(timeToComplete(id, id, 0.03, 0.1, 4, seed), `seed ${seed}`).toBeLessThan(4);
    });
  }
  it('completes even with heavy noise', () => {
    for (const id of poses) expect(timeToComplete(id, id, 0.04, 0.15, 8), id).toBeLessThan(8);
  });
  it('a different tendon-glide pose never completes', () => {
    const glides = ['straight', 'hook', 'fist', 'tabletop', 'straightFist'];
    for (const target of glides) for (const held of glides.filter((g) => g !== target))
      for (const seed of [1, 2, 3])
        expect(timeToComplete(target, held, 0.03, 0.1, 6, seed), `${held} counted as ${target} (seed ${seed})`).toBe(Infinity);
  });
});
