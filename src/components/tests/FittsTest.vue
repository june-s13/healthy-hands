<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { scoreFitts, type FittsTrial } from '../../engine/metrics';
import type { RunResult } from '../BaselineRunner.vue';

/**
 * Aim trainer: one dot at a time at a random spot, size and distance.
 * Each hit is a Fitts trial (time since the last hit, travel distance, and where
 * the click landed along the line of travel), so scores stay comparable.
 */
const props = defineProps<{ active: boolean; setting: number }>();
const emit = defineEmits<{ result: [RunResult]; cancel: [string] }>();

interface Dot { id: number; x: number; y: number; r: number }
interface Fx { id: number; x: number; y: number; r?: number }

const stage = ref<HTMLElement>();
const size = ref({ w: 600, h: 400 });
const dot = ref<Dot | null>(null);
const started = ref(false);
const hits = ref(0);
const missCount = ref(0);
const bursts = ref<Fx[]>([]);
const marks = ref<Fx[]>([]);
const trials: FittsTrial[] = [];
let uid = 0;
let lastT = 0;
let lastClick = { x: 0, y: 0 };
let prevDot: Dot | null = null;

const totalMs = ref(0);
const avgMs = computed(() => (hits.value ? Math.round(totalMs.value / hits.value) : null));

function measure() {
  const r = stage.value?.getBoundingClientRect();
  if (r) size.value = { w: r.width, h: r.height };
}

/** Random dot, clear of the edges and a good distance from the last one. */
function spawn(center = false): Dot {
  const { w, h } = size.value;
  const m = Math.min(w, h);
  const r = Math.max(12, m * [0.03, 0.045, 0.065][Math.floor(Math.random() * 3)]);
  if (center) return { id: ++uid, x: w / 2, y: h / 2, r: Math.max(r, m * 0.06) };
  const pad = r + 14;
  const minDist = Math.max(90, m * 0.28);
  let best = { x: w / 2, y: h / 2, d: -1 };
  for (let i = 0; i < 40; i++) {
    const x = pad + Math.random() * (w - pad * 2);
    const y = pad + 28 + Math.random() * (h - pad * 2 - 28); // keep clear of the counter
    const d = prevDot ? Math.hypot(x - prevDot.x, y - prevDot.y) : Infinity;
    if (d >= minDist) return { id: ++uid, x, y, r };
    if (d > best.d) best = { x, y, d };
  }
  return { id: ++uid, x: best.x, y: best.y, r };
}

function fx(list: typeof bursts, item: Fx, ms: number) {
  list.value.push(item);
  setTimeout(() => (list.value = list.value.filter((f) => f.id !== item.id)), ms);
}

function reset() {
  measure();
  trials.length = 0;
  hits.value = 0;
  totalMs.value = 0;
  missCount.value = 0;
  started.value = false;
  prevDot = null;
  bursts.value = [];
  marks.value = [];
  dot.value = props.active ? spawn(true) : null;
}

function onDown(e: PointerEvent) {
  if (!props.active || !dot.value) return;
  const now = performance.now();
  const rect = stage.value!.getBoundingClientRect();
  const p = { x: e.clientX - rect.left, y: e.clientY - rect.top };
  const d = dot.value;
  const hit = Math.hypot(p.x - d.x, p.y - d.y) <= d.r + 2;

  if (!hit) {
    if (started.value) missCount.value++;
    fx(marks, { id: ++uid, ...p }, 500);
    return;
  }

  fx(bursts, { id: ++uid, x: d.x, y: d.y, r: d.r }, 320);
  if (started.value && prevDot) {
    const dx = d.x - prevDot.x;
    const dy = d.y - prevDot.y;
    const len = Math.hypot(dx, dy) || 1;
    const u = { x: dx / len, y: dy / len };
    trials.push({
      mtMs: now - lastT,
      projPx: (p.x - d.x) * u.x + (p.y - d.y) * u.y,
      effDistPx: Math.abs((p.x - lastClick.x) * u.x + (p.y - lastClick.y) * u.y),
    });
    totalMs.value += now - lastT;
    hits.value = trials.length;
  }
  started.value = true;
  lastT = now;
  lastClick = p;
  prevDot = d;

  if (trials.length >= props.setting) {
    dot.value = null;
    const res = scoreFitts(trials, missCount.value);
    emit('result', {
      score: res.score,
      metrics: { ...res, mode: 'random' },
      summary: `${res.throughput} bits/s, ${res.meanMtMs} ms per dot, ${res.accuracyPct}% first-click hits`,
    });
    return;
  }
  dot.value = spawn();
}

watch(() => props.active, reset);
let ro: ResizeObserver | null = null;
onMounted(() => {
  ro = new ResizeObserver(measure);
  if (stage.value) ro.observe(stage.value);
});
onUnmounted(() => ro?.disconnect());
</script>

<template>
  <div
    ref="stage"
    class="stage h-[min(60vh,440px)] touch-none select-none"
    :class="active ? 'cursor-crosshair' : ''"
    @pointerdown="onDown"
  >
    <template v-if="active">
      <span
        v-if="dot"
        :key="dot.id"
        class="fx-pop absolute rounded-full bg-sage"
        :style="{ left: `${dot.x - dot.r}px`, top: `${dot.y - dot.r}px`, width: `${dot.r * 2}px`, height: `${dot.r * 2}px`, boxShadow: '0 0 0 5px rgb(var(--sage) / 0.18)' }"
      />
      <span
        v-for="b in bursts"
        :key="b.id"
        class="fx-burst absolute rounded-full border-2 border-sage"
        :style="{ left: `${b.x - b.r!}px`, top: `${b.y - b.r!}px`, width: `${b.r! * 2}px`, height: `${b.r! * 2}px` }"
      />
      <span
        v-for="m in marks"
        :key="m.id"
        class="fx-miss absolute -translate-x-1/2 -translate-y-1/2 text-lg font-bold leading-none text-muted"
        :style="{ left: `${m.x}px`, top: `${m.y}px` }"
        aria-hidden="true"
      >×</span>
      <p class="num pointer-events-none absolute left-4 top-3 text-sm text-muted" aria-live="polite">
        <template v-if="!started">Click the dot to begin</template>
        <template v-else>
          {{ hits }} of {{ setting }}<span v-if="missCount">, {{ missCount }} missed</span><span v-if="avgMs">, {{ avgMs }} ms avg</span>
        </template>
      </p>
    </template>
    <div v-else class="flex h-full items-center justify-center p-6 text-center">
      <p class="hint max-w-sm">
        Dots appear one at a time in random spots. Click each one as quickly and accurately as feels comfortable.
      </p>
    </div>
  </div>
</template>
