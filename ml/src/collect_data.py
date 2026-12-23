"""Record your own signers from a webcam into the SignBridge CSV schema.

usage: python src/collect_data.py --signer S31 --out data/raw/my_recordings.csv
keys : press a letter key (A-Y) to start/stop recording that label, ESC to quit.
Record with several people, backgrounds and lighting - and both hands.
"""
import argparse
import csv
from pathlib import Path

import cv2
import mediapipe as mp

from hand_model import LETTERS

COLS = [f"{a}{i}" for i in range(21) for a in "xyz"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--signer", required=True)
    ap.add_argument("--out", default="data/raw/my_recordings.csv")
    ap.add_argument("--camera", type=int, default=0)
    a = ap.parse_args()
    new = not Path(a.out).exists()
    f = open(a.out, "a", newline="")
    w = csv.writer(f)
    if new:
        w.writerow(["sample_id", "signer_id", "label", "handedness", "detection_confidence", *COLS])
    cap, current, n = cv2.VideoCapture(a.camera), None, 0
    draw = mp.solutions.drawing_utils
    with mp.solutions.hands.Hands(max_num_hands=1, min_detection_confidence=0.6) as hands:
        while cap.isOpened():
            ok, frame = cap.read()
            if not ok:
                break
            frame = cv2.flip(frame, 1)
            h, wd = frame.shape[:2]
            res = hands.process(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
            if res.multi_hand_landmarks:
                lm = res.multi_hand_landmarks[0]
                draw.draw_landmarks(frame, lm, mp.solutions.hands.HAND_CONNECTIONS)
                if current:
                    hd = res.multi_handedness[0].classification[0]
                    vals = [v for p in lm.landmark for v in (p.x, p.y * h / wd, p.z)]
                    w.writerow([f"{a.signer}-{n}", a.signer, current, hd.label, round(hd.score, 4), *vals])
                    n += 1
            msg = f"REC {current}  ({n} saved)" if current else "press a letter to record, ESC to quit"
            cv2.putText(frame, msg, (12, 32), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (40, 90, 240), 2)
            cv2.imshow("SignBridge data collection", frame)
            k = cv2.waitKey(1) & 0xFF
            if k == 27:
                break
            if 0 < k < 256 and chr(k).upper() in LETTERS:
                current = None if current == chr(k).upper() else chr(k).upper()
    cap.release(); f.close(); cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
