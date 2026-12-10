<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { scoreHold, type HoldPoint } from '../../engine/metrics';
import type { RunResult } from '../BaselineRunner.vue';

/**
 * Hold the pointer inside a small circle that drifts slowly (about 15 px/s at most).
 * Drift and tremor are measured relative to the moving centre, sampled every frame.
 */
const props = defineProps<{ active: boolean; setting: number }>();
const emit = defineEmits<{ result: [RunResult]; cancel: [string] }>();

const R = 20;
const RING = R + 8;
const ringLen = 2 * Math.PI * RING;

const stage = ref<HTMLElement>();
const size = ref({ w: 600, h: 400 });
const holding = ref(false);
const elapsed = ref(0);
const cursor = ref({ x: 0, y: 0 });
const center = ref({ x: 300, y: 200 });
const rel: HoldPoint[] = [];
let startT = 0;
let raf = 0;

const progress = computed(() => Math.min(1, elapsed.value / props.setting));
const inside = computed(() => Math.hypot(cursor.value.x - center.value.x, cursor.value.y - center.value.y) <= R);

/** Smooth wandering path that starts at the stage centre. */
function pathAt(t: number) {
  const { w, h } = size.value;
  const ax = Math.min(w * 0.3, 90);
  const ay = Math.min(h * 0.25, 70);
  const a = 2 * Math.PI * 0.03;
  return {
    x: w / 2 + ax * (0.75 * Math.sin(a * t) + 0.25 * Math.sin(2.3 * a * t)),
    y: h / 2 + ay * (0.7 * Math.sin(0.8 * a * t) + 0.3 * Math.sin(1.9 * a * t)),
  };
}

function measure() {
  const r = stage.value?.getBoundingClientRect();
  if (!r) return;
  size.value = { w: r.width, h: r.height };
  if (!holding.value) center.value = pathAt(0);
}

function local(e: PointerEvent) {
  const r = stage.value!.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

function tick() {
  const t = (performance.now() - startT) / 1000;
  elapsed.value = t;
  center.value = pathAt(t);
  rel.push({ x: cursor.value.x - center.value.x, y: cursor.value.y - center.value.y, t: t * 1000 });
  if (t >= props.setting) return finish();
  raf = requestAnimationFrame(tick);
}

function onDown(e: PointerEvent) {
  if (!props.active || holding.value) return;
  measure();
  const p = local(e);
  if (Math.hypot(p.x - center.value.x, p.y - center.value.y) > R + 4) return;
  stage.value!.setPointerCapture(e.pointerId);
  holding.value = true;
  rel.length = 0;
  cursor.value = p;
  startT = performance.now();
  raf = requestAnimationFrame(tick);
}

function onMove(e: PointerEvent) {
  if (holding.value) cursor.value = local(e);
}

function onUp() {
  if (!holding.value) return;
  cancelAnimationFrame(raf);
  holding.value = false;
  center.value = pathAt(0);
  emit('cancel', `Released at ${elapsed.value.toFixed(1)} s. Early releases are not counted, so your average stays fair.`);
}

function finish() {
  cancelAnimationFrame(raf);
  holding.value = false;
  const res = scoreHold(rel, 0, 0, R, props.setting);
  center.value = pathAt(0);
  emit('result', {
    score: res.score,
    metrics: { ...res, mode: 'drift', targetRadiusPx: R },
    summary: `${res.rmsPx} px average drift, ${res.insidePct}% inside`,
  });
}

watch(
  () => props.active,
  (on) => {
    if (!on && holding.value) {
      cancelAnimationFrame(raf);
      holding.value = false;
    }
    elapsed.value = 0;
    measure();
  }
);
let ro: ResizeObserver | null = null;
onMounted(() => {
  ro = new ResizeObserver(measure);
  if (stage.value) ro.observe(stage.value);
});
onUnmounted(() => {
  cancelAnimationFrame(raf);
  ro?.disconnect();
});
</script>

<template>
  <div
    ref="stage"
    class="stage h-[min(60vh,440px)] touch-none select-none"
    @pointerdown="onDown"
    @pointermove="onMove"
    @pointerup="onUp"
    @pointercancel="onUp"
  >
    <template v-if="active">
      <svg class="absolute inset-0 h-full w-full" aria-hidden="true">
        <g :transform="`translate(${center.x} ${center.y})`">
          <circle
            :r="R"
            stroke-width="2"
            :class="!holding || inside ? 'fill-sage/25 stroke-sage' : 'fill-sage/5 stroke-muted'"
          />
          <circle :r="RING" class="fill-none stroke-line" stroke-width="3" />
          <circle
            :r="RING"
            class="fill-none stroke-sage"
            stroke-width="3"
            stroke-linecap="round"
            :stroke-dasharray="ringLen"
            :stroke-dashoffset="ringLen * (1 - progress)"
            transform="rotate(-90)"
          />
        </g>
        <circle v-if="holding" :cx="cursor.x" :cy="cursor.y" r="3.5" class="fill-fg" />
      </svg>
      <p class="num pointer-events-none absolute left-4 top-3 text-sm text-muted" aria-live="polite">
        {{ holding ? `${elapsed.toFixed(1)} of ${setting} s${inside ? '' : ', back inside the circle'}` : 'Press and hold inside the circle' }}
      </p>
    </template>
    <p v-else class="hint flex h-full items-center justify-center p-6 text-center">
      Press inside the circle and follow it for {{ setting }} seconds as it slowly drifts. Letting go early ends the run without counting it.
    </p>
  </div>
</template>
