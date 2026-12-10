<script setup lang="ts">
const creator = {
  name: 'Junaid Hussain',
  role: 'software developer and data analyst',
  personalSpark:
    "My hand problems didn't start overnight. They built up over years of marathon gaming sessions and sitting badly at a desk, until stiffness and soreness were part of my normal day. When I finally looked for help, I had no record of when it started or what made it worse. Healthy Hands is the tool I wish I'd had: a simple way to notice changes early and walk into an appointment prepared.",
  whatMyHandsDoMost: 'Gaming, typing and writing',
  favoriteResetHabit: 'High-intensity interval training and ice packing my hands',
  githubUrl: 'https://github.com/june-s13/healthy-hands',
  contactEmail: 'junaidhussain2077@gmail.com',
};

const filled = (v: string) => !!v && !v.startsWith('[') && !v.includes('YOUR-USERNAME');
const byline = [creator.name, creator.role, creator.location].filter(filled).join(', ');
const details = [
  { label: 'My hands mostly', value: creator.whatMyHandsDoMost },
  { label: 'Favorite reset', value: creator.favoriteResetHabit },
].filter((d) => filled(d.value));
</script>

<template>
  <article class="max-w-2xl space-y-10">
    <div class="space-y-4">
      <h2 class="text-3xl">Built for hands that work hard every day</h2>
      <p v-if="byline" class="hint">By {{ byline }}</p>
      <p>
        Wrist tension, stiff fingers and tingling are easy to brush off until they get in the way. At an appointment it is
        hard to remember when it started, how your two hands compare, or which movements set it off. Healthy Hands records
        that as you go, so you can spot patterns early and bring a clear one-page summary to a clinician.
      </p>
      <p v-if="filled(creator.personalSpark)">{{ creator.personalSpark }}</p>
    </div>

    <section class="space-y-4">
      <h3 class="text-xl">How it works</h3>
      <dl class="space-y-4">
        <div>
          <dt class="font-semibold">Private by default</dt>
          <dd class="text-muted">No account and no server. Results stay in this browser, and hand tracking runs on your device.</dd>
        </div>
        <div>
          <dt class="font-semibold">Gentle, never push-through</dt>
          <dd class="text-muted">Every test can be stopped or skipped when something hurts, and tests pause when discomfort reaches 7 out of 10.</dd>
        </div>
        <div>
          <dt class="font-semibold">Ready for your clinician</dt>
          <dd class="text-muted">Test results and check-ins become a short PDF you can bring to an appointment, plus a standard FHIR record.</dd>
        </div>
      </dl>
    </section>

    <section v-if="details.length" class="space-y-3">
      <h3 class="text-xl">About me</h3>
      <dl class="grid grid-cols-[auto_1fr] gap-x-8 gap-y-2">
        <template v-for="d in details" :key="d.label">
          <dt class="text-muted">{{ d.label }}</dt>
          <dd>{{ d.value }}</dd>
        </template>
      </dl>
    </section>

    <p class="text-sm text-muted">
      <a v-if="filled(creator.githubUrl)" :href="creator.githubUrl" target="_blank" rel="noreferrer" class="text-sage underline underline-offset-2">Source on GitHub</a>
      <template v-if="filled(creator.githubUrl) && filled(creator.contactEmail)">. </template>
      <a v-if="filled(creator.contactEmail)" :href="`mailto:${creator.contactEmail}`" class="text-sage underline underline-offset-2">{{ creator.contactEmail }}</a>
    </p>
  </article>
</template>
