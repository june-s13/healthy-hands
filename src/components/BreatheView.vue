<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue';
import { PACERS } from '../engine/breathing';
import { Mixer, SOUNDS, type Sound } from '../engine/soundscape';

/* ---------------- pacer ---------------- */

const pacerId = ref(PACERS[0].id);
const pacer = computed(() => PACERS.find((p) => p.id === pacerId.value)!);
const running = ref(false);
const step = ref(0);
const left = ref(0);
const rounds = ref(0);
const elapsed = ref(0);
const expanded = ref(false);
let timer = 0;
let phaseEnd = 0;
let startedAt = 0;

const phase = computed(() => pacer.value.phases[step.value % pacer.value.phases.length]);

function enter(i: number) {
  step.value = i;
  const p = phase.value;
  if (p.kind === 'in') expanded.value = true;
  if (p.kind === 'out') expanded.value = false;
  phaseEnd = performance.now() + p.secs * 1000;
}

function tick() {
  const now = performance.now();
  elapsed.value = (now - startedAt) / 1000;
  left.value = Math.max(0, (phaseEnd - now) / 1000);
  if (now >= phaseEnd) {
    const next = (step.value + 1) % pacer.value.phases.length;
    if (next === 0) rounds.value++;
    enter(next);
  }
}

function start() {
  running.value = true;
  rounds.value = 0;
  startedAt = performance.now();
  expanded.value = false;
  enter(0);
  timer = window.setInterval(tick, 100);
}

function stop() {
  running.value = false;
  clearInterval(timer);
  expanded.value = false;
  if (document.fullscreenElement) void document.exitFullscreen();
}

const stage = ref<HTMLElement>();
const isFull = ref(false);
const onFs = () => (isFull.value = document.fullscreenElement === stage.value);
function focusMode() {
  if (!running.value) start();
  void stage.value?.requestFullscreen?.();
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/* ---------------- sound mixer ---------------- */

const mixer = new Mixer();
const groups = ['Bowls', 'Water', 'Nature', 'Drones'] as const;
const group = ref<(typeof groups)[number]>('Bowls');
const levels = reactive<Record<string, number>>({});
const master = ref(0.7);
const active = computed(() => SOUNDS.filter((s) => s.id in levels));

function toggle(s: Sound) {
  if (s.id in levels) {
    mixer.stop(s.id);
    delete levels[s.id];
  } else {
    levels[s.id] = 0.6;
    mixer.start(s.id, 0.6);
  }
}
function stopSounds() {
  mixer.stopAll();
  for (const k of Object.keys(levels)) delete levels[k];
}

onMounted(() => document.addEventListener('fullscreenchange', onFs));
onUnmounted(() => {
  stop();
  mixer.stopAll();
  document.removeEventListener('fullscreenchange', onFs);
});
</script>

<template>
  <div class="grid gap-x-12 gap-y-10 lg:grid-cols-[1fr_300px]">
    <div class="space-y-5">
      <div>
        <h2 class="text-3xl">Breathe</h2>
        <p class="hint mt-1">Tension in the neck and shoulders travels down to the wrists. A one or two minute break every half hour helps.</p>
      </div>

      <div class="space-y-2">
        <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Technique">
          <button
            v-for="p in PACERS"
            :key="p.id"
            type="button"
            role="radio"
            class="chip"
            :aria-checked="pacerId === p.id"
            :disabled="running && pacerId !== p.id"
            :class="running && pacerId !== p.id ? 'cursor-not-allowed opacity-40' : ''"
            @click="pacerId = p.id"
          >
            {{ p.name }}
          </button>
        </div>
        <p class="text-sm text-muted">{{ pacer.about }}</p>
      </div>
      <p v-if="pacer.caution" class="max-w-prose text-sm text-clay">{{ pacer.caution }}</p>

      <div
        ref="stage"
        class="stage flex flex-col items-center justify-center gap-6 py-10"
        :class="isFull ? 'h-screen rounded-none bg-ink' : 'min-h-[380px]'"
      >
        <div class="relative flex h-60 w-60 items-center justify-center">
          <div
            class="absolute inset-0 rounded-full border-2 border-sage bg-sage/10 ease-in-out"
            :style="{
              transform: `scale(${expanded ? 1 : 0.55})`,
              transitionProperty: 'transform',
              transitionDuration: `${running ? phase.secs : 0.6}s`,
            }"
          />
          <div class="relative text-center">
            <p class="num text-4xl font-bold">{{ running ? Math.ceil(left) : '' }}</p>
          </div>
        </div>
        <p class="min-h-[1.75rem] text-center text-xl" aria-live="polite">{{ running ? phase.cue : 'Ready when you are' }}</p>
        <p v-if="running" class="num text-sm text-muted">{{ mmss(elapsed) }}, round {{ rounds + 1 }}</p>
        <div class="flex items-center gap-5">
          <button v-if="!running" type="button" class="btn-primary" @click="start">Start</button>
          <button v-else type="button" class="btn-primary" @click="stop">Stop</button>
          <button v-if="!isFull" type="button" class="btn-quiet px-0" @click="focusMode">Full screen</button>
        </div>
      </div>
    </div>

    <aside class="space-y-5">
      <div>
        <h3 class="text-xl">Sounds</h3>
        <p class="hint mt-1">32 sounds made live in your browser. Mix any you like.</p>
      </div>
      <div class="seg flex-wrap gap-x-4" role="tablist" aria-label="Sound group">
        <button v-for="g in groups" :key="g" type="button" role="tab" :aria-pressed="group === g" :aria-selected="group === g" @click="group = g">{{ g }}</button>
      </div>
      <div class="flex flex-wrap gap-2">
        <button
          v-for="s in SOUNDS.filter((x) => x.group === group)"
          :key="s.id"
          type="button"
          class="chip"
          :aria-pressed="s.id in levels"
          @click="toggle(s)"
        >
          {{ s.name }}
        </button>
      </div>

      <div v-if="active.length" class="space-y-3 border-t border-line pt-4">
        <label v-for="s in active" :key="s.id" class="grid grid-cols-[1fr_120px] items-center gap-3 text-sm">
          <span>{{ s.name }}</span>
          <input v-model.number="levels[s.id]" type="range" min="0" max="1" step="0.01" :aria-label="`${s.name} volume`" @input="mixer.level(s.id, levels[s.id])" />
        </label>
        <label class="grid grid-cols-[1fr_120px] items-center gap-3 text-sm text-muted">
          <span>Master</span>
          <input v-model.number="master" type="range" min="0" max="1" step="0.01" aria-label="Master volume" @input="mixer.volume(master)" />
        </label>
        <button type="button" class="btn-quiet px-0" @click="stopSounds">Stop all sounds</button>
      </div>
    </aside>
  </div>
</template>
