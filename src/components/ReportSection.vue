<script setup lang="ts">
/** One report row: include checkbox and title on the left, content on the right. */
defineProps<{ title: string; available: boolean; todo?: string }>();
const on = defineModel<boolean>({ required: true });
defineEmits<{ doIt: [] }>();
</script>

<template>
  <section class="grid gap-x-10 gap-y-3 py-5 md:grid-cols-[200px_1fr]">
    <label class="flex items-start gap-3" :class="available ? 'cursor-pointer' : 'cursor-not-allowed text-muted'">
      <input
        type="checkbox"
        class="mt-1 h-4 w-4 accent-sage"
        :checked="available && on"
        :disabled="!available"
        @change="on = ($event.target as HTMLInputElement).checked"
      />
      <span class="font-semibold">{{ title }}</span>
    </label>
    <div v-if="available" class="min-w-0 transition-opacity" :class="on ? '' : 'opacity-40'">
      <slot />
    </div>
    <div v-else class="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
      <span>{{ todo ?? 'Not done yet.' }}</span>
      <button type="button" class="font-semibold text-sage underline underline-offset-2" @click="$emit('doIt')">Do it now</button>
    </div>
  </section>
</template>
