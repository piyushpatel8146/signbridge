"""
Kinematic hand model used to synthesise MediaPipe-style hand landmarks for the
24 static letters of the ASL fingerspelling alphabet (J and Z need motion and
are handled separately in the app as "dynamic" signs).

Why synthetic?  The training pipeline is *schema-driven*: any CSV with the
columns produced here (signer_id, label, handedness, detection_confidence,
x0..z20) can be used.  `extract_landmarks.py` turns the public Kaggle
"ASL Alphabet" image dataset into exactly this schema and `collect_data.py`
records your own signers from a webcam.  The synthetic generator lets the whole
project run end-to-end on a laptop with no downloads, and it deliberately
reproduces real-world problems (signer variation, confusable hand-shapes,
left/right hands, low-confidence detections, missing values, duplicates) so the
data-science steps are meaningful.

Landmark indices follow MediaPipe Hands:
 0 wrist | 1-4 thumb | 5-8 index | 9-12 middle | 13-16 ring | 17-20 pinky
"""
from __future__ import annotations

import numpy as np

LETTERS = list("ABCDEFGHIKLMNOPQRSTUVWXY")  # 24 static letters (no J, Z)

# --- skeleton geometry (hand-local units: wrist->middle MCP ~= 1.0) ---------
MCP = {
    "index": np.array([0.30, 0.95, 0.0]),
    "middle": np.array([0.08, 1.00, 0.0]),
    "ring": np.array([-0.13, 0.95, 0.0]),
    "pinky": np.array([-0.32, 0.85, 0.0]),
}
SEG = {
    "index": [0.42, 0.25, 0.20],
    "middle": [0.47, 0.29, 0.21],
    "ring": [0.43, 0.27, 0.20],
    "pinky": [0.33, 0.20, 0.18],
}
BASE_SPREAD = {"index": 6.0, "middle": 0.0, "ring": -6.0, "pinky": -12.0}
THUMB_CMC = np.array([0.28, 0.25, 0.05])
FINGERS = ["index", "middle", "ring", "pinky"]
FINGER_START = {"index": 5, "middle": 9, "ring": 13, "pinky": 17}

# finger states: (MCP, PIP, DIP) flexion in degrees
STATE = {
    "E": (0, 0, 0),        # extended
    "C": (85, 100, 60),    # curled into fist
    "P": (35, 55, 35),     # open curve (letter C)
    "O": (50, 75, 45),     # closed curve (letter O)
    "Eh": (40, 100, 70),   # tight hook (letter E)
    "Xh": (20, 95, 65),    # hooked index (letter X)
    "K": (12, 0, 0),       # slightly forward (middle finger in K/P)
}

# letter -> fingers, spread overrides, thumb placement, orientation (roll,pitch,yaw)
SPEC = {
    "A": dict(f=["C", "C", "C", "C"], thumb="side"),
    "B": dict(f=["E", "E", "E", "E"], spread=[2, 0, -2, -4], thumb="across"),
    "C": dict(f=["P", "P", "P", "P"], spread=[2, 0, -2, -4], thumb="curve", rot=(0, 0, 40)),
    "D": dict(f=["E", "O", "O", "O"], thumb="touch_middle"),
    "E": dict(f=["Eh", "Eh", "Eh", "Eh"], spread=[2, 0, -2, -4], thumb="across_low"),
    "F": dict(f=["O", "E", "E", "E"], spread=[0, 4, -4, -14], thumb="touch_index"),
    "G": dict(f=["E", "C", "C", "C"], thumb="forward", rot=(-90, 0, 0)),
    "H": dict(f=["E", "E", "C", "C"], spread=[2, -2, -6, -12], thumb="across", rot=(-90, 0, 0)),
    "I": dict(f=["C", "C", "C", "E"], thumb="across"),
    "K": dict(f=["E", "K", "C", "C"], spread=[10, -10, -6, -12], thumb="up_between"),
    "L": dict(f=["E", "C", "C", "C"], thumb="out"),
    "M": dict(f=["C", "C", "C", "C"], thumb="between_rp"),
    "N": dict(f=["C", "C", "C", "C"], thumb="between_mr"),
    "O": dict(f=["O", "O", "O", "O"], spread=[2, 0, -2, -4], thumb="o"),
    "P": dict(f=["E", "K", "C", "C"], spread=[10, -10, -6, -12], thumb="up_between", rot=(160, 25, 0)),
    "Q": dict(f=["E", "C", "C", "C"], thumb="forward", rot=(170, 20, 0)),
    "R": dict(f=["E", "E", "C", "C"], spread=[-5, 16, -6, -12], thumb="across"),
    "S": dict(f=["C", "C", "C", "C"], thumb="front"),
    "T": dict(f=["C", "C", "C", "C"], thumb="between_im"),
    "U": dict(f=["E", "E", "C", "C"], spread=[2, -2, -6, -12], thumb="across"),
    "V": dict(f=["E", "E", "C", "C"], spread=[13, -13, -6, -12], thumb="across"),
    "W": dict(f=["E", "E", "E", "C"], spread=[13, 0, -13, -12], thumb="touch_pinky"),
    "X": dict(f=["Xh", "C", "C", "C"], thumb="across"),
    "Y": dict(f=["C", "C", "C", "E"], spread=[6, 0, -6, -24], thumb="out"),
}


def _rot(axis: np.ndarray, deg: float) -> np.ndarray:
    """Rodrigues rotation matrix."""
    a = axis / np.linalg.norm(axis)
    t = np.deg2rad(deg)
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K


def _euler(roll, pitch, yaw):
    return _rot(np.array([0, 1.0, 0]), yaw) @ _rot(np.array([1.0, 0, 0]), pitch) @ _rot(np.array([0, 0, 1.0]), roll)


def _thumb_target(kind, lm, rng):
    j = lambda s=0.07: rng.normal(0, s, 3)
    mean = lambda *ix: np.mean([lm[i] for i in ix], axis=0)
    cmc = lm[1]
    table = {
        "side": lambda: lm[5] + np.array([0.13, 0.12, 0.05]),
        "across": lambda: np.array([-0.05, 0.62, 0.14]),
        "across_low": lambda: np.array([-0.05, 0.50, 0.20]),
        "out": lambda: cmc + np.array([0.72, 0.30, 0.0]),
        "forward": lambda: lm[5] + np.array([0.10, 0.36, 0.06]),
        "up_between": lambda: lm[10] + np.array([0.04, 0.0, 0.07]),
        "touch_index": lambda: lm[8] + np.array([0.02, -0.02, 0.02]),
        "touch_middle": lambda: lm[12] + np.array([0.02, -0.02, 0.02]),
        "touch_pinky": lambda: lm[20] + np.array([0.03, 0.0, 0.03]),
        "curve": lambda: np.array([lm[8][0] + 0.08, lm[8][1] - 0.45, lm[8][2]]),
        "o": lambda: mean(8, 12) + np.array([0.02, -0.03, 0.02]),
        "front": lambda: mean(6, 10) + np.array([0.0, -0.04, 0.10]),
        "between_im": lambda: mean(6, 10) + np.array([0.0, 0.06, 0.02]),
        "between_mr": lambda: mean(10, 14) + np.array([0.0, -0.02, 0.03]),
        "between_rp": lambda: mean(14, 18) + np.array([0.0, -0.04, 0.03]),
    }
    return table[kind]() + j()


def make_hand(letter: str, rng: np.random.Generator, signer: dict | None = None) -> np.ndarray:
    """Return (21,3) landmarks in hand-local space for one sample of `letter`."""
    spec = SPEC[letter]
    signer = signer or {}
    lm = np.zeros((21, 3))
    bone = signer.get("bone", np.ones(4))
    flex_bias = signer.get("flex_bias", np.zeros(4))
    spread_bias = signer.get("spread_bias", 0.0)
    z = np.array([0, 0, 1.0])

    for fi, name in enumerate(FINGERS):
        st = STATE[spec["f"][fi]]
        spread = (spec.get("spread") or [BASE_SPREAD[f] for f in FINGERS])[fi]
        spread += spread_bias * (fi - 1.5) + rng.normal(0, 4.5)
        d0 = _rot(z, -spread) @ np.array([0, 1.0, 0])  # +spread tilts toward thumb (+x)
        hinge = np.cross(d0, z)
        hinge /= np.linalg.norm(hinge)
        base = MCP[name] + rng.normal(0, 0.012, 3)
        s = FINGER_START[name]
        lm[s] = base
        cum, p = 0.0, base
        for k in range(3):
            ang = st[k] + (flex_bias[fi] if st[k] > 0 else 0) + rng.normal(0, 11 if st[k] > 0 else 4)
            cum += max(ang, -10)
            d = _rot(hinge, -cum) @ d0  # negative = curl toward +z (camera)
            p = p + d * SEG[name][k] * bone[fi]
            lm[s + 1 + k] = p

    # thumb: quadratic Bezier from CMC to a target that depends on the letter
    lm[1] = THUMB_CMC + rng.normal(0, 0.015, 3)
    tgt = _thumb_target(spec["thumb"], lm, rng)
    ctrl = (lm[1] + tgt) / 2 + np.array([0.18, -0.05, 0.12])
    for k, t in zip((2, 3, 4), (0.38, 0.70, 1.0)):
        lm[k] = (1 - t) ** 2 * lm[1] + 2 * (1 - t) * t * ctrl + t ** 2 * tgt

    roll, pitch, yaw = spec.get("rot", (0, 0, 0))
    ob = signer.get("orient_bias", np.zeros(3))
    R = _euler(roll + ob[0] + rng.normal(0, 14), pitch + ob[1] + rng.normal(0, 16), yaw + ob[2] + rng.normal(0, 20))
    return lm @ R.T


def project(lm: np.ndarray, rng: np.random.Generator, mirror: bool) -> np.ndarray:
    """Hand-local -> MediaPipe image coords (x,y in [0,1], y down, z = depth, smaller = closer)."""
    s = rng.uniform(0.12, 0.30)
    cx, cy = rng.uniform(0.3, 0.7), rng.uniform(0.45, 0.8)
    out = np.empty_like(lm)
    x = -lm[:, 0] if mirror else lm[:, 0]
    out[:, 0] = cx + s * x
    out[:, 1] = cy - s * lm[:, 1]
    out[:, 2] = -s * lm[:, 2]
    out[:, :2] += rng.normal(0, 0.004, (21, 2))
    out[:, 2] += rng.normal(0, 0.009, 21)
    return out
