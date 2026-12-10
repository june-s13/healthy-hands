<script setup lang="ts">
import { computed } from 'vue';
import { REGIONS } from '../engine/regions';

/** Palm-side map of the hand and forearm. Selectable, or read-only with counts. */
const props = defineProps<{
  modelValue?: string[];
  counts?: Record<string, number>;
  side: 'right' | 'left';
}>();
const emit = defineEmits<{ 'update:modelValue': [string[]] }>();


const readonly = computed(() => !!props.counts);
const max = computed(() => Math.max(1, ...Object.values(props.counts ?? {})));
const isOn = (id: string) => props.modelValue?.includes(id);

function toggle(id: string) {
  if (readonly.value) return;
  const cur = props.modelValue ?? [];
  emit('update:modelValue', cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]);
}

function fillOpacity(id: string) {
  if (props.counts) return (props.counts[id] ?? 0) / max.value * 0.75;
  return isOn(id) ? 0.55 : 0;
}
</script>

<template>
  <svg viewBox="40 20 160 300" class="w-full max-w-[220px]" :class="side === 'left' ? '-scale-x-100' : ''" role="group" :aria-label="`${side} hand, palm side`">
    <path
      v-for="r in REGIONS"
      :key="r.id"
      :d="r.d"
      class="fill-clay stroke-sage outline-none transition-[fill-opacity]"
      :class="readonly ? '' : 'cursor-pointer hover:stroke-fg focus-visible:stroke-fg'"
      :fill-opacity="fillOpacity(r.id)"
      stroke-width="2.5"
      stroke-linejoin="round"
      :role="readonly ? 'img' : 'checkbox'"
      :aria-checked="readonly ? undefined : !!isOn(r.id)"
      :aria-label="counts ? `${r.label}: ${counts[r.id] ?? 0}` : r.label"
      :tabindex="readonly ? -1 : 0"
      @click="toggle(r.id)"
      @keydown.enter.space.prevent="toggle(r.id)"
    >
      <title>{{ r.label }}{{ counts ? `: ${counts[r.id] ?? 0}` : '' }}</title>
    </path>
  </svg>
</template>
