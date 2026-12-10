<script setup lang="ts">
import { computed, ref } from 'vue';

/** Session averages over time for one hand, 0–100. Hover a point for its value. */
const props = defineProps<{ points: { t: number; v: number }[]; color: 'hand-r' | 'hand-l'; label: string }>();
const W = 96;
const H = 26;
const hover = ref<number | null>(null);

const coords = computed(() => {
  const n = props.points.length;
  return props.points.map((p, i) => ({
    x: n === 1 ? W / 2 : 4 + (i / (n - 1)) * (W - 8),
    y: H - 3 - (p.v / 100) * (H - 6),
    ...p,
  }));
});
const path = computed(() => coords.value.map((c, i) => `${i ? 'L' : 'M'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(''));
const shown = computed(() => (hover.value == null ? null : coords.value[hover.value]));
</script>

<template>
  <span class="relative inline-block align-middle">
    <svg :width="W" :height="H" :class="color === 'hand-r' ? 'text-hand-r' : 'text-hand-l'" role="img" :aria-label="`${label}: ${points.map((p) => p.v).join(', ')}`">
      <path :d="path" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
      <circle v-if="coords.length" :cx="coords.at(-1)!.x" :cy="coords.at(-1)!.y" r="3" fill="currentColor" />
      <rect
        v-for="(c, i) in coords"
        :key="i"
        :x="c.x - 6"
        y="0"
        width="12"
        :height="H"
        fill="transparent"
        @mouseenter="hover = i"
        @mouseleave="hover = null"
      />
      <circle v-if="shown" :cx="shown.x" :cy="shown.y" r="4" fill="currentColor" class="stroke-ink" stroke-width="2" />
    </svg>
    <span v-if="shown" class="num pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 whitespace-nowrap rounded-md bg-fg px-2 py-0.5 text-xs text-ink">
      {{ shown.v }} on {{ new Date(shown.t).toLocaleDateString() }}
    </span>
  </span>
</template>
