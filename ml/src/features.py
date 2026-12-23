"""Feature engineering shared by training (Python) and inference (JavaScript).

IMPORTANT: `client/src/lib/features.js` and `server/src/ml/features.js` are a
line-by-line port of this file.  `tests/parity_test.mjs` checks they agree.

Input : 21 landmarks (x, y, z) in *pixel-proportional* units
        (i.e. x*width, y*height, z*width) + handedness.
Output: 88 features
  - 63 normalised coordinates (wrist-centred, scaled by wrist->middle-MCP,
       left hands mirrored to right)
  - 10 pairwise fingertip distances
  - 15 joint flexion angles (3 per finger, radians)
"""
import numpy as np

TIPS = [4, 8, 12, 16, 20]
CHAINS = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [0, 9, 10, 11, 12], [0, 13, 14, 15, 16], [0, 17, 18, 19, 20]]
TIP_PAIRS = [(TIPS[i], TIPS[j]) for i in range(5) for j in range(i + 1, 5)]


def feature_names():
    names = [f"n{a}{i}" for i in range(21) for a in "xyz"]
    names += [f"d_{a}_{b}" for a, b in TIP_PAIRS]
    fn = ["thumb", "index", "middle", "ring", "pinky"]
    names += [f"ang_{fn[c]}_{k}" for c in range(5) for k in range(3)]
    return names


def landmarks_to_features(pts: np.ndarray, handedness: str) -> np.ndarray:
    p = np.asarray(pts, dtype=np.float64).reshape(21, 3).copy()
    p -= p[0]
    if handedness == "Left":
        p[:, 0] *= -1
    scale = np.linalg.norm(p[9]) or 1e-6
    p /= scale
    feats = list(p.ravel())
    feats += [float(np.linalg.norm(p[a] - p[b])) for a, b in TIP_PAIRS]
    for ch in CHAINS:
        for k in range(1, 4):
            v1 = p[ch[k]] - p[ch[k - 1]]
            v2 = p[ch[k + 1]] - p[ch[k]]
            c = np.dot(v1, v2) / ((np.linalg.norm(v1) * np.linalg.norm(v2)) or 1e-6)
            feats.append(float(np.arccos(np.clip(c, -1.0, 1.0))))
    return np.array(feats, dtype=np.float64)


def build_matrix(df, aspect=1.0):
    """df with x0..z20 in MediaPipe normalised coords -> feature matrix.
    `aspect` = image width / height (1.0 for the synthetic set)."""
    cols = [f"{a}{i}" for i in range(21) for a in "xyz"]
    raw = df[cols].to_numpy().reshape(-1, 21, 3).copy()
    raw[:, :, 1] /= aspect  # y is in units of height -> convert to width units
    return np.vstack([landmarks_to_features(r, h) for r, h in zip(raw, df["handedness"].to_numpy())])
