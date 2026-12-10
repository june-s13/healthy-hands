/**
 * Brief 8-question hand and wrist survey, adapted from QuickDASH and the BCTQ
 * symptom scale. Not a validated instrument, so it is not scored: the report
 * lists the notable answers instead.
 */

export const SCALES = {
  difficulty: ['None', 'Mild', 'Moderate', 'Severe', 'Unable'],
  severity: ['None', 'Mild', 'Moderate', 'Severe', 'Extreme'],
  frequency: ['Never', 'Rarely', 'Some nights', 'Most nights', 'Every night'],
} as const;

export interface SurveyItem {
  id: string;
  /** Question as shown in the check-in. */
  q: string;
  /** Short name for the report. */
  short: string;
  scale: keyof typeof SCALES;
}

export const SURVEY_GROUPS: { label: string; items: SurveyItem[] }[] = [
  {
    label: 'How hard was it to…',
    items: [
      { id: 'jar', q: 'Open a tight jar', short: 'opening a jar', scale: 'difficulty' },
      { id: 'carry', q: 'Carry a shopping bag', short: 'carrying a bag', scale: 'difficulty' },
      { id: 'grip', q: 'Grip small things like keys or a pen', short: 'gripping small objects', scale: 'difficulty' },
    ],
  },
  {
    label: 'How much did you have…',
    items: [
      { id: 'pain', q: 'Hand or wrist pain in the day', short: 'daytime pain', scale: 'severity' },
      { id: 'numb', q: 'Numbness', short: 'numbness', scale: 'severity' },
      { id: 'tingle', q: 'Tingling, pins and needles', short: 'tingling', scale: 'severity' },
      { id: 'weak', q: 'Weakness in the hand or wrist', short: 'weakness', scale: 'severity' },
    ],
  },
  {
    label: 'How often…',
    items: [{ id: 'night', q: 'Did pain, numbness or tingling wake you?', short: 'woken at night', scale: 'frequency' }],
  },
];

export const SURVEY_ITEMS = SURVEY_GROUPS.flatMap((g) => g.items);

/** Answers are 0–4 (index into the item's scale). */
export type SurveyAnswers = Record<string, number>;

/**
 * Answers at "moderate" (2) or above, most severe first, e.g.
 * ["Severe: numbness", "Moderate: gripping small objects, woken at night (some nights)"].
 */
export function notableAnswers(a: SurveyAnswers): string[] {
  const out: string[] = [];
  for (const level of [4, 3, 2]) {
    const items = SURVEY_ITEMS.filter((i) => a[i.id] === level);
    if (!items.length) continue;
    const names = items.map((i) => (i.scale === 'frequency' ? `${i.short} (${SCALES.frequency[level].toLowerCase()})` : i.short));
    const label = level === 4 ? 'Extreme or unable' : level === 3 ? 'Severe' : 'Moderate';
    out.push(`${label}: ${names.join(', ')}`);
  }
  return out;
}

export const answeredCount = (a: SurveyAnswers) => SURVEY_ITEMS.filter((i) => a[i.id] != null).length;
