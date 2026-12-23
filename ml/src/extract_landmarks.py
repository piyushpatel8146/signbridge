"""Convert an image dataset (e.g. Kaggle "ASL Alphabet": one folder per letter)
into the SignBridge landmark CSV schema using MediaPipe Hands.

usage: python src/extract_landmarks.py --images path/to/asl_alphabet_train --out data/raw/kaggle_landmarks.csv
       (signer_id is taken from --signer, because that dataset has a single signer;
        for multi-signer datasets organise folders as <signer>/<letter>/*.jpg and pass --by-signer)
"""
import argparse
from pathlib import Path

import cv2
import mediapipe as mp
import pandas as pd

from hand_model import LETTERS

COLS = [f"{a}{i}" for i in range(21) for a in "xyz"]


def iter_images(root: Path, by_signer: bool, signer: str):
    if by_signer:
        for sdir in sorted(p for p in root.iterdir() if p.is_dir()):
            for ldir in sorted(p for p in sdir.iterdir() if p.is_dir() and p.name.upper() in LETTERS):
                for img in ldir.glob("*.*"):
                    yield sdir.name, ldir.name.upper(), img
    else:
        for ldir in sorted(p for p in root.iterdir() if p.is_dir() and p.name.upper() in LETTERS):
            for img in ldir.glob("*.*"):
                yield signer, ldir.name.upper(), img


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--images", required=True)
    ap.add_argument("--out", default="data/raw/real_landmarks.csv")
    ap.add_argument("--signer", default="K00")
    ap.add_argument("--by-signer", action="store_true")
    ap.add_argument("--limit-per-class", type=int, default=0)
    a = ap.parse_args()

    rows, seen = [], {}
    with mp.solutions.hands.Hands(static_image_mode=True, max_num_hands=1, min_detection_confidence=0.3) as hands:
        for sid, label, path in iter_images(Path(a.images), a.by_signer, a.signer):
            key = (sid, label)
            if a.limit_per_class and seen.get(key, 0) >= a.limit_per_class:
                continue
            img = cv2.imread(str(path))
            if img is None:
                continue
            h, w = img.shape[:2]
            res = hands.process(cv2.cvtColor(img, cv2.COLOR_BGR2RGB))
            if not res.multi_hand_landmarks:
                continue
            lm = res.multi_hand_landmarks[0].landmark
            hd = res.multi_handedness[0].classification[0]
            # store y in width units so the feature code sees square pixels (aspect handled here)
            vals = [v for p in lm for v in (p.x, p.y * h / w, p.z)]
            rows.append([sid, label, hd.label, round(hd.score, 4), *vals])
            seen[key] = seen.get(key, 0) + 1
    df = pd.DataFrame(rows, columns=["signer_id", "label", "handedness", "detection_confidence", *COLS])
    df.insert(0, "sample_id", range(len(df)))
    df.to_csv(a.out, index=False)
    print(f"{len(df)} samples with a detected hand -> {a.out}")


if __name__ == "__main__":
    main()
