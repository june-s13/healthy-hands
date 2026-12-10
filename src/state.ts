import { computed, reactive, watch } from 'vue';
import type { Device, HandSide } from './engine/storage';
import type { SectionId } from './engine/reportPdf';

export type View = 'tests' | 'checkin' | 'report' | 'breathe' | 'about';
export type TestTab = 'mirror' | 'fitts' | 'tap' | 'hold';

/** Discomfort at or above this level pauses every activity. */
export const PAIN_STOP = 7;

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`hh:${key}`);
    return raw == null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

function save(key: string, value: unknown) {
  try {
    localStorage.setItem(`hh:${key}`, JSON.stringify(value));
  } catch {
    /* storage unavailable: keep in memory */
  }
}

export const app = reactive({
  view: 'tests' as View,
  testTab: 'mirror' as TestTab,
  hand: load<HandSide>('hand', 'right'),
  device: load<Device>('device', matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse'),
  pain: 0,
  theme: load<'dark' | 'light'>('theme', 'dark'),
});

export const painStop = computed(() => app.pain >= PAIN_STOP);

export const painLabel = computed(() => {
  const p = app.pain;
  if (p === 0) return 'None';
  if (p <= 3) return 'Mild';
  if (p <= 6) return 'Moderate';
  return 'Severe';
});

watch(
  () => app.theme,
  (t) => {
    document.documentElement.dataset.theme = t;
    save('theme', t);
  },
  { immediate: true }
);
watch(() => app.hand, (h) => save('hand', h));
watch(() => app.device, (d) => save('device', d));

/** Which report sections go in the PDF, and optional patient details (this device only). */
export const report = reactive({
  include: load<Record<SectionId, boolean>>('reportInclude', {
    patient: true,
    findings: true,
    tests: true,
    rom: true,
    symptoms: true,
    painMap: true,
    questions: true,
  }),
  patient: load('patient', { name: '', dob: '' }),
});
watch(() => ({ ...report.include }), (v) => save('reportInclude', v));
watch(() => ({ ...report.patient }), (v) => save('patient', v));