<script setup lang="ts">
import { computed, reactive } from 'vue';
import { app } from '../state';
import type { Device, TestType } from '../engine/storage';
import BaselineRunner from './BaselineRunner.vue';
import FittsTest from './tests/FittsTest.vue';
import TapTest from './tests/TapTest.vue';
import HoldTest from './tests/HoldTest.vue';
import MirrorGame from './tests/MirrorGame.vue';

const tests = {
  mirror: { label: 'Range of motion', title: 'Range of motion', intro: 'How far your fingers, thumb and wrist move, measured on camera.' },
  fitts: { label: 'Control', title: 'Control', intro: 'Speed and accuracy on dots that appear at random, three runs for a baseline.', options: [10, 25, 50], unit: 'targets', comp: FittsTest },
  tap: { label: 'Endurance', title: 'Finger endurance', intro: 'How tapping speed holds up from start to finish.', options: [5, 10, 15], unit: 's', comp: TapTest },
  hold: { label: 'Steadiness', title: 'Steadiness', intro: 'How steadily you can follow a small, slowly drifting circle, including tremor.', options: [10, 30, 60], unit: 's', comp: HoldTest },
} as const;
type Key = keyof typeof tests;

const setting = reactive<Record<Exclude<Key, 'mirror'>, number>>({ fitts: 10, tap: 15, hold: 10 });
const current = computed(() => tests[app.testTab]);
const devices: Device[] = ['mouse', 'trackpad', 'touch'];
</script>

<template>
  <div class="space-y-6">
    <div class="seg flex-wrap gap-x-6 gap-y-2" role="tablist" aria-label="Test">
      <button v-for="(t, k) in tests" :key="k" type="button" role="tab" :aria-pressed="app.testTab === k" :aria-selected="app.testTab === k" @click="app.testTab = k">
        {{ t.label }}
      </button>
    </div>

    <div class="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
      <div>
        <h2 class="text-3xl">{{ current.title }}</h2>
        <p class="hint mt-1">{{ current.intro }}</p>
      </div>
      <div v-if="app.testTab !== 'mirror'" class="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div class="flex flex-col gap-1.5">
          <span id="run-length" class="text-xs text-muted">{{ tests[app.testTab].unit === 's' ? 'Seconds per run' : 'Targets per run' }}</span>
          <div class="pill-group" role="radiogroup" aria-labelledby="run-length">
            <button v-for="o in tests[app.testTab].options" :key="o" type="button" role="radio" class="num" :aria-checked="setting[app.testTab] === o" @click="setting[app.testTab] = o">
              {{ o }}
            </button>
          </div>
        </div>
        <div class="flex flex-col gap-1.5">
          <span id="input-device" class="text-xs text-muted">What are you using?</span>
          <div class="pill-group" role="radiogroup" aria-labelledby="input-device">
            <button v-for="d in devices" :key="d" type="button" role="radio" class="capitalize" :aria-checked="app.device === d" @click="app.device = d">
              {{ d }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <MirrorGame v-if="app.testTab === 'mirror'" />
    <BaselineRunner
      v-else
      :key="app.testTab"
      :test="tests[app.testTab].comp"
      :test-type="app.testTab as TestType"
      :setting="setting[app.testTab]"
    />
  </div>
</template>
