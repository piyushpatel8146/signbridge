import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import { connectDB } from "./config/db.js";
import authRoutes from "./routes/auth.js";
import translationRoutes from "./routes/translations.js";
import predictRoutes from "./routes/predict.js";
import feedbackRoutes from "./routes/feedback.js";
import { errorHandler } from "./middleware/errors.js";

const app = express();
app.set("trust proxy", 1);
const PORT = process.env.PORT || 5000;
if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is missing - copy .env.example to .env");

app.use(helmet({ crossOriginEmbedderPolicy: false, contentSecurityPolicy: false }));
app.use(cors({ origin: process.env.CLIENT_ORIGIN?.split(",") || true }));
app.use(express.json({ limit: "1mb" }));
app.use(morgan("dev"));
app.use("/api/", rateLimit({ windowMs: 60_000, limit: 600 }));
app.use("/api/auth", rateLimit({ windowMs: 15 * 60_000, limit: 50 }));

app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.use("/api/auth", authRoutes);
app.use("/api/translations", translationRoutes);
app.use("/api/feedback", feedbackRoutes);
app.use("/api", predictRoutes);

// production: serve the built React app
const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../client/dist");
app.use(express.static(dist));
app.get(/^\/(?!api).*/, (_req, res, next) => res.sendFile(path.join(dist, "index.html"), (e) => e && next()));

app.use(errorHandler);

connectDB(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/signbridge")
  .then(() => app.listen(PORT, () => console.log(`[api] http://localhost:${PORT}`)))
  .catch((e) => { console.error("[db] connection failed:", e.message); process.exit(1); });
