import { useCallback, useEffect, useRef, useState } from "react";
import { drawHand, getHandTracker } from "./handTracker.js";
import { loadSignModel } from "./modelLoader.js";

const WINDOW = 10;     // frames used for the majority vote
const AGREE = 7;       // frames that must agree
const NO_HAND_SPACE_MS = 1400;

/**
 * Camera -> MediaPipe landmarks -> MLP -> temporal smoothing -> committed letters.
 * options: { holdMs, minConfidence, autoSpace, commit (bool), onCommit(letter) }
 */
export function useSignStream(options = {}) {
  const opts = useRef(options);
  opts.current = options;

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(0);
  const st = useRef({ hist: [], candidate: null, since: 0, lastCommit: null, lastCommitAt: 0, lastHandAt: 0, spaced: true });

  const [status, setStatus] = useState("idle"); // idle | loading | running | denied | error
  const [error, setError] = useState("");
  const [pred, setPred] = useState(null);       // { label, confidence, top3, probs, labels }
  const [hold, setHold] = useState(0);          // 0..1 progress towards commit
  const [hasHand, setHasHand] = useState(false);
  const [fps, setFps] = useState(0);
  const lastFrame = useRef({ landmarks: null, handedness: "Right" });

  const stop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setStatus("idle"); setPred(null); setHold(0); setHasHand(false);
  }, []);

  const start = useCallback(async () => {
    setError(""); setStatus("loading");
    try {
      const [tracker, model, stream] = await Promise.all([
        getHandTracker(),
        loadSignModel(),
        navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }),
      ]);
      streamRef.current = stream;
      const video = videoRef.current;
      video.srcObject = stream;
      await video.play();
      setStatus("running");

      let lastTs = -1, frames = 0, fpsT = performance.now();
      const loop = () => {
        rafRef.current = requestAnimationFrame(loop);
        if (video.readyState < 2 || video.currentTime === lastTs) return;
        lastTs = video.currentTime;
        const now = performance.now();
        const res = tracker.detectForVideo(video, now);
        const canvas = canvasRef.current;
        const W = video.videoWidth, H = video.videoHeight;
        if (canvas && (canvas.width !== W || canvas.height !== H)) { canvas.width = W; canvas.height = H; }
        const lm = res.landmarks?.[0];
        drawHand(canvas?.getContext("2d"), lm, W, H);
        frames++;
        if (now - fpsT > 1000) { setFps(frames); frames = 0; fpsT = now; }
        handleFrame(lm, res.handednesses?.[0]?.[0]?.categoryName || "Right", W, H, model, now);
      };
      loop();
    } catch (e) {
      console.error(e);
      if (e?.name === "NotAllowedError") { setStatus("denied"); setError("Camera permission was blocked. Allow it in the address bar and try again."); }
      else { setStatus("error"); setError(e?.message || "Could not start the camera"); }
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function handleFrame(lm, handedness, W, H, model, now) {
    const s = st.current;
    const o = opts.current;
    if (!lm) {
      setHasHand(false); setHold(0); s.hist = []; s.candidate = null;
      if (o.commit && o.autoSpace && !s.spaced && s.lastHandAt && now - s.lastHandAt > NO_HAND_SPACE_MS) {
        s.spaced = true; s.lastCommit = null; o.onCommit?.(" ", 1);
      }
      return;
    }
    setHasHand(true);
    s.lastHandAt = now;
    // pixel-proportional coordinates (see ml/src/features.py)
    const pts = lm.map((p) => [p.x, (p.y * H) / W, p.z]);
    lastFrame.current = { landmarks: pts, handedness };
    const r = model.predict(pts, handedness);
    setPred({ ...r, labels: model.labels });

    s.hist.push(r);
    if (s.hist.length > WINDOW) s.hist.shift();
    const counts = {};
    s.hist.forEach((h) => { counts[h.label] = (counts[h.label] || 0) + 1; });
    const [top, n] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    const conf = s.hist.filter((h) => h.label === top).reduce((a, h) => a + h.confidence, 0) / n;
    const stable = n >= AGREE && conf >= (o.minConfidence ?? 0.7);

    if (!stable) { s.candidate = null; setHold(0); return; }
    if (s.candidate !== top) { s.candidate = top; s.since = now; }
    // same letter twice (e.g. "LL") needs a longer hold
    const need = (o.holdMs ?? 900) * (top === s.lastCommit ? 2.2 : 1);
    const progress = Math.min(1, (now - s.since) / need);
    setHold(progress);
    if (o.commit && progress >= 1) {
      s.lastCommit = top; s.lastCommitAt = now; s.since = now; s.spaced = false;
      o.onCommit?.(top, conf);
    }
  }

  useEffect(() => stop, [stop]);
  return { videoRef, canvasRef, status, error, pred, hold, hasHand, fps, start, stop, lastFrame };
}
