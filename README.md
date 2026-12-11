<div align="center">
  <img src="docs/logo.png" alt="Healthy Hands logo" width="96" />
  <h1>Healthy Hands</h1>
  <p>
    <a href="https://github.com/june-s13/healthy-hands/actions/workflows/deploy.yml"><img src="https://img.shields.io/github/actions/workflow/status/june-s13/healthy-hands/deploy.yml?branch=main&label=ci&logo=github" alt="CI status" /></a>
    <img src="https://img.shields.io/badge/vue-3.5-4FC08D?logo=vuedotjs&logoColor=white" alt="Vue 3.5" />
    <img src="https://img.shields.io/badge/typescript-5.9-3178C6?logo=typescript&logoColor=white" alt="TypeScript 5.9" />
    <img src="https://img.shields.io/badge/node-20.19%2B-5FA04E?logo=nodedotjs&logoColor=white" alt="Node 20.19+" />
    <a href="LICENSE"><img src="https://img.shields.io/github/license/june-s13/healthy-hands" alt="License" /></a>
    <a href="https://june-s13.github.io/healthy-hands/"><img src="https://img.shields.io/badge/demo-live-2f6f5f" alt="Live demo" /></a>
  </p>
  <p>Private hand and wrist self-checks: webcam range of motion, motor tests, symptom surveys, a one-page summary for your clinician, and a breathing studio. Runs entirely in the browser.</p>
  <p><a href="https://june-s13.github.io/healthy-hands/"><strong>Open the app →</strong></a></p>
</div>

> **Not a medical diagnosis.** Healthy Hands helps you notice patterns and bring clear notes to a healthcare professional.

## Features

- **Range of motion (webcam).** MediaPipe's 21-landmark hand tracking runs on your device. Copy nine guided poses: open spread, five tendon glides, thumb to fingertips, wrist up and down. Poses complete automatically once held for about a second; tracking is smoothed and tolerant of webcam noise. Each pose has "Too painful, skip pose" and "Next", and any result can be corrected before saving. Your best position per pose is saved and shown as a small drawing over the goal pose, on the review screen, in the report and in the PDF.
- **Motor tests, three-run baselines.** Control is an aim trainer: dots spawn at random spots and sizes, and each hit is scored as an ISO 9241-9 Fitts trial. Finger endurance measures tap rate and slow-down. Steadiness has you follow a small, slowly drifting circle, measuring drift and tremor. Every press gets instant feedback, and releasing early never counts against you.
- **Pain-aware throughout.** One discomfort slider; at 7/10 every test and the camera game pause.
- **Check-in.** One page: tap-to-mark pain map, symptoms, triggers and a brief 8-question survey (adapted from QuickDASH and BCTQ, unscored).
- **Report.** Pick which sections to include; anything not done yet is greyed out with a shortcut to do it. One click saves a one-page PDF for a primary care provider: key findings, right vs left scores, range-of-motion drawings (what you reached vs the goal), symptoms, a pain map and lines for questions. FHIR R4 export too.
- **Breathe.** Six pacers (Box, 4-7-8, Coherent, Physiological sigh, Wim Hof, Tibetan fire breath) with full-screen mode, and 32 ambient sounds synthesized live with the Web Audio API.

## Screenshots

| Range of motion | Check your results |
| :---: | :---: |
| ![Range of motion](docs/screenshots/01-range-of-motion.png) | ![Verify results](docs/screenshots/02-verify-results.png) |

| Report | Breathe |
| :---: | :---: |
| ![Report](docs/screenshots/03-report.png) | ![Breathe](docs/screenshots/04-breathe.png) |

## Quick start

```bash
npm install
npm run fetch-model   # optional: self-host the hand model (about 8 MB) in public/models
npm run test          # metrics, pose-matching and FHIR unit tests
npm run dev
npm run build         # type-check and build the installable PWA to dist/
```

Without `fetch-model` the hand model loads once from Google's model storage and is then cached for offline use. The WebAssembly runtime always ships with the app.

## Project layout

```
src/
  App.vue                 header, discomfort strip, views, footer
  state.ts                shared state: view, hand, device, discomfort, theme
  style.css               colour tokens (dark and light) and the few shared classes
  components/
    TestsView.vue         test tabs and settings
    BaselineRunner.vue    three-run sets, saving, pain stop
    tests/                FittsTest, TapTest, HoldTest, MirrorGame
    CheckinView.vue       symptoms + brief survey, one page
    ReportView.vue        report with section chooser
    BreatheView.vue       pacers and sound mixer
  engine/
    handPose.ts           landmark features, the nine poses, scoring
    guideHand.ts          procedural 3D guide hand (also drives the tests)
    handTracker.ts        MediaPipe loader
    metrics.ts            Fitts, tap, hold, asymmetry, drift
    checkinSurvey.ts      the 8 survey questions
    reportData.ts         report model shared by screen and PDF
    reportPdf.ts          PDF summary (jsPDF, loaded on demand)
    poseThumb.ts          reached-vs-goal pose drawings (screen and PDF)
    soundscape.ts         32 synthesized sounds and the mixer
    storage.ts / fhir.ts  IndexedDB (Dexie) and FHIR export
```

People's results are stored only in their own browser, so nothing personal ever reaches the repository or the Pages site.

Survey questions adapted from QuickDASH (© Institute for Work & Health) and the BCTQ (Levine et al., 1993); the short form is not a validated instrument.
