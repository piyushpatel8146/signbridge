import { Router } from "express";
import mongoose from "mongoose";
import Translation from "../models/Translation.js";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler, HttpError } from "../middleware/errors.js";

const r = Router();
r.use(requireAuth);

r.get("/", asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, parseInt(req.query.limit, 10) || 20);
  const q = { user: req.userId };
  if (req.query.q) q.$text = { $search: String(req.query.q) };
  if (req.query.starred === "true") q.starred = true;
  const [items, total] = await Promise.all([
    Translation.find(q).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).select("-letters"),
    Translation.countDocuments(q),
  ]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) });
}));

r.post("/", asyncHandler(async (req, res) => {
  const { text, letters = [], durationMs, modelVersion } = req.body || {};
  if (!text?.trim()) throw new HttpError(400, "Nothing to save");
  const avg = letters.length ? letters.reduce((s, l) => s + (l.confidence || 0), 0) / letters.length : undefined;
  const doc = await Translation.create({
    user: req.userId, text: text.trim(), letters: letters.slice(0, 2000), avgConfidence: avg, durationMs, modelVersion,
  });
  res.status(201).json(doc);
}));

// personal usage analytics for the History page
r.get("/stats", asyncHandler(async (req, res) => {
  const user = new mongoose.Types.ObjectId(req.userId);
  const [totals] = await Translation.aggregate([
    { $match: { user } },
    { $group: { _id: null, count: { $sum: 1 }, avgConfidence: { $avg: "$avgConfidence" }, chars: { $sum: { $strLenCP: "$text" } } } },
  ]);
  const letters = await Translation.aggregate([
    { $match: { user } }, { $unwind: "$letters" },
    { $group: { _id: "$letters.label", n: { $sum: 1 }, conf: { $avg: "$letters.confidence" } } },
    { $sort: { n: -1 } },
  ]);
  const daily = await Translation.aggregate([
    { $match: { user, createdAt: { $gte: new Date(Date.now() - 30 * 864e5) } } },
    { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, n: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);
  res.json({ totals: totals || { count: 0, avgConfidence: null, chars: 0 }, letters, daily });
}));

r.patch("/:id", asyncHandler(async (req, res) => {
  const set = {};
  if (typeof req.body?.starred === "boolean") set.starred = req.body.starred;
  if (typeof req.body?.text === "string" && req.body.text.trim()) set.text = req.body.text.trim();
  const doc = await Translation.findOneAndUpdate({ _id: req.params.id, user: req.userId }, set, { new: true });
  if (!doc) throw new HttpError(404, "Not found");
  res.json(doc);
}));

r.delete("/:id", asyncHandler(async (req, res) => {
  const out = await Translation.deleteOne({ _id: req.params.id, user: req.userId });
  if (!out.deletedCount) throw new HttpError(404, "Not found");
  res.status(204).end();
}));

export default r;
