"""Optional Python inference micro-service (FastAPI).
The MERN app does NOT need it (inference runs in the browser and in Node), but it is
useful for batch scoring, A/B testing new Python models, or heavier models later.

run: uvicorn service.app:app --port 8000   (from the ml/ folder)
"""
import sys
from pathlib import Path

import joblib
import numpy as np
from fastapi import FastAPI
from pydantic import BaseModel, Field

sys.path.append(str(Path(__file__).resolve().parents[1] / "src"))
from features import landmarks_to_features  # noqa: E402

bundle = joblib.load(Path(__file__).resolve().parents[1] / "models" / "sign_mlp.joblib")
app = FastAPI(title="SignBridge ML service", version="1.0.0")


class Frame(BaseModel):
    landmarks: list[list[float]] = Field(..., min_length=21, max_length=21, description="21 x [x,y,z], pixel-proportional")
    handedness: str = "Right"


@app.get("/health")
def health():
    return {"ok": True, "labels": list(bundle["model"].classes_)}


@app.post("/predict")
def predict(frame: Frame):
    x = landmarks_to_features(np.array(frame.landmarks), frame.handedness)[None]
    p = bundle["model"].predict_proba(bundle["scaler"].transform(x))[0]
    top = np.argsort(p)[::-1][:3]
    cls = bundle["model"].classes_
    return {"label": cls[top[0]], "confidence": float(p[top[0]]),
            "top3": [{"label": cls[i], "p": float(p[i])} for i in top]}
