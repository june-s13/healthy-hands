<script setup lang="ts">
import { onUnmounted, ref, watch } from 'vue';
import { scoreRapidTap } from '../../engine/metrics';
import type { RunResult } from '../BaselineRunner.vue';

const props = defineProps<{ active: boolean; setting: number }>();
const emit = defineEmits<{ result: [RunResult]; cancel: [string] }>();

const taps = ref<number[]>([]);
const left = ref(props.setting);
const pressed = ref(false);
const ripples = ref<number[]>([]);
let uid = 0;
let startT = 0;
let raf = 0;

function finish() {
  cancelAnimationFrame(raf);
  raf = 0;
  const res = scoreRapidTap(taps.value, props.setting);
  emit('result', {
    score: res.score,
    metrics: { ...res, taps: taps.value.length },
    summary: `${res.avgRate} taps/s, ${res.fatigueDecayPct}% slow-down`,
  });
}

function tick() {
  left.value = Math.max(0, props.setting - (performance.now() - startT) / 1000);
  if (left.value <= 0) return finish();
  raf = requestAnimationFrame(tick);
}

function tap() {
  if (!props.active || (raf === 0 && taps.value.length)) return;
  const now = performance.now();
  if (!taps.value.length) {
    startT = now;
    raf = requestAnimationFrame(tick);
  }
  taps.value.push(now - startT);
  const id = ++uid;
  ripples.value.push(id);
  setTimeout(() => (ripples.value = ripples.value.filter((r) => r !== id)), 450);
}

function down(e: PointerEvent) {
  pressed.value = true;
  (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  tap();
}

function onKey(e: KeyboardEvent) {
  if (e.code !== 'Space') return;
  e.preventDefault();
  if (e.type === 'keydown' && !e.repeat) {
    pressed.value = true;
    tap();
  } else if (e.type === 'keyup') pressed.value = false;
}

watch(
  () => props.active,
  (on) => {
    cancelAnimationFrame(raf);
    raf = 0;
    taps.value = [];
    ripples.value = [];
    left.value = props.setting;
    for (const type of ['keydown', 'keyup'] as const) {
      if (on) window.addEventListener(type, onKey);
      else window.removeEventListener(type, onKey);
    }
  }
);
onUnmounted(() => {
  cancelAnimationFrame(raf);
  window.removeEventListener('keydown', onKey);
  window.removeEventListener('keyup', onKey);
});
</script>

<template>
  <div class="stage flex h-[min(60vh,440px)] items-center justify-center">
    <div v-if="active" class="relative aspect-square w-[min(70%,300px)]">
      <span v-if="!taps.length" class="fx-pulse absolute -inset-3 rounded-full border-2 border-sage" aria-hidden="true" />
      <span v-for="r in ripples" :key="r" class="fx-ripple absolute inset-0 rounded-full border-2 border-sage" aria-hidden="true" />
      <button
        type="button"
        class="relative flex h-full w-full cursor-pointer touch-none select-none flex-col items-center justify-center rounded-full border-2 border-sage bg-sage/15 transition-transform duration-[60ms] hover:bg-sage/20"
        :class="pressed ? 'scale-[0.96] bg-sage/25' : 'scale-100'"
        @pointerdown.prevent="down"
        @pointerup="pressed = false"
        @pointercancel="pressed = false"
        @pointerleave="pressed = false"
      >
        <span class="num text-5xl font-bold">{{ taps.length }}</span>
        <span class="num mt-1 text-sm text-muted">{{ taps.length ? `${left.toFixed(1)} s left` : 'Tap to start the timer' }}</span>
      </button>
    </div>
    <p v-else class="hint max-w-sm p-6 text-center">
      Tap the circle with one finger as fast as you comfortably can for {{ setting }} seconds. The space bar works too. Nothing flashes.
    </p>
  </div>
</template>
