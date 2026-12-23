// MediaPipe HandLandmarker (WASM + GPU) - runs fully in the browser.
import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";

const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const TASK = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

let shared = null;
export function getHandTracker() {
  if (!shared) {
    shared = (async () => {
      const files = await FilesetResolver.forVisionTasks(WASM);
      const opts = (delegate) => ({
        baseOptions: { modelAssetPath: TASK, delegate },
        runningMode: "VIDEO", numHands: 1,
        minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
      });
      try { return await HandLandmarker.createFromOptions(files, opts("GPU")); }
      catch { return HandLandmarker.createFromOptions(files, opts("CPU")); }
    })();
    shared.catch(() => { shared = null; });
  }
  return shared;
}

export const CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

export function drawHand(ctx, lm, w, h, color = "#ff6b3d") {
  ctx.clearRect(0, 0, w, h);
  if (!lm) return;
  ctx.lineCap = "round";
  ctx.lineWidth = Math.max(2, w / 220);
  ctx.strokeStyle = "rgba(255,253,248,0.9)";
  ctx.beginPath();
  CONNECTIONS.forEach(([a, b]) => { ctx.moveTo(lm[a].x * w, lm[a].y * h); ctx.lineTo(lm[b].x * w, lm[b].y * h); });
  ctx.stroke();
  lm.forEach((p, i) => {
    ctx.beginPath();
    ctx.fillStyle = [4, 8, 12, 16, 20].includes(i) ? color : "#fffdf8";
    ctx.arc(p.x * w, p.y * h, [4, 8, 12, 16, 20].includes(i) ? w / 110 : w / 170, 0, Math.PI * 2);
    ctx.fill();
  });
}
