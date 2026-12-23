// SignBridge inference core - a dependency-free port of ml/src/features.py and
// the scikit-learn MLP forward pass. The same file is used by the browser
// (client/src/lib/signModel.js) and by Node (server/src/ml/signModel.js).
// tests/parity_test.mjs verifies it reproduces the Python predictions.

const TIPS = [4, 8, 12, 16, 20];
const CHAINS = [
  [0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [0, 9, 10, 11, 12], [0, 13, 14, 15, 16], [0, 17, 18, 19, 20],
];
const TIP_PAIRS = [];
for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) TIP_PAIRS.push([TIPS[i], TIPS[j]]);

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => Math.sqrt(dot(a, a));

/**
 * @param {number[][]} landmarks 21 x [x, y, z] in pixel-proportional units
 *        (MediaPipe x, y * height/width, z)
 * @param {"Left"|"Right"} handedness
 * @returns {Float64Array} 88 features
 */
export function landmarksToFeatures(landmarks, handedness) {
  if (!Array.isArray(landmarks) || landmarks.length !== 21) throw new Error("expected 21 landmarks");
  const w = landmarks[0];
  const p = landmarks.map((q) => [q[0] - w[0], q[1] - w[1], (q[2] ?? 0) - (w[2] ?? 0)]);
  if (handedness === "Left") p.forEach((q) => { q[0] = -q[0]; });
  const scale = norm(p[9]) || 1e-6;
  p.forEach((q) => { q[0] /= scale; q[1] /= scale; q[2] /= scale; });

  const out = [];
  p.forEach((q) => out.push(q[0], q[1], q[2]));
  TIP_PAIRS.forEach(([a, b]) => out.push(norm(sub(p[a], p[b]))));
  CHAINS.forEach((ch) => {
    for (let k = 1; k < 4; k++) {
      const v1 = sub(p[ch[k]], p[ch[k - 1]]);
      const v2 = sub(p[ch[k + 1]], p[ch[k]]);
      const c = dot(v1, v2) / ((norm(v1) * norm(v2)) || 1e-6);
      out.push(Math.acos(Math.min(1, Math.max(-1, c))));
    }
  });
  return Float64Array.from(out);
}

const relu = (x) => (x > 0 ? x : 0);

export class SignModel {
  /** @param {object} json contents of ml/models/model.json */
  constructor(json) {
    this.meta = json;
    this.labels = json.labels;
    this.mean = Float64Array.from(json.scaler.mean);
    this.scale = Float64Array.from(json.scaler.scale);
    // sklearn stores W as [in][out]
    this.layers = json.layers.map(({ W, b }) => ({ W, b: Float64Array.from(b), nIn: W.length, nOut: b.length }));
  }

  /** raw 88-feature vector -> probabilities (softmax) */
  predictProba(features) {
    let h = new Float64Array(features.length);
    for (let i = 0; i < features.length; i++) h[i] = (features[i] - this.mean[i]) / (this.scale[i] || 1);
    this.layers.forEach((L, li) => {
      const o = new Float64Array(L.nOut);
      for (let j = 0; j < L.nOut; j++) o[j] = L.b[j];
      for (let i = 0; i < L.nIn; i++) {
        const hi = h[i];
        if (hi === 0) continue;
        const row = L.W[i];
        for (let j = 0; j < L.nOut; j++) o[j] += hi * row[j];
      }
      const last = li === this.layers.length - 1;
      if (!last) for (let j = 0; j < o.length; j++) o[j] = relu(o[j]);
      h = o;
    });
    const m = Math.max(...h);
    let s = 0;
    const e = h.map((v) => { const x = Math.exp(v - m); s += x; return x; });
    return e.map((v) => v / s);
  }

  /** landmarks -> { label, confidence, top3 } */
  predict(landmarks, handedness = "Right") {
    const p = this.predictProba(landmarksToFeatures(landmarks, handedness));
    const idx = [...p.keys()].sort((a, b) => p[b] - p[a]).slice(0, 3);
    return {
      label: this.labels[idx[0]],
      confidence: p[idx[0]],
      top3: idx.map((i) => ({ label: this.labels[i], p: p[i] })),
      probs: p,
    };
  }
}
