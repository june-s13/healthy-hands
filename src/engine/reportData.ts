/**
 * Everything the report shows, computed once from saved data so the screen and
 * the PDF always say the same thing.
 */
import type { HandSide, MotorRunRecord, PainLogRecord, TestType } from './storage';
import { baselineDrift, calcAsymmetryPct } from './metrics';
import { POSES, type PoseResult } from './handPose';
import { notableAnswers } from './checkinSurvey';
import { REGIONS } from './regions';

export const HANDS: HandSide[] = ['right', 'left'];
export const ASYM_FLAG = 20;
const DAY = 24 * 60 * 60 * 1000;

const TESTS: { id: TestType; name: string }[] = [
  { id: 'fitts', name: 'Control' },
  { id: 'tap', name: 'Endurance' },
  { id: 'hold', name: 'Steadiness' },
  { id: 'mirror', name: 'Range of motion' },
];

/** Session averages (chronological) for one test and hand. */
function sessions(runs: MotorRunRecord[], test: TestType, hand: HandSide) {
  const by = new Map<string, { t: number; sum: number; n: number }>();
  for (const r of runs) {
    if (r.testType !== test || r.hand !== hand) continue;
    const key = r.sessionId ?? String(r.id);
    const s = by.get(key) ?? { t: r.createdAt, sum: 0, n: 0 };
    s.sum += r.score;
    s.n++;
    s.t = r.createdAt;
    by.set(key, s);
  }
  return [...by.values()].sort((a, b) => a.t - b.t).map((s) => ({ t: s.t, v: Math.round(s.sum / s.n) }));
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const regionName = (id: string) => REGIONS.find((r) => r.id === id)?.label.toLowerCase() ?? id;
const ranked = (c: Record<string, number>) => Object.entries(c).sort((a, b) => b[1] - a[1]);
export const listCounts = (c: [string, number][], name = (k: string) => k.toLowerCase()) =>
  c.map(([k, n]) => (n > 1 ? `${name(k)} (${n})` : name(k))).join(', ');

export function buildReport(runs: MotorRunRecord[], logs: PainLogRecord[], now = Date.now()) {
  const tests = TESTS.map((t) => {
    const r = sessions(runs, t.id, 'right');
    const l = sessions(runs, t.id, 'left');
    const rv = r.at(-1)?.v ?? null;
    const lv = l.at(-1)?.v ?? null;
    const asym = rv != null && lv != null ? Math.round(calcAsymmetryPct(rv, lv)) : null;
    const lower: HandSide | null = rv != null && lv != null && rv !== lv ? (rv < lv ? 'right' : 'left') : null;
    return { ...t, r, l, rv, lv, asym, lower, drift: { right: baselineDrift(r.map((x) => x.v)), left: baselineDrift(l.map((x) => x.v)) } };
  });

  /** Latest camera session per hand, poses in the standard order. */
  const latestMirror = (hand: HandSide) => {
    const run = [...runs].reverse().find((r) => r.testType === 'mirror' && r.hand === hand);
    if (!run) return undefined;
    const saved = (run.rawMetrics.poses as PoseResult[] | undefined) ?? [];
    return {
      date: run.createdAt,
      neutralPitch: Number(run.rawMetrics.neutralPitch ?? 0),
      poses: POSES.map((p) => saved.find((r) => r.id === p.id)),
    };
  };
  const rom = { right: latestMirror('right'), left: latestMirror('left') };

  const recent = logs.filter((l) => l.createdAt > now - 30 * DAY);
  const count = (key: 'regions' | 'symptoms' | 'triggers', hand?: HandSide) => {
    const c: Record<string, number> = {};
    for (const l of recent) if (!hand || l.hand === hand) for (const v of l[key]) c[v] = (c[v] ?? 0) + 1;
    return c;
  };
  const lastSurvey = [...logs].reverse().find((l) => l.survey && Object.keys(l.survey).length);
  const symptoms = {
    checkins: recent.length,
    avgPain: recent.length ? (recent.reduce((a, l) => a + l.painLevel, 0) / recent.length).toFixed(1) : null,
    maxPain: recent.length ? Math.max(...recent.map((l) => l.painLevel)) : null,
    where: listCounts(ranked(count('regions')), regionName),
    noticed: listCounts(ranked(count('symptoms'))),
    worseWith: listCounts(ranked(count('triggers'))),
    survey: lastSurvey ? { date: lastSurvey.createdAt, notable: notableAnswers(lastSurvey.survey!) } : null,
    notes: recent.filter((l) => l.note).slice(-2).map((l) => ({ date: l.createdAt, text: l.note! })),
  };
  const regionCounts = { right: count('regions', 'right'), left: count('regions', 'left') };

  // Key findings: most important first, at most three.
  const findings: string[] = [];
  for (const t of tests)
    for (const h of HANDS) if (t.drift[h].status === 'drop') findings.push(`${t.name}, ${h} hand: latest set below usual baseline (${t.drift[h].z} SD).`);
  for (const t of tests)
    if (t.asym != null && t.asym >= ASYM_FLAG) findings.push(`${t.name}: ${t.lower} hand ${t.asym}% lower than the other.`);
  for (const h of HANDS) {
    const painful = rom[h]?.poses.filter((p) => p?.status === 'painful').map((p) => p!.name.toLowerCase());
    if (painful?.length) findings.push(`${cap(h)} hand: too painful to ${painful.length > 2 ? `do ${painful.length} of 9 poses` : `do ${painful.join(' or ')}`}.`);
  }
  if (symptoms.maxPain != null && symptoms.maxPain >= 7) {
    const n = recent.filter((l) => l.painLevel >= 7).length;
    findings.push(`Discomfort 7/10 or higher on ${n} ${n === 1 ? 'day' : 'days'} in the last 30 days.`);
  }
  if (lastSurvey?.survey && (lastSurvey.survey.night ?? 0) >= 3) findings.push('Woken at night by hand symptoms most nights.');

  /** Pointer tests with at least one result; range of motion has its own section. */
  const functionRows = tests.filter((t) => t.id !== 'mirror' && (t.rv != null || t.lv != null));
  const romHands = HANDS.filter((h) => rom[h]);
  /** Tests done with one hand only: which hand is missing, and for which tests. */
  const untested = HANDS.map((hand) => ({
    hand,
    tests: functionRows.filter((t) => (hand === 'right' ? t.rv : t.lv) == null),
  })).filter((u) => u.tests.length);

  return {
    tests,
    functionRows,
    rom,
    romHands,
    untested,
    symptoms,
    regionCounts,
    findings: findings.slice(0, 3),
    extraFindings: Math.max(0, findings.length - 3),
    has: {
      tests: functionRows.length > 0,
      rom: !!(rom.right || rom.left),
      symptoms: logs.length > 0,
      painMap: Object.keys(regionCounts.right).length + Object.keys(regionCounts.left).length > 0,
    },
    poses: POSES,
  };
}

export type ReportModel = ReturnType<typeof buildReport>;

const TEST_NOTES: Record<string, string> = {
  fitts: 'Control: speed and accuracy reaching targets.',
  tap: 'Endurance: tap rate over time.',
  hold: 'Steadiness: drift and tremor while following a target.',
};
/** One-line legend for only the tests that appear in the table. */
export const testLegend = (rows: { id: string }[]) => rows.map((r) => TEST_NOTES[r.id]).filter(Boolean).join(' ');

/** "1985-03-14" (date picker value) → "Mar 14, 1985" in the reader's locale. */
export function fmtBirthDate(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? fmtDate(new Date(+m[1], +m[2] - 1, +m[3]).getTime()) : '';
}

export const fmtDate = (t: number) => new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

/** Plain one-line statements about symptoms, shared by the screen and the PDF. */
export function symptomLines(s: ReportModel['symptoms'], painNow: number): string[] {
  return [
    s.avgPain != null
      ? `Discomfort: average ${s.avgPain}/10, highest ${s.maxPain}/10 over ${s.checkins} check-in${s.checkins === 1 ? '' : 's'}; ${painNow}/10 today.`
      : `Discomfort today: ${painNow}/10.`,
    s.where && `Location: ${s.where}.`,
    s.noticed && `Symptoms: ${s.noticed}.`,
    s.worseWith && `Worse with: ${s.worseWith}.`,
    s.survey && `Past week (${fmtDate(s.survey.date)}): ${s.survey.notable.length ? s.survey.notable.join('. ') : 'no moderate or worse answers'}.`,
    ...s.notes.map((n) => `Note ${fmtDate(n.date)}: "${n.text}"`),
  ].filter(Boolean) as string[];
}
