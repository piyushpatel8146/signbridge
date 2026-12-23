import { Router } from "express";
import Feedback from "../models/Feedback.js";
import { optionalAuth, requireAuth } from "../middleware/auth.js";
import { asyncHandler, HttpError } from "../middleware/errors.js";
import { modelJson } from "../ml/index.js";

const r = Router();

r.post("/", optionalAuth, asyncHandler(async (req, res) => {
  const { predicted, corrected, confidence, handedness, landmarks } = req.body || {};
  if (!modelJson.labels.includes(corrected)) throw new HttpError(400, "Unknown letter");
  const doc = await Feedback.create({
    user: req.userId, predicted, corrected, confidence, handedness, landmarks, modelVersion: modelJson.version,
  });
  res.status(201).json({ id: doc._id });
}));

// Export in the training CSV schema (append to ml/data/raw and retrain)
r.get("/export.csv", requireAuth, asyncHandler(async (_req, res) => {
  const rows = await Feedback.find().lean();
  const cols = [];
  for (let i = 0; i < 21; i++) cols.push(`x${i}`, `y${i}`, `z${i}`);
  const lines = [["sample_id", "signer_id", "label", "handedness", "detection_confidence", ...cols].join(",")];
  rows.forEach((f, i) => {
    lines.push([`fb${i}`, `U-${f.user || "anon"}`, f.corrected, f.handedness, 1, ...f.landmarks.flat()].join(","));
  });
  res.type("text/csv").attachment("feedback_landmarks.csv").send(lines.join("\n"));
}));

r.get("/summary", asyncHandler(async (_req, res) => {
  const pairs = await Feedback.aggregate([
    { $group: { _id: { p: "$predicted", c: "$corrected" }, n: { $sum: 1 } } },
    { $sort: { n: -1 } }, { $limit: 15 },
  ]);
  res.json(pairs.map((x) => ({ predicted: x._id.p, corrected: x._id.c, n: x.n })));
}));

export default r;
