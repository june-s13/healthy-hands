// Downloads MediaPipe's hand landmark model into public/models so the app serves it itself.
import { mkdir, writeFile } from 'node:fs/promises';

const URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const res = await fetch(URL);
if (!res.ok) throw new Error(`Model download failed: ${res.status}`);
await mkdir('public/models', { recursive: true });
await writeFile('public/models/hand_landmarker.task', Buffer.from(await res.arrayBuffer()));
console.log('Saved public/models/hand_landmarker.task');
