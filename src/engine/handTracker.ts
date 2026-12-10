import { HandLandmarker } from '@mediapipe/tasks-vision';
// The WebAssembly runtime ships with the app, so no code is fetched from a CDN.
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';

/** Run `npm run fetch-model` to self-host the model; otherwise it loads once from Google and is cached offline. */
const LOCAL_MODEL = `${import.meta.env.BASE_URL}models/hand_landmarker.task`;
const CDN_MODEL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

async function hasLocalModel() {
  try {
    const r = await fetch(LOCAL_MODEL, { method: 'HEAD' });
    return r.ok && !(r.headers.get('content-type') ?? '').includes('text/html');
  } catch {
    return false;
  }
}

let pending: Promise<HandLandmarker> | null = null;

/** Loads MediaPipe's 21-landmark hand model once; video frames never leave the device. */
export function loadHandLandmarker(): Promise<HandLandmarker> {
  pending ??= (async () => {
    const fileset = { wasmLoaderPath, wasmBinaryPath };
    const modelAssetPath = (await hasLocalModel()) ? LOCAL_MODEL : CDN_MODEL;
    const create = (delegate: 'GPU' | 'CPU') =>
      HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath, delegate },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.6,
        minHandPresenceConfidence: 0.6,
        minTrackingConfidence: 0.5,
      });
    try {
      return await create('GPU');
    } catch {
      return await create('CPU');
    }
  })();
  pending.catch(() => (pending = null));
  return pending;
}
