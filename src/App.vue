<script setup lang="ts">
import { app, painStop, painLabel, PAIN_STOP, type View } from './state';
import TestsView from './components/TestsView.vue';
import CheckinView from './components/CheckinView.vue';
import ReportView from './components/ReportView.vue';
import BreatheView from './components/BreatheView.vue';
import AboutPage from './components/AboutPage.vue';

const tabs: { id: View; label: string }[] = [
  { id: 'tests', label: 'Tests' },
  { id: 'checkin', label: 'Check-in' },
  { id: 'report', label: 'Report' },
  { id: 'breathe', label: 'Breathe' },
  { id: 'about', label: 'About' },
];
const base = import.meta.env.BASE_URL;
</script>

<template>
  <div class="mx-auto flex min-h-screen max-w-5xl flex-col px-5 sm:px-8">
    <header class="no-print flex flex-wrap items-center gap-x-10 gap-y-4 pb-4 pt-6">
      <button type="button" class="flex items-center gap-3" @click="app.view = 'tests'">
        <img :src="`${base}logo.png`" alt="" class="h-9 w-9" />
        <span class="text-lg font-bold tracking-tight">Healthy Hands</span>
      </button>
      <nav class="seg gap-6 text-[15px]" aria-label="Sections">
        <button
          v-for="t in tabs"
          :key="t.id"
          type="button"
          :aria-pressed="app.view === t.id"
          @click="app.view = t.id"
        >
          {{ t.label }}
        </button>
      </nav>
    </header>

    <section class="no-print flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line pb-4" aria-label="Current discomfort">
      <label for="pain" class="text-sm text-muted">Discomfort now</label>
      <input id="pain" v-model.number="app.pain" type="range" min="0" max="10" class="max-w-xs flex-1" :class="painStop && 'accent-clay'" />
      <output for="pain" class="num w-24 text-sm font-semibold" :class="painStop ? 'text-clay' : ''">
        {{ app.pain }}/10 {{ painLabel }}
      </output>
      <div class="ml-auto flex items-center gap-3">
        <span class="text-sm text-muted">Testing</span>
        <div class="pill-group" role="radiogroup" aria-label="Hand being tested">
          <button
            v-for="h in (['left', 'right'] as const)"
            :key="h"
            type="button"
            role="radio"
            :aria-checked="app.hand === h"
            class="px-4 py-1.5"
            @click="app.hand = h"
          >
            <svg class="h-4 w-4" :class="h === 'left' ? '-scale-x-100' : ''" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V5.5a1.5 1.5 0 0 1 3 0V13M17 10.5a1.5 1.5 0 0 1 3 0V15a7 7 0 0 1-7 7h-1a7 7 0 0 1-5.6-2.8L3.5 15.6a1.6 1.6 0 0 1 2.5-2L8 15.5" />
            </svg>
            {{ h === 'left' ? 'Left hand' : 'Right hand' }}
          </button>
        </div>
      </div>
    </section>
    <p v-if="painStop" class="no-print mt-3 text-sm text-clay" role="status">
      Tests pause at {{ PAIN_STOP }}/10. Rest your hand, or
      <button type="button" class="font-semibold underline underline-offset-2" @click="app.view = 'breathe'">take a breathing break</button>.
    </p>

    <main class="flex-1 py-8">
      <TestsView v-if="app.view === 'tests'" />
      <CheckinView v-else-if="app.view === 'checkin'" />
      <ReportView v-else-if="app.view === 'report'" />
      <BreatheView v-else-if="app.view === 'breathe'" />
      <AboutPage v-else />
    </main>

    <footer class="no-print flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line py-5 text-sm text-muted">
      <span>Not a medical diagnosis. Your data stays on this device.</span>
      <button
        type="button"
        class="ml-auto inline-flex items-center gap-2 hover:text-fg"
        @click="app.theme = app.theme === 'dark' ? 'light' : 'dark'"
      >
        <svg v-if="app.theme === 'dark'" class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
        <svg v-else class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true">
          <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" />
        </svg>
        {{ app.theme === 'dark' ? 'Light theme' : 'Dark theme' }}
      </button>
    </footer>
  </div>
</template>
