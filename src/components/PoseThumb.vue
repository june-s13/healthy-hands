<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import type { PoseDef, PoseResult } from '../engine/handPose';
import { STATUS_WORD, drawPoseThumb } from '../engine/poseThumb';
import { app } from '../state';

/** One pose: faint goal outline with the best reached position drawn solid. */
const props = withDefaults(
  defineProps<{ pose: PoseDef; side: 'right' | 'left'; result?: PoseResult; neutralPitch?: number; label?: boolean }>(),
  { label: true, result: undefined, neutralPitch: 0 }
);
const canvas = ref<HTMLCanvasElement>();

function draw() {
  const c = canvas.value;
  if (!c) return;
  const dpr = window.devicePixelRatio || 1;
  const w = c.clientWidth;
  const h = c.clientHeight;
  c.width = w * dpr;
  c.height = h * dpr;
  const g = c.getContext('2d')!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const css = getComputedStyle(document.documentElement);
  const col = (n: string) => `rgb(${css.getPropertyValue(`--${n}`).trim().split(/\s+/).join(',')})`;
  drawPoseThumb(g, w, h, {
    pose: props.pose,
    side: props.side,
    result: props.result,
    neutralPitch: props.neutralPitch,
    colors: { line: col('sage'), ghost: col('muted'), pain: col('clay'), fill: col('ink') },
  });
}

onMounted(draw);
watch(() => [props.result?.status, props.result?.shape, props.side, app.theme], () => requestAnimationFrame(draw));
</script>

<template>
  <figure class="min-w-0" :title="pose.name">
    <canvas ref="canvas" class="aspect-[3/4] w-full" role="img" :aria-label="`${pose.name}: ${result ? STATUS_WORD[result.status] : 'not tried'}`" />
    <figcaption v-if="label" class="mt-1 text-center text-xs leading-tight">
      <span class="block text-muted">{{ pose.short }}</span>
      <span :class="result?.status === 'painful' ? 'text-clay' : result?.status === 'matched' ? 'text-sage' : 'text-fg'">
        {{ result ? STATUS_WORD[result.status] : '—' }}
      </span>
    </figcaption>
  </figure>
</template>
