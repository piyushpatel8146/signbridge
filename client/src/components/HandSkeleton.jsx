import skeletons from "../data/skeletons.json";
import { CONNECTIONS } from "../lib/handTracker.js";

// Renders the mean hand pose of a letter, learned from the dataset (ml/src/eda.py).
export default function HandSkeleton({ letter, size = 120, ink = "currentColor", accent = "#ff6b3d", stroke = 3 }) {
  const pts = skeletons[letter];
  if (!pts) return null;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const pad = 0.25;
  const minX = Math.min(...xs) - pad, maxX = Math.max(...xs) + pad;
  const minY = Math.min(...ys) - pad, maxY = Math.max(...ys) + pad;
  const span = Math.max(maxX - minX, maxY - minY);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const vb = `${cx - span / 2} ${cy - span / 2} ${span} ${span}`;
  const sw = (stroke * span) / size;
  return (
    <svg viewBox={vb} width={size} height={size} role="img" aria-label={`Hand shape for the letter ${letter}`}>
      {CONNECTIONS.map(([a, b]) => (
        <line key={`${a}-${b}`} x1={pts[a][0]} y1={pts[a][1]} x2={pts[b][0]} y2={pts[b][1]}
          stroke={a < 5 && b < 5 ? accent : ink} strokeWidth={sw} strokeLinecap="round" />
      ))}
      {[4, 8, 12, 16, 20].map((i) => (
        <circle key={i} cx={pts[i][0]} cy={pts[i][1]} r={sw * 1.2} fill={i === 4 ? accent : ink} />
      ))}
    </svg>
  );
}
