<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import type { HandLandmarker } from '@mediapipe/tasks-vision';
import { app, painStop } from '../../state';
import { db, newSessionId } from '../../engine/storage';
import {
  POSES, RELAXED, OPPOSE_ORDER, TOUCH_DIST, HAND_CONNECTIONS, FINGERTIPS,
  HOLD, createMatcher, mirrorScore, pickHand, normalizeHand, type PoseResult, type PoseStatus, type Pt,
} from '../../engine/handPose';
import { blendShape, drawGuideHand, guideLandmarks, VIEW_SIDE } from '../../engine/guideHand';
import PoseThumb from '../PoseThumb.vue';

const POSE_MS = 25000;      // time per pose (only while a hand is visible)

type Phase = 'idle' | 'loading' | 'playing' | 'verify' | 'saved' | 'error';
const phase = ref<Phase>('idle');
const error = ref('');

const video = ref<HTMLVideoElement>();
const overlay = ref<HTMLCanvasElement>();
const guide = ref<HTMLCanvasElement>();

let landmarker: HandLandmarker | null = null;
let stream: MediaStream | null = null;
let raf = 0;
let guideRaf = 0;
let lastVideoTime = -1;
let lastFrame = 0;

// Session state
const queue = ref<number[]>([]);      // pose indices still to play
const qi = ref(0);
const results = ref<PoseResult[]>(POSES.map(blankResult));
const live = reactive({ match: 0, holdMs: 0, poseMs: 0, handSeen: false, celebrate: false });
const ctx = reactive({ neutralPitch: 0, touched: 0 });
const pitchSamples: number[] = [];
let touchFrames = 0;
const matcher = createMatcher();
const savedScore = ref(0);

const poseIdx = computed(() => queue.value[qi.value] ?? 0);
const pose = computed(() => POSES[poseIdx.value]);
const paused = computed(() => painStop.value);

function blankResult(_: unknown, i: number): PoseResult {
  const p = POSES[i];
  return { id: p.id, name: p.name, status: 'skipped', best: 0, measure: null, unit: p.unit };
}

/* ---------------- camera + model ---------------- */

async function start(indices = POSES.map((_, i) => i)) {
  phase.value = 'loading';
  error.value = '';
  try {
    [landmarker, stream] = await Promise.all([
      import('../../engine/handTracker').then((m) => m.loadHandLandmarker()),
      stream ?? navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } }, audio: false }),
    ]);
  } catch (e) {
    const name = (e as DOMException)?.name;
    error.value =
      name === 'NotAllowedError'
        ? 'Camera access is blocked. Allow the camera for this site in your browser settings, then try again.'
        : name === 'NotFoundError'
          ? 'No camera was found. Connect a webcam and try again.'
          : 'The hand model could not load. The first run needs an internet connection; after that it works offline.';
    phase.value = 'error';
    return;
  }
  queue.value = indices;
  qi.value = 0;
  for (const i of indices) results.value[i] = blankResult(null, i);
  resetPose();
  phase.value = 'playing';
  // wait for the <video> to render
  requestAnimationFrame(async () => {
    const v = video.value!;
    v.srcObject = stream;
    await v.play().catch(() => undefined);
    lastFrame = performance.now();
    loop();
  });
}

function stopCamera() {
  cancelAnimationFrame(raf);
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}

/* ---------------- game loop ---------------- */

function resetPose() {
  Object.assign(live, { match: 0, holdMs: 0, poseMs: 0, celebrate: false });
  matcher.resetPose();
  ctx.touched = 0;
  touchFrames = 0;
}

function finishPose(status: PoseStatus) {
  const r = results.value[poseIdx.value];
  r.status = status === 'skipped' && r.best >= 0.3 ? 'partial' : status;
  if (status === 'matched') r.best = 1;
  if (qi.value + 1 >= queue.value.length) {
    stopCamera();
    phase.value = 'verify';
    return;
  }
  qi.value++;
  resetPose();
}

function loop() {
  raf = requestAnimationFrame(loop);
  const v = video.value;
  if (!v || !landmarker || v.readyState < 2 || v.currentTime === lastVideoTime) return;
  lastVideoTime = v.currentTime;
  const now = performance.now();
  const dt = Math.min(100, now - lastFrame);
  lastFrame = now;

  const res = landmarker.detectForVideo(v, now);
  const idx = pickHand(res.landmarks as Pt[][], app.hand);
  draw(res.landmarks as Pt[][], idx);
  live.handSeen = idx >= 0;
  if (idx < 0) matcher.lost();
  if (paused.value || live.celebrate || idx < 0) return;

  const p = pose.value;
  const r = results.value[poseIdx.value];
  const step = matcher.step(res.worldLandmarks[idx] as Pt[], p, ctx, dt);
  const f = step.features;
  live.match = step.match;
  live.holdMs = step.heldMs;

  if (p.id === 'oppose' && ctx.touched < 4) {
    touchFrames = f.thumbTo[OPPOSE_ORDER[ctx.touched]] < TOUCH_DIST ? touchFrames + 1 : 0;
    if (touchFrames >= 3) {
      ctx.touched++;
      touchFrames = 0;
    }
  }
  if (p.calibrates && step.match > 0.5) {
    pitchSamples.push(f.pitch);
    const sorted = [...pitchSamples].sort((a, b) => a - b);
    ctx.neutralPitch = sorted[Math.floor(sorted.length / 2)];
  }

  // Remember the best moment: highest match, then the furthest range once matched.
  const m = Math.round(p.measure(f, ctx));
  if (step.match > r.best + 0.01) {
    r.best = step.match;
    r.measure = m;
    r.shape = normalizeHand(step.hand);
  } else if (step.match >= HOLD.enter && r.measure != null && (p.lowerIsBetter ? m < r.measure : m > r.measure)) {
    r.measure = m;
    r.shape = normalizeHand(step.hand);
  }

  live.poseMs += dt;
  if (step.done) {
    live.celebrate = true;
    const at = qi.value;
    setTimeout(() => {
      if (phase.value === 'playing' && qi.value === at && live.celebrate) finishPose('matched');
    }, 700);
  } else if (live.poseMs >= POSE_MS) {
    finishPose('skipped');
  }
}

function draw(hands: Pt[][], scored: number) {
  const c = overlay.value;
  const v = video.value;
  if (!c || !v) return;
  if (c.width !== v.videoWidth) {
    c.width = v.videoWidth;
    c.height = v.videoHeight;
  }
  const g = c.getContext('2d')!;
  const css = getComputedStyle(document.documentElement);
  const col = (n: string) => `rgb(${css.getPropertyValue(`--${n}`).trim().split(/\s+/).join(',')})`;
  g.clearRect(0, 0, c.width, c.height);
  const X = (p: Pt) => (1 - p.x) * c.width; // mirror to match the video
  const Y = (p: Pt) => p.y * c.height;
  hands.forEach((h, i) => {
    const main = i === scored;
    g.globalAlpha = main ? 1 : 0.45;
    g.strokeStyle = main ? col('sage') : '#ffffff';
    g.lineWidth = main ? 4 : 2;
    g.lineCap = 'round';
    for (const [a, b] of HAND_CONNECTIONS) {
      g.beginPath();
      g.moveTo(X(h[a]), Y(h[a]));
      g.lineTo(X(h[b]), Y(h[b]));
      g.stroke();
    }
    g.fillStyle = main ? '#ffffff' : '#ffffffaa';
    for (const p of h) {
      g.beginPath();
      g.arc(X(p), Y(p), main ? 4 : 3, 0, Math.PI * 2);
      g.fill();
    }
    if (main && pose.value.id === 'oppose' && ctx.touched < 4) {
      const tip = h[FINGERTIPS[ctx.touched + 1]];
      g.strokeStyle = '#ffffff';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(X(tip), Y(tip), 14, 0, Math.PI * 2);
      g.stroke();
    }
  });
  g.globalAlpha = 1;
}

/* ---------------- animated guide ---------------- */

function animateGuide() {
  guideRaf = requestAnimationFrame(animateGuide);
  const c = guide.value;
  if (!c) return;
  const dpr = window.devicePixelRatio || 1;
  const { clientWidth: w, clientHeight: h } = c;
  if (c.width !== w * dpr) {
    c.width = w * dpr;
    c.height = h * dpr;
  }
  const g = c.getContext('2d')!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const t = performance.now() / 1000;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wave = reduce ? 1 : Math.min(1, Math.max(0, (0.5 - 0.5 * Math.cos(t * 1.9)) * 1.35 - 0.1));
  const p = phase.value === 'playing' ? pose.value : POSES[0];
  const shape = blendShape(RELAXED, p.guide, wave);
  const opp = p.guide.oppose ? (phase.value === 'playing' ? Math.min(3, ctx.touched) : Math.floor(t / 1.2) % 4) : null;
  const pts = guideLandmarks(shape, app.hand, opp != null && wave > 0.6 ? opp : null);
  const css = getComputedStyle(document.documentElement);
  const col = (n: string) => `rgb(${css.getPropertyValue(`--${n}`).trim().split(/\s+/).join(',')})`;
  drawGuideHand(g, pts, w, h, { stroke: col('sage'), fill: col('raised'), mirror: true, yaw: p.id.startsWith('wrist') ? VIEW_SIDE : undefined, thumbFront: shape.thumbTuck > 0.2 || (opp != null && wave > 0.6) });
}

/* ---------------- verify + save ---------------- */

const statusLabels: Record<PoseStatus, string> = {
  matched: 'Matched',
  partial: 'Partly',
  skipped: 'Could not do',
  painful: 'Too painful',
};
const score = computed(() => mirrorScore(results.value));
const redo = computed(() => results.value.flatMap((r, i) => (r.status === 'skipped' || r.status === 'partial' ? [i] : [])));

const saveError = ref('');

/* Offer the other hand when it has no camera session yet. */
const otherHand = computed(() => (app.hand === 'right' ? 'left' : 'right'));
const otherTested = ref(true);
watch(phase, async (ph) => {
  if (ph === 'verify' || ph === 'saved')
    otherTested.value = (await db.motorRuns.filter((r) => r.testType === 'mirror' && r.hand === otherHand.value).count()) > 0;
});
async function testOtherHand(saveFirst: boolean) {
  if (saveFirst) {
    await save();
    if (saveError.value) return;
  }
  app.hand = otherHand.value;
  start();
}
async function save() {
  saveError.value = '';
  try {
    await db.motorRuns.add({
      createdAt: Date.now(),
      sessionId: newSessionId(),
      hand: app.hand,
      device: 'camera',
      testType: 'mirror',
      score: score.value,
      painLevel: app.pain,
      // Plain copies: IndexedDB cannot store reactive proxies (e.g. the saved hand shapes).
      rawMetrics: { poses: JSON.parse(JSON.stringify(results.value)) as PoseResult[], neutralPitch: ctx.neutralPitch },
    });
  } catch {
    saveError.value = 'Results could not be saved. Check that this browser allows site storage, then try again.';
    return;
  }
  savedScore.value = score.value;
  phase.value = 'saved';
}

function endEarly() {
  stopCamera();
  phase.value = 'verify';
}

function onKey(e: KeyboardEvent) {
  if (phase.value !== 'playing' || e.target instanceof HTMLInputElement) return;
  if (e.key === 'p' || e.key === 'P') finishPose('painful');
  if (['n', 'N', 's', 'S'].includes(e.key)) finishPose('skipped');
}

watch(() => app.hand, () => {
  if (phase.value === 'playing') {
    for (const i of queue.value) results.value[i] = blankResult(null, i);
    qi.value = 0;
    resetPose();
  }
});

onMounted(() => {
  animateGuide();
  window.addEventListener('keydown', onKey);
});
onUnmounted(() => {
  stopCamera();
  cancelAnimationFrame(guideRaf);
  window.removeEventListener('keydown', onKey);
});
</script>

<template>
  <div class="space-y-5">
    <div v-if="phase !== 'verify' && phase !== 'saved'" class="grid gap-3 md:grid-cols-[3fr_2fr]">
      <div v-if="phase === 'playing'" class="stage aspect-[4/3]">
        <video ref="video" class="absolute inset-0 h-full w-full -scale-x-100 object-cover" playsinline muted />
        <canvas ref="overlay" class="absolute inset-0 h-full w-full object-cover" />
        <p v-if="paused" class="absolute inset-x-0 bottom-0 bg-ink/80 p-3 text-center text-sm text-clay">
          Paused at discomfort 7 or above. Lower the slider when you are ready, or skip this pose.
        </p>
        <p v-else-if="!live.handSeen" class="absolute inset-x-0 bottom-0 bg-ink/70 p-3 text-center text-sm">
          Show your {{ app.hand }} hand, about an arm's length from the camera.
        </p>
      </div>
      <div v-else class="flex flex-col justify-center gap-4 py-2 md:pr-10">
        <p class="max-w-md">Copy nine guided hand poses: an open spread, five tendon glides, thumb to fingertips and two wrist bends.</p>
        <p class="hint max-w-md">Sit about an arm's length from the camera with your wrist in view. Tracking runs on this device; video is never uploaded or saved.</p>
        <p v-if="error" class="max-w-md text-sm text-clay" role="alert">{{ error }}</p>
        <div>
          <button type="button" class="btn-primary" :disabled="painStop || phase === 'loading'" @click="start()">
            {{ phase === 'loading' ? 'Starting camera…' : error ? 'Try again' : 'Start camera' }}
          </button>
        </div>
      </div>
      <div class="stage aspect-[4/3] md:aspect-auto md:min-h-[360px]">
        <canvas ref="guide" class="absolute inset-0 h-full w-full" aria-hidden="true" />
        <p class="absolute left-4 top-3 text-sm text-muted">Guide</p>
      </div>
    </div>

    <!-- Live pose panel -->
    <div v-if="phase === 'playing'" class="grid gap-4 md:grid-cols-[3fr_2fr]">
      <div>
        <p class="num text-sm text-muted">Pose {{ qi + 1 }} of {{ queue.length }}</p>
        <h3 class="mt-1 text-2xl">{{ pose.name }}</h3>
        <p class="mt-2 max-w-prose">{{ pose.cue }}</p>
        <p v-if="pose.id === 'oppose'" class="num mt-2 text-sm text-muted">
          {{ ctx.touched < 4 ? `Next: ${['index', 'middle', 'ring', 'little'][ctx.touched]} finger (${ctx.touched} of 4 done)` : 'All four touched' }}
        </p>
      </div>
      <div class="space-y-3 md:pt-6">
        <div class="flex items-baseline justify-between text-sm">
          <span>{{ live.celebrate ? 'Matched' : live.holdMs > 0 ? 'Hold it…' : 'Match' }}</span>
          <span class="num text-muted">{{ Math.round(live.match * 100) }}%</span>
        </div>
        <div class="h-2 overflow-hidden rounded-full bg-line" role="meter" :aria-valuenow="Math.round(live.match * 100)" aria-valuemin="0" aria-valuemax="100" aria-label="Pose match">
          <div
            class="h-full rounded-full transition-[width] duration-150"
            :class="live.holdMs > 0 || live.celebrate ? 'bg-sage' : 'bg-sage/50'"
            :style="{ width: `${Math.round((live.celebrate ? 1 : live.holdMs > 0 ? Math.max(live.match, live.holdMs / HOLD.needMs) : live.match) * 100)}%` }"
          />
        </div>
        <div class="flex flex-wrap items-center gap-x-3 gap-y-2 pt-1">
          <button type="button" class="btn-pain" title="Shortcut: P" aria-keyshortcuts="P" @click="finishPose('painful')">Too painful, skip pose</button>
          <button type="button" class="btn border border-line text-fg hover:border-muted" title="Shortcut: N" aria-keyshortcuts="N" @click="finishPose('skipped')">Next</button>
          <button type="button" class="btn-quiet px-0" @click="endEarly">End and review</button>
        </div>
        <p class="text-xs text-muted">If the camera misreads a pose, you can correct it before saving.</p>
      </div>
      <ol class="flex gap-1.5 md:col-span-2" aria-label="Pose progress">
        <li
          v-for="(i, k) in queue"
          :key="i"
          :title="POSES[i].name"
          class="h-1.5 flex-1 rounded-full"
          :class="k < qi ? (results[i].status === 'painful' ? 'bg-clay' : results[i].status === 'matched' ? 'bg-sage' : 'bg-muted/60') : k === qi ? 'bg-fg' : 'bg-line'"
        />
      </ol>
    </div>

    <!-- Verify & adjust -->
    <div v-if="phase === 'verify'" class="space-y-5">
      <div>
        <h3 class="text-2xl">Check your results</h3>
        <p class="hint mt-1">Correct anything the camera got wrong before saving. Poses marked too painful are left out of the score.</p>
      </div>
      <ul class="max-w-3xl divide-y divide-line border-y border-line">
        <li v-for="(r, i) in results" :key="r.id" class="grid grid-cols-[56px_1fr] items-center gap-x-4 gap-y-2 py-2 sm:grid-cols-[56px_1fr_auto]">
          <PoseThumb :pose="POSES[i]" :side="app.hand" :result="r" :neutral-pitch="ctx.neutralPitch" :label="false" class="row-span-2 sm:row-span-1" />
          <span :id="`res-${r.id}`">{{ r.name }}</span>
          <div class="flex flex-wrap gap-1.5" role="radiogroup" :aria-labelledby="`res-${r.id}`">
            <button
              v-for="(label, k) in statusLabels"
              :key="k"
              type="button"
              role="radio"
              :aria-checked="r.status === k"
              class="rounded-full border px-2.5 py-1 text-xs transition-colors"
              :class="r.status === k ? (k === 'painful' ? 'border-clay bg-clay/15 text-clay' : 'border-sage bg-sage/20 text-fg') : 'border-line text-muted hover:text-fg'"
              @click="r.status = k"
            >
              {{ label }}
            </button>
          </div>
        </li>
      </ul>
      <p class="hint">Solid hand: your best position. Faint outline: the goal pose.</p>
      <p v-if="saveError" class="text-sm text-clay" role="alert">{{ saveError }}</p>
      <div class="flex flex-wrap items-center gap-x-6 gap-y-3">
        <button type="button" class="btn-primary" @click="save">Save results ({{ score }}/100)</button>
        <button v-if="redo.length" type="button" class="btn-quiet px-0" :disabled="painStop" @click="start(redo)">
          Retry {{ redo.length }} missed {{ redo.length === 1 ? 'pose' : 'poses' }}
        </button>
        <button type="button" class="btn-quiet px-0" @click="phase = 'idle'">Discard</button>
      </div>
      <p v-if="!otherTested" class="text-sm text-muted">
        Your {{ otherHand }} hand hasn't been tested yet.
        <button type="button" class="font-semibold text-sage underline underline-offset-2" :disabled="painStop" @click="testOtherHand(true)">Save and test {{ otherHand }} hand</button>
      </p>
    </div>

    <div v-if="phase === 'saved'" class="space-y-3">
      <h3 class="text-2xl">Saved: {{ savedScore }}/100</h3>
      <p class="hint">Your results are in the Report.</p>
      <div class="flex flex-wrap items-center gap-x-6 gap-y-2">
        <button v-if="!otherTested" type="button" class="btn-primary" :disabled="painStop" @click="testOtherHand(false)">Test {{ otherHand }} hand</button>
        <button type="button" :class="otherTested ? 'btn-primary' : 'btn-quiet px-0'" :disabled="painStop" @click="start()">Play again</button>
      </div>
    </div>
  </div>
</template>
