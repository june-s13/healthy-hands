import { describe, it, expect } from 'vitest';
import { buildReport, fmtBirthDate, symptomLines } from './reportData';
import { notableAnswers } from './checkinSurvey';
import type { MotorRunRecord, PainLogRecord } from './storage';

const run = (p: Partial<MotorRunRecord>): MotorRunRecord => ({
  createdAt: 1, sessionId: 's', hand: 'right', device: 'mouse', testType: 'fitts', score: 80, painLevel: 0, rawMetrics: {}, ...p,
});
const log = (p: Partial<PainLogRecord>): PainLogRecord => ({
  createdAt: Date.now(), hand: 'right', painLevel: 3, regions: [], symptoms: [], triggers: [], ...p,
});

describe('Brief survey', () => {
  it('lists moderate-or-worse answers, most severe first', () => {
    expect(notableAnswers({ numb: 3, grip: 2, night: 3, jar: 1 })).toEqual([
      'Severe: numbness, woken at night (most nights)',
      'Moderate: gripping small objects',
    ]);
    expect(notableAnswers({ jar: 1 })).toEqual([]);
  });
});

describe('Report model', () => {
  it('marks sections unavailable when nothing is recorded', () => {
    const m = buildReport([], []);
    expect(m.has).toEqual({ tests: false, rom: false, symptoms: false, painMap: false });
    expect(m.findings).toEqual([]);
  });

  it('flags a side-to-side difference and caps findings at three', () => {
    const runs = [
      run({ hand: 'right', score: 90, sessionId: 'a' }),
      run({ hand: 'left', score: 60, sessionId: 'b' }),
      run({ testType: 'tap', hand: 'right', score: 90, sessionId: 'c' }),
      run({ testType: 'tap', hand: 'left', score: 50, sessionId: 'd' }),
      run({ testType: 'hold', hand: 'right', score: 90, sessionId: 'e' }),
      run({ testType: 'hold', hand: 'left', score: 40, sessionId: 'f' }),
      run({ testType: 'mirror', hand: 'right', score: 70, sessionId: 'g', rawMetrics: { poses: [{ id: 'fist', name: 'Full fist', status: 'painful', best: 0, measure: null, unit: '' }] } }),
    ];
    const m = buildReport(runs, []);
    expect(m.findings).toHaveLength(3);
    expect(m.findings[0]).toBe('Control: left hand 33% lower than the other.');
    expect(m.extraFindings).toBe(1);
    expect(m.romHands).toEqual(['right']);
    expect(m.rom.right!.poses.find((p) => p?.id === 'fist')!.status).toBe('painful');
    expect(m.findings.join(' ')).not.toContain('Full fist');
  });

  it('writes plain symptom lines including survey answers', () => {
    const m = buildReport([], [log({ regions: ['wrist'], symptoms: ['Tingling'], triggers: ['Typing'], survey: { numb: 3 } })]);
    const lines = symptomLines(m.symptoms, 2);
    expect(lines[0]).toBe('Discomfort: average 3.0/10, highest 3/10 over 1 check-in; 2/10 today.');
    expect(lines).toContain('Location: wrist.');
    expect(lines.some((l) => l.includes('Severe: numbness'))).toBe(true);
    expect(m.has.painMap).toBe(true);
  });

  it('notes tests done with one hand only', () => {
    const m = buildReport([run({ hand: 'right' }), run({ testType: 'hold', hand: 'left', sessionId: 'h' })], []);
    expect(m.untested.map((u) => [u.hand, u.tests.map((t) => t.id)])).toEqual([
      ['right', ['hold']],
      ['left', ['fitts']],
    ]);
  });

  it('formats a picked birth date and ignores anything else', () => {
    expect(fmtBirthDate('1985-03-14')).toContain('1985');
    expect(fmtBirthDate('')).toBe('');
    expect(fmtBirthDate('14 Mar')).toBe('');
  });
});
