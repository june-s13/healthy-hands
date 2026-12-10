<script setup lang="ts">
import { reactive, ref } from 'vue';
import { app } from '../state';
import { db } from '../engine/storage';
import { SCALES, SURVEY_GROUPS, answeredCount, type SurveyAnswers } from '../engine/checkinSurvey';
import HandMap from './HandMap.vue';

const SYMPTOMS = ['Pain', 'Aching', 'Stiffness', 'Numbness', 'Tingling', 'Weakness', 'Swelling', 'Clicking'];
const TRIGGERS = ['Typing', 'Mouse', 'Phone', 'Gripping', 'Lifting', 'Writing', 'Gaming', 'Cold', 'Night'];

const regions = ref<string[]>([]);
const symptoms = ref<string[]>([]);
const triggers = ref<string[]>([]);
const answers = reactive<SurveyAnswers>({});
const note = ref('');
const savedMsg = ref('');

const toggle = (list: string[], v: string) => {
  const i = list.indexOf(v);
  if (i >= 0) list.splice(i, 1);
  else list.push(v);
};

/** Tap an answer again to clear it. */
function answer(id: string, v: number) {
  if (answers[id] === v) delete answers[id];
  else answers[id] = v;
}

async function save() {
  const n = answeredCount(answers);
  await db.painLogs.add({
    createdAt: Date.now(),
    hand: app.hand,
    painLevel: app.pain,
    regions: [...regions.value],
    symptoms: [...symptoms.value],
    triggers: [...triggers.value],
    note: note.value.trim() || undefined,
    survey: n ? { ...answers } : undefined,
  });
  savedMsg.value = `Saved: ${app.hand} hand, discomfort ${app.pain}/10${n ? `, ${n} of 8 questions` : ''}.`;
  regions.value = [];
  symptoms.value = [];
  triggers.value = [];
  note.value = '';
  for (const k of Object.keys(answers)) delete answers[k];
}
</script>

<template>
  <div class="grid gap-10 md:grid-cols-[220px_1fr]">
    <div>
      <div class="md:sticky md:top-6">
        <HandMap v-model="regions" :side="app.hand" />
        <p class="hint mt-2">Tap where you feel it ({{ app.hand }} hand, palm side).</p>
      </div>
    </div>

    <div class="max-w-2xl space-y-8">
      <h2 class="text-3xl">How does it feel today?</h2>

      <fieldset>
        <legend class="mb-2 text-sm text-muted">What you notice</legend>
        <div class="flex flex-wrap gap-2">
          <button v-for="s in SYMPTOMS" :key="s" type="button" class="chip" :aria-pressed="symptoms.includes(s)" @click="toggle(symptoms, s)">{{ s }}</button>
        </div>
      </fieldset>
      <fieldset>
        <legend class="mb-2 text-sm text-muted">Made worse by</legend>
        <div class="flex flex-wrap gap-2">
          <button v-for="t in TRIGGERS" :key="t" type="button" class="chip" :aria-pressed="triggers.includes(t)" @click="toggle(triggers, t)">{{ t }}</button>
        </div>
      </fieldset>

      <section class="space-y-5" aria-labelledby="survey-title">
        <div>
          <h3 id="survey-title" class="text-xl">In the past week</h3>
          <p class="hint mt-1">Optional. Skip anything that doesn't apply.</p>
        </div>
        <div v-for="g in SURVEY_GROUPS" :key="g.label" class="space-y-2">
          <p class="text-sm text-muted">{{ g.label }}</p>
          <div
            v-for="item in g.items"
            :key="item.id"
            class="grid items-center gap-x-6 gap-y-2 border-t border-line py-2.5 lg:grid-cols-[1fr_auto]"
          >
            <span :id="`q-${item.id}`">{{ item.q }}</span>
            <div class="flex flex-wrap gap-1.5" role="radiogroup" :aria-labelledby="`q-${item.id}`">
              <button
                v-for="(label, v) in SCALES[item.scale]"
                :key="label"
                type="button"
                role="radio"
                :aria-checked="answers[item.id] === v"
                class="rounded-full border px-2.5 py-1 text-xs transition-colors"
                :class="answers[item.id] === v ? 'border-sage bg-sage/20 text-fg' : 'border-line text-muted hover:text-fg'"
                @click="answer(item.id, v)"
              >
                {{ label }}
              </button>
            </div>
          </div>
        </div>
      </section>

      <label class="block">
        <span class="mb-2 block text-sm text-muted">Note (optional)</span>
        <textarea v-model="note" rows="2" class="w-full rounded-xl border border-line bg-transparent px-3 py-2" placeholder="When it started, what helped" />
      </label>

      <div class="flex flex-wrap items-center gap-x-5 gap-y-2">
        <button type="button" class="btn-primary" @click="save">Save check-in</button>
        <span class="text-sm" :class="savedMsg ? 'text-sage' : 'text-muted'" role="status">
          {{ savedMsg || `Uses discomfort ${app.pain}/10 from the bar above.` }}
        </span>
      </div>
    </div>
  </div>
</template>
