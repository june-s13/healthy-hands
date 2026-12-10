<script setup lang="ts">
import { computed, ref, watch, type Component } from 'vue';
import { app, painStop } from '../state';
import { db, newSessionId, type TestType } from '../engine/storage';

export interface RunResult {
  score: number;
  metrics: Record<string, unknown>;
  /** One short line, e.g. "4.1 bits/s, 96% on target" */
  summary: string;
}

const props = defineProps<{ test: Component; testType: TestType; setting: number; runs?: number }>();
const total = computed(() => props.runs ?? 3);

const sessionId = ref(newSessionId());
const scores = ref<number[]>([]);
const running = ref(false);
const last = ref<RunResult | null>(null);
const notice = ref('');

const done = computed(() => scores.value.length >= total.value);

/* After a full set, offer the other hand if it has no results for this test yet. */
const otherHand = computed(() => (app.hand === 'right' ? 'left' : 'right'));
const otherTested = ref(true);
watch(done, async (d) => {
  if (d) otherTested.value = (await db.motorRuns.filter((r) => r.testType === props.testType && r.hand === otherHand.value).count()) > 0;
});
const average = computed(() =>
  scores.value.length ? Math.round(scores.value.reduce((a, b) => a + b, 0) / scores.value.length) : 0
);

function start() {
  if (done.value) newSet();
  notice.value = '';
  last.value = null;
  running.value = true;
}

function newSet() {
  sessionId.value = newSessionId();
  scores.value = [];
  last.value = null;
  notice.value = '';
}

async function onResult(r: RunResult) {
  running.value = false;
  last.value = r;
  scores.value.push(r.score);
  await db.motorRuns.add({
    createdAt: Date.now(),
    sessionId: sessionId.value,
    hand: app.hand,
    device: app.device,
    testType: props.testType,
    score: r.score,
    painLevel: app.pain,
    rawMetrics: { ...r.metrics, setting: props.setting },
  });
}

function onCancel(msg: string) {
  running.value = false;
  notice.value = msg;
}

function tooPainful() {
  running.value = false;
  notice.value = 'Stopped. That run was not saved. Rest before trying again.';
}

// A new setting, hand or input device starts a fresh set.
watch(() => [props.setting, app.hand, app.device, props.testType], () => {
  running.value = false;
  newSet();
});
watch(painStop, (stop) => {
  if (stop && running.value) onCancel('Paused because discomfort reached 7. That run was not saved.');
});
</script>

<template>
  <div class="space-y-4">
    <component
      :is="test"
      :active="running"
      :setting="setting"
      @result="onResult"
      @cancel="onCancel"
    />

    <div class="flex flex-wrap items-center gap-x-6 gap-y-3">
      <button v-if="running" type="button" class="btn-pain" @click="tooPainful">Too painful, stop</button>
      <button v-else type="button" class="btn-primary" :disabled="painStop" @click="start">
        {{ done ? 'Start a new set' : `Start run ${scores.length + 1} of ${total}` }}
      </button>

      <ol class="flex items-center gap-1.5" :aria-label="`${scores.length} of ${total} runs done`">
        <li
          v-for="i in total"
          :key="i"
          class="h-1.5 w-6 rounded-full"
          :class="i <= scores.length ? 'bg-sage' : i === scores.length + 1 && running ? 'bg-sage/40' : 'bg-line'"
        />
      </ol>

      <p v-if="last" class="num text-sm">
        Run {{ scores.length }}: <strong>{{ last.score }}</strong>/100 <span class="text-muted">({{ last.summary }})</span>
      </p>
      <p v-if="scores.length > 1" class="num text-sm text-muted">Set average {{ average }}/100</p>
      <button v-if="scores.length && !running && !done" type="button" class="btn-quiet px-0" @click="newSet">
        Restart set
      </button>
    </div>
    <p v-if="done && !otherTested" class="text-sm text-muted">
      Your {{ otherHand }} hand hasn't been tested yet.
      <button type="button" class="font-semibold text-sage underline underline-offset-2" @click="app.hand = otherHand">Test {{ otherHand }} hand</button>
    </p>
    <p v-if="notice" class="text-sm text-clay" role="status">{{ notice }}</p>
  </div>
</template>
