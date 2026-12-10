<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { app, report } from '../state';
import { db, type MotorRunRecord, type PainLogRecord } from '../engine/storage';
import { buildFhirR4Bundle } from '../engine/fhir';
import { HANDS, buildReport, fmtDate, symptomLines } from '../engine/reportData';
import type { TestTab } from '../state';
import HandMap from './HandMap.vue';
import Sparkline from './Sparkline.vue';
import PoseThumb from './PoseThumb.vue';
import ReportSection from './ReportSection.vue';

const runs = ref<MotorRunRecord[]>([]);
const logs = ref<PainLogRecord[]>([]);
const loaded = ref(false);

async function load() {
  [runs.value, logs.value] = await Promise.all([
    db.motorRuns.orderBy('createdAt').toArray(),
    db.painLogs.orderBy('createdAt').toArray(),
  ]);
  loaded.value = true;
}
onMounted(load);

const m = computed(() => buildReport(runs.value, logs.value));
const symptomText = computed(() => symptomLines(m.value.symptoms, app.pain));
const has = computed(() => ({ ...m.value.has, findings: runs.value.length + logs.value.length > 0 }));

/** The picker starts at today; today itself (or a cleared field) means "not set". */
const setDob = (v: string) => (report.patient.dob = !v || v === today ? '' : v);
const go = (view: 'tests' | 'checkin', tab?: TestTab, hand?: 'right' | 'left') => {
  if (tab) app.testTab = tab;
  if (hand) app.hand = hand;
  app.view = view;
};
const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/* ---------------- PDF and exports ---------------- */

const stamp = () => new Date().toISOString().slice(0, 10);
const today = (() => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
})();
const saving = ref(false);
const pdfError = ref('');

async function savePdf() {
  saving.value = true;
  pdfError.value = '';
  try {
    const { buildSummaryPdf } = await import('../engine/reportPdf');
    const include = { ...report.include };
    for (const k of ['findings', 'tests', 'rom', 'symptoms', 'painMap'] as const) include[k] = include[k] && has.value[k];
    const doc = await buildSummaryPdf({ model: m.value, include, patient: report.patient, painNow: app.pain });
    doc.save(`hand-check-summary-${stamp()}.pdf`);
  } catch {
    pdfError.value = 'The PDF could not be created. Try again, or use your browser’s print option.';
  } finally {
    saving.value = false;
  }
}

function download(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
function exportFhir() {
  const control = m.value.tests[0];
  download(`healthy-hands-fhir-${stamp()}.json`, buildFhirR4Bundle({ rightControlAvg: control.rv, leftControlAvg: control.lv, painLevel: app.pain }));
}
function exportAll() {
  download(`healthy-hands-data-${stamp()}.json`, {
    exportedAt: new Date().toISOString(),
    motorRuns: runs.value,
    painLogs: logs.value,
  });
}
async function clearAll() {
  if (!confirm('Delete every test and check-in saved on this device? This cannot be undone.')) return;
  await Promise.all([db.motorRuns.clear(), db.painLogs.clear()]);
  await load();
}
const menu = ref<HTMLDetailsElement>();
const closeMenu = () => menu.value && (menu.value.open = false);
</script>

<template>
  <div v-if="loaded" class="space-y-6">
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h2 class="text-3xl">Report</h2>
        <p class="hint mt-1">A short summary for your clinician. Untick anything you want to leave out of the PDF.</p>
      </div>
      <div class="flex items-center gap-4">
        <button type="button" class="btn-primary" :disabled="saving" @click="savePdf">{{ saving ? 'Saving…' : 'Save as PDF' }}</button>
        <details ref="menu" class="relative">
          <summary class="btn-quiet cursor-pointer list-none px-0">More</summary>
          <div class="absolute right-0 z-20 mt-2 flex w-56 flex-col rounded-xl border border-line bg-raised p-1.5 text-sm shadow-lg">
            <button type="button" class="rounded-lg px-3 py-2 text-left hover:bg-line/60" @click="exportFhir(); closeMenu()">Download FHIR record</button>
            <button type="button" class="rounded-lg px-3 py-2 text-left hover:bg-line/60" @click="exportAll(); closeMenu()">Download all data</button>
            <button type="button" class="rounded-lg px-3 py-2 text-left text-clay hover:bg-line/60" @click="clearAll(); closeMenu()">Delete all data</button>
          </div>
        </details>
      </div>
    </div>
    <p v-if="pdfError" class="text-sm text-clay" role="alert">{{ pdfError }}</p>

    <div class="divide-y divide-line border-y border-line">
      <ReportSection v-model="report.include.patient" title="Name and birth date" available>
        <div class="flex flex-wrap gap-x-6 gap-y-3">
          <label class="flex items-center gap-2 text-sm text-muted">
            Name
            <input v-model="report.patient.name" type="text" autocomplete="name" class="w-56 rounded-md border border-line bg-transparent px-2 py-1 text-fg" />
          </label>
          <label class="flex items-center gap-2 text-sm text-muted">
            Date of birth
            <input
              type="date"
              :value="report.patient.dob || today"
              :max="today"
              min="1900-01-01"
              class="rounded-md border border-line bg-transparent px-2 py-1"
              :class="report.patient.dob ? 'text-fg' : 'text-muted'"
              @change="setDob(($event.target as HTMLInputElement).value)"
            />
          </label>
        </div>
        <p class="hint mt-2">Saved only on this device. Left at today's date, the PDF leaves a line to fill in.</p>
      </ReportSection>

      <ReportSection v-model="report.include.findings" title="Key findings" :available="has.findings" todo="Nothing recorded yet." @do-it="go('tests')">
        <ul v-if="m.findings.length" class="list-disc space-y-1 pl-5">
          <li v-for="f in m.findings" :key="f">{{ f }}</li>
        </ul>
        <p v-else class="text-muted">No side-to-side difference of 20% or more and no drop from baseline.</p>
        <p v-if="m.extraFindings" class="hint mt-1">{{ m.extraFindings }} more in the full data export.</p>
      </ReportSection>

      <ReportSection v-model="report.include.tests" title="Hand function" :available="has.tests" @do-it="go('tests', 'fitts')">
        <table class="w-full max-w-xl text-sm">
          <thead class="text-left text-muted">
            <tr>
              <th class="pb-1.5 font-normal">Test</th>
              <th class="pb-1.5 font-normal"><span class="mr-1.5 inline-block h-2 w-2 rounded-full bg-hand-r" />Right</th>
              <th class="pb-1.5 font-normal"><span class="mr-1.5 inline-block h-2 w-2 rounded-full bg-hand-l" />Left</th>
              <th class="pb-1.5 font-normal">Difference</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="t in m.functionRows" :key="t.id" class="border-t border-line">
              <td class="py-2 pr-3">{{ t.name }}</td>
              <td class="py-2 pr-3">
                <span class="num inline-block w-7 font-semibold">{{ t.rv ?? '—' }}</span>
                <Sparkline v-if="t.r.length > 1" :points="t.r" color="hand-r" :label="`${t.name} right`" />
              </td>
              <td class="py-2 pr-3">
                <span class="num inline-block w-7 font-semibold">{{ t.lv ?? '—' }}</span>
                <Sparkline v-if="t.l.length > 1" :points="t.l" color="hand-l" :label="`${t.name} left`" />
              </td>
              <td class="num py-2" :class="t.asym != null && t.asym >= 20 ? 'text-clay' : 'text-muted'">
                {{ t.asym == null ? '—' : t.asym === 0 ? 'Even' : `${t.asym}% lower ${t.lower}` }}
              </td>
            </tr>
          </tbody>
        </table>
        <p class="hint mt-2">Scores out of 100 from the latest set. Hover a trend line for earlier sets.</p>
        <p v-for="u in m.untested" :key="u.hand" class="mt-2 text-sm text-muted">
          {{ u.hand === 'left' ? 'Left' : 'Right' }} hand not tested yet for {{ list(u.tests.map((t) => t.name)) }}.
          <button type="button" class="font-semibold text-sage underline underline-offset-2" @click="go('tests', u.tests[0].id as TestTab, u.hand)">Test {{ u.hand }} hand</button>
        </p>
      </ReportSection>

      <ReportSection v-model="report.include.rom" title="Range of motion" :available="has.rom" @do-it="go('tests', 'mirror')">
        <div class="space-y-5">
          <div v-for="h in m.romHands" :key="h">
            <p class="mb-2 text-sm"><span class="font-semibold">{{ h === 'right' ? 'Right' : 'Left' }} hand</span> <span class="text-muted">{{ fmtDate(m.rom[h]!.date) }}</span></p>
            <div class="grid max-w-3xl grid-cols-5 gap-x-2 gap-y-3 sm:grid-cols-9">
              <PoseThumb
                v-for="(p, i) in m.poses"
                :key="p.id"
                :pose="p"
                :side="h"
                :result="m.rom[h]!.poses[i]"
                :neutral-pitch="m.rom[h]!.neutralPitch"
              />
            </div>
          </div>
          <p class="hint">Solid hand: the best position reached. Faint outline: the goal pose.</p>
          <p v-if="m.romHands.length === 1" class="text-sm text-muted">
            {{ m.romHands[0] === 'right' ? 'Left' : 'Right' }} hand not tested yet.
            <button type="button" class="font-semibold text-sage underline underline-offset-2" @click="go('tests', 'mirror', m.romHands[0] === 'right' ? 'left' : 'right')">
              Test {{ m.romHands[0] === 'right' ? 'left' : 'right' }} hand
            </button>
          </p>
        </div>
      </ReportSection>

      <ReportSection v-model="report.include.symptoms" title="Symptoms" :available="has.symptoms" @do-it="go('checkin')">
        <p v-for="line in symptomText" :key="line" class="max-w-2xl">{{ line }}</p>
      </ReportSection>

      <ReportSection v-model="report.include.painMap" title="Pain map" :available="has.painMap" todo="No areas marked yet." @do-it="go('checkin')">
        <div class="flex gap-8">
          <figure v-for="h in HANDS" :key="h" class="w-24">
            <HandMap :counts="m.regionCounts[h]" :side="h" />
            <figcaption class="hint mt-1 text-center capitalize">{{ h }}</figcaption>
          </figure>
        </div>
      </ReportSection>

      <ReportSection v-model="report.include.questions" title="Lines for questions" available>
        <div class="max-w-md space-y-4 pt-2" aria-hidden="true">
          <div v-for="i in 3" :key="i" class="border-b border-line" />
        </div>
      </ReportSection>
    </div>
  </div>
</template>
