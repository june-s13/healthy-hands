export type PhaseKind = 'in' | 'hold' | 'out';

export interface BreathPhase {
  kind: PhaseKind;
  secs: number;
  cue: string;
}

export interface Pacer {
  id: string;
  name: string;
  about: string;
  /** Shown before starting the more intense techniques. */
  caution?: string;
  phases: BreathPhase[];
}

const nose = (kind: PhaseKind, secs: number, extra = ''): BreathPhase => ({
  kind,
  secs,
  cue: kind === 'hold' ? `Hold${extra}` : `${kind === 'in' ? 'In' : 'Out'} through the nose${extra}`,
});
const mouth = (kind: Exclude<PhaseKind, 'hold'>, secs: number, extra = ''): BreathPhase => ({
  kind,
  secs,
  cue: `${kind === 'in' ? 'In' : 'Out'} through the mouth${extra}`,
});
const repeat = (n: number, phases: BreathPhase[]) => Array.from({ length: n }, () => phases).flat();

const INTENSE = 'Sit or lie down. Never do this in water, while driving or standing. Stop if you feel dizzy or tingly.';

export const PACERS: Pacer[] = [
  {
    id: 'box',
    name: 'Box 4-4-4-4',
    about: 'Even, steady counts. A good reset between work blocks.',
    phases: [nose('in', 4), nose('hold', 4), nose('out', 4), nose('hold', 4)],
  },
  {
    id: '478',
    name: '4-7-8',
    about: 'Long exhale to wind down, useful before sleep.',
    phases: [nose('in', 4), nose('hold', 7), mouth('out', 8, ' with a soft whoosh')],
  },
  {
    id: 'coherent',
    name: 'Coherent 5.5',
    about: 'About 5.5 breaths a minute, no holds.',
    phases: [nose('in', 5.5), nose('out', 5.5)],
  },
  {
    id: 'sigh',
    name: 'Physiological sigh',
    about: 'Two inhales, one long exhale. Quick calm in a few rounds.',
    phases: [nose('in', 2), nose('in', 1, ', one more sip'), mouth('out', 6, ', long and slow')],
  },
  {
    id: 'wimhof',
    name: 'Wim Hof round',
    about: '30 deep breaths, an exhale hold, then a recovery breath.',
    caution: INTENSE,
    phases: [
      ...repeat(30, [mouth('in', 1.6, ', deep'), mouth('out', 1.4, ', let go')]),
      { kind: 'hold', secs: 45, cue: 'Breathe out and hold empty' },
      { kind: 'in', secs: 2, cue: 'Recovery breath in' },
      { kind: 'hold', secs: 15, cue: 'Hold full' },
      nose('out', 3),
    ],
  },
  {
    id: 'fire',
    name: 'Tibetan fire breath',
    about: 'Quick, sharp exhales from the belly with passive inhales, then rest.',
    caution: INTENSE,
    phases: [
      ...repeat(30, [nose('out', 0.5, ', sharp'), nose('in', 0.5, ', passive')]),
      nose('in', 3, ', slow'),
      nose('hold', 5),
      nose('out', 6, ', slow'),
      ...repeat(2, [nose('in', 4), nose('out', 6)]),
    ],
  },
];
