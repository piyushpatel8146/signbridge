import { Router } from "express";
import bcrypt from "bcryptjs";
import User from "../models/User.js";
import { requireAuth, signToken } from "../middleware/auth.js";
import { asyncHandler, HttpError } from "../middleware/errors.js";

const r = Router();
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

r.post("/register", asyncHandler(async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name?.trim() || !EMAIL.test(email || "")) throw new HttpError(400, "Name and a valid email are required");
  if ((password || "").length < 8) throw new HttpError(400, "Password must be at least 8 characters");
  if (await User.exists({ email: email.toLowerCase() })) throw new HttpError(409, "An account with this email already exists");
  const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 11) });
  res.status(201).json({ token: signToken(user), user: user.toPublic() });
}));

r.post("/login", asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  const user = await User.findOne({ email: (email || "").toLowerCase() }).select("+passwordHash");
  if (!user || !(await bcrypt.compare(password || "", user.passwordHash))) throw new HttpError(401, "Wrong email or password");
  res.json({ token: signToken(user), user: user.toPublic() });
}));

r.get("/me", requireAuth, asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) throw new HttpError(404, "User not found");
  res.json({ user: user.toPublic() });
}));

r.patch("/me/preferences", requireAuth, asyncHandler(async (req, res) => {
  const allowed = ["voice", "speechRate", "holdMs", "minConfidence", "autoSpace"];
  const set = {};
  allowed.forEach((k) => { if (k in (req.body || {})) set[`preferences.${k}`] = req.body[k]; });
  const user = await User.findByIdAndUpdate(req.userId, { $set: set }, { new: true, runValidators: true });
  res.json({ user: user.toPublic() });
}));

export default r;
