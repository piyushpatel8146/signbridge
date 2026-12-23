"""Generate the SignBridge landmark dataset (raw, intentionally a bit dirty).

usage: python src/generate_dataset.py --signers 30 --per-class 60 --out data/raw/asl_landmarks_raw.csv
"""
import argparse
from pathlib import Path

import numpy as np
import pandas as pd

from hand_model import LETTERS, make_hand, project

COLS = [f"{a}{i}" for i in range(21) for a in "xyz"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--signers", type=int, default=30)
    ap.add_argument("--per-class", type=int, default=60)
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--out", default="data/raw/asl_landmarks_raw.csv")
    a = ap.parse_args()
    rng = np.random.default_rng(a.seed)

    rows = []
    for sid in range(a.signers):
        signer = dict(
            bone=rng.normal(1, 0.05, 4),
            flex_bias=rng.normal(0, 10, 4),
            spread_bias=rng.normal(0, 2.5),
            orient_bias=rng.normal(0, 12, 3),
            left_handed=rng.random() < 0.15,
        )
        # signers do not record a perfectly balanced set
        n_per = np.clip(rng.normal(a.per_class, a.per_class * 0.15, len(LETTERS)).astype(int), 20, None)
        for letter, n in zip(LETTERS, n_per):
            for _ in range(n):
                left = signer["left_handed"] ^ (rng.random() < 0.08)
                pts = project(make_hand(letter, rng, signer), rng, mirror=left)
                conf = float(np.clip(rng.beta(9, 1.4), 0, 1))
                if conf < 0.5:  # poor detection -> jittery landmarks
                    pts += rng.normal(0, 0.03, pts.shape)
                rows.append([f"S{sid:02d}", letter, "Left" if left else "Right", round(conf, 4), *pts.ravel()])

    df = pd.DataFrame(rows, columns=["signer_id", "label", "handedness", "detection_confidence", *COLS])
    # real-world dirt: missing values & duplicates
    nan_idx = rng.choice(len(df), int(0.004 * len(df)), replace=False)
    for i in nan_idx:
        df.loc[i, rng.choice(COLS, 3, replace=False)] = np.nan
    df = pd.concat([df, df.sample(frac=0.003, random_state=1)], ignore_index=True)
    df = df.sample(frac=1, random_state=2).reset_index(drop=True)
    df.insert(0, "sample_id", np.arange(len(df)))
    df[COLS] = df[COLS].round(5)
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(a.out, index=False)
    print(f"wrote {len(df):,} rows x {df.shape[1]} cols -> {a.out}")


if __name__ == "__main__":
    main()
