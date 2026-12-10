import { describe, it, expect } from 'vitest';
import { scoreFitts, scoreRapidTap, scoreHold, calcAsymmetryPct, baselineDrift } from './metrics';
import { buildFhirR4Bundle } from './fhir';

describe('Biomechanics & Clinical Analytics Engine', () => {
  it('computes positive Fitts throughput and bounded 0-100 score', () => {
    const res = scoreFitts(
      [
        { mtMs: 420, projPx: 3, effDistPx: 220 },
        { mtMs: 390, projPx: -4, effDistPx: 260 },
        { mtMs: 450, projPx: 2, effDistPx: 210 },
        { mtMs: 410, projPx: -2, effDistPx: 240 },
      ],
      1
    );
    expect(res.throughput).toBeGreaterThan(2);
    expect(res.score).toBeGreaterThanOrEqual(10);
    expect(res.score).toBeLessThanOrEqual(100);
  });

  it('detects positive fatigue decay when final window slows down', () => {
    const taps = [
      // W1: 20 taps in first 5s
      ...Array.from({ length: 20 }, (_, i) => i * 240),
      // W2: 15 taps
      ...Array.from({ length: 15 }, (_, i) => 5100 + i * 310),
      // W3: 10 taps
      ...Array.from({ length: 10 }, (_, i) => 10200 + i * 450),
    ];
    const res = scoreRapidTap(taps, 15);
    expect(res.fatigueDecayPct).toBeCloseTo(50, 0);
  });

  it('computes low RMS for steady centered hold', () => {
    const pts = Array.from({ length: 20 }, (_, i) => ({ x: 100 + (i % 2), y: 100, t: i * 500 }));
    const res = scoreHold(pts, 100, 100, 36, 10);
    expect(res.rmsPx).toBeLessThan(2);
    expect(res.score).toBeGreaterThan(85);
  });

  it('scales tap fatigue windows to shorter runs', () => {
    const taps = [...Array.from({ length: 10 }, (_, i) => i * 160), ...Array.from({ length: 5 }, (_, i) => 3400 + i * 300)];
    const res = scoreRapidTap(taps, 5);
    expect(res.windows[0]).toBeGreaterThan(res.windows[2]);
    expect(res.fatigueDecayPct).toBeGreaterThan(0);
  });

  it('flags a baseline drop beyond 1.5 SD only after enough sessions', () => {
    expect(baselineDrift([80, 82]).status).toBe('collecting');
    expect(baselineDrift([80, 82, 81, 79, 60]).status).toBe('drop');
    expect(baselineDrift([80, 82, 81, 79, 80]).status).toBe('stable');
  });

  it('calculates side-to-side asymmetry percentage accurately', () => {
    expect(calcAsymmetryPct(80, 60)).toBe(25);
  });

  it('builds a valid HL7 FHIR R4 Bundle with LOINC Observations', () => {
    const bundle = buildFhirR4Bundle({ rightControlAvg: 88, leftControlAvg: 80, painLevel: 3 });
    expect(bundle.resourceType).toBe('Bundle');
    expect(bundle.entry.length).toBe(3);
  });
});
