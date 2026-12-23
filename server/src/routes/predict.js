import { Router } from "express";
import { model, modelJson, metrics, edaSummary } from "../ml/index.js";
import { asyncHandler, HttpError } from "../middleware/errors.js";

const r = Router();

// Server-side inference (fallback for low-power devices / API clients).
// The web app normally predicts in the browser with the same model file.
r.post("/predict", asyncHandler(async (req, res) => {
  const { landmarks, handedness = "Right" } = req.body || {};
  const frames = Array.isArray(landmarks?.[0]?.[0]) ? landmarks : [landmarks]; // single frame or batch
  if (frames.length > 64) throw new HttpError(400, "Max 64 frames per request");
  try {
    const results = frames.map((lm) => {
      const { probs, ...rest } = model.predict(lm, handedness); // eslint-disable-line no-unused-vars
      return rest;
    });
    res.json(frames.length === 1 && !Array.isArray(landmarks?.[0]?.[0]) ? results[0] : { results });
  } catch (e) {
    throw new HttpError(400, e.message);
  }
}));

r.get("/model", (_req, res) => {
  res.json({
    name: modelJson.name, version: modelJson.version, featureVersion: modelJson.feature_version,
    labels: modelJson.labels, architecture: [modelJson.layers[0].W.length, ...modelJson.layers.map((l) => l.b.length)],
    metrics, eda: edaSummary,
  });
});

// the browser downloads the weights from here, so a retrained model ships without a client rebuild
r.get("/model/weights", (_req, res) => {
  res.set("Cache-Control", "public, max-age=3600");
  res.json(modelJson);
});

export default r;
