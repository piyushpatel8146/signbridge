import jwt from "jsonwebtoken";

export function signToken(user) {
  return jwt.sign({ sub: user._id.toString(), name: user.name }, process.env.JWT_SECRET, { expiresIn: "7d" });
}

function read(req) {
  const h = req.headers.authorization || "";
  if (!h.startsWith("Bearer ")) return null;
  try {
    return jwt.verify(h.slice(7), process.env.JWT_SECRET);
  } catch {
    return null;
  }
}

export function requireAuth(req, res, next) {
  const payload = read(req);
  if (!payload) return res.status(401).json({ error: "Please sign in" });
  req.userId = payload.sub;
  next();
}

export function optionalAuth(req, _res, next) {
  const payload = read(req);
  if (payload) req.userId = payload.sub;
  next();
}
