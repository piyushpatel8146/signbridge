"""Data cleaning + exploratory data analysis.

usage: python src/eda.py --raw data/raw/asl_landmarks_raw.csv
writes: data/processed/clean.csv, data/processed/features.csv,
        reports/figures/fig01..fig07, reports/eda_summary.json
"""
import argparse
import json
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from matplotlib.colors import LinearSegmentedColormap
from sklearn.decomposition import PCA
from sklearn.manifold import TSNE

from features import TIP_PAIRS, build_matrix, feature_names
from viz_style import DIVERGING, SERIES, TEXT, TEXT2, setup, subtitle

FIG = Path("reports/figures")
COORDS = [f"{a}{i}" for i in range(21) for a in "xyz"]
BONES = [(0, 1), (1, 2), (2, 3), (3, 4), (0, 5), (5, 6), (6, 7), (7, 8), (5, 9), (9, 10), (10, 11), (11, 12),
         (9, 13), (13, 14), (14, 15), (15, 16), (13, 17), (0, 17), (17, 18), (18, 19), (19, 20)]


def clean(df):
    rep = {"raw_rows": len(df)}
    rep["missing_rows"] = int(df[COORDS].isna().any(axis=1).sum())
    df = df.dropna(subset=COORDS)
    dup_mask = df.duplicated(subset=["signer_id", "label", *COORDS])
    rep["duplicate_rows"] = int(dup_mask.sum())
    df = df[~dup_mask]
    rep["low_confidence_rows"] = int((df.detection_confidence < 0.5).sum())
    df = df[df.detection_confidence >= 0.5]
    rep["clean_rows"] = len(df)
    return df.reset_index(drop=True), rep


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw", default="data/raw/asl_landmarks_raw.csv")
    a = ap.parse_args()
    setup()
    FIG.mkdir(parents=True, exist_ok=True)
    raw = pd.read_csv(a.raw)

    # ---- fig02: data quality (before cleaning) ----------------------------
    fig, ax = plt.subplots(figsize=(8, 3.6))
    ax.hist(raw.detection_confidence, bins=60, color=SERIES[0], edgecolor="white", linewidth=0.6)
    ax.axvline(0.5, color=TEXT, lw=1.2, ls="--")
    ax.text(0.505, ax.get_ylim()[1] * 0.9, "cut-off 0.5", color=TEXT, fontsize=9)
    ax.set_title("Hand-detector confidence per sample")
    df, rep = clean(raw)
    subtitle(ax, f"Removed {rep['missing_rows']} rows with missing landmarks, {rep['duplicate_rows']} duplicates, "
                 f"{rep['low_confidence_rows']} low-confidence detections")
    ax.set_xlabel("detection confidence"); ax.set_ylabel("samples")
    fig.savefig(FIG / "fig02_data_quality.png"); plt.close(fig)

    # ---- fig01: class balance ---------------------------------------------
    counts = df.label.value_counts().sort_index()
    fig, ax = plt.subplots(figsize=(10, 3.8))
    ax.bar(counts.index, counts.values, color=SERIES[0], width=0.7)
    ax.axhline(counts.mean(), color=TEXT2, lw=1, ls=":")
    ax.set_title("Samples per letter")
    subtitle(ax, f"{len(df):,} clean samples, 24 static ASL letters, imbalance ratio "
                 f"{counts.max() / counts.min():.2f} (max/min); dotted line = mean")
    ax.grid(axis="x", visible=False)
    fig.savefig(FIG / "fig01_class_distribution.png"); plt.close(fig)

    # ---- fig03: signers & handedness --------------------------------------
    ct = pd.crosstab(df.signer_id, df.handedness).reindex(columns=["Right", "Left"], fill_value=0)
    fig, ax = plt.subplots(figsize=(10, 3.8))
    ax.bar(ct.index, ct.Right, color=SERIES[0], width=0.72, label="Right hand", edgecolor="white", linewidth=1)
    ax.bar(ct.index, ct.Left, bottom=ct.Right, color=SERIES[1], width=0.72, label="Left hand", edgecolor="white", linewidth=1)
    ax.set_title("Samples per signer, split by signing hand")
    subtitle(ax, f"{df.signer_id.nunique()} signers, {(df.handedness == 'Left').mean():.0%} left-hand samples - "
                 "splits are done BY SIGNER so the test set contains unseen people")
    ax.tick_params(axis="x", rotation=90); ax.grid(axis="x", visible=False)
    ax.legend(frameon=False, ncol=2, loc="upper center", bbox_to_anchor=(0.5, -0.2))
    fig.savefig(FIG / "fig03_signers_handedness.png"); plt.close(fig)

    # ---- features ---------------------------------------------------------
    X = build_matrix(df)
    names = feature_names()
    feat = pd.DataFrame(X, columns=names)
    feat.insert(0, "label", df.label.values)
    feat.insert(0, "signer_id", df.signer_id.values)
    Path("data/processed").mkdir(parents=True, exist_ok=True)
    df.to_csv("data/processed/clean.csv", index=False)
    feat.to_csv("data/processed/features.csv", index=False)

    # ---- fig04: average skeleton per letter -------------------------------
    letters = sorted(df.label.unique())
    fig, axes = plt.subplots(4, 6, figsize=(12, 8.6))
    for ax, L in zip(axes.ravel(), letters):
        P = feat.loc[feat.label == L, [f"n{c}{i}" for i in range(21) for c in "xyz"]].to_numpy().reshape(-1, 21, 3).mean(0)
        for a_, b_ in BONES:
            thumb = a_ in (1, 2, 3) or b_ in (1, 2, 3, 4)
            ax.plot([P[a_, 0], P[b_, 0]], [-P[a_, 1], -P[b_, 1]], color=SERIES[1] if thumb else TEXT, lw=2,
                    solid_capstyle="round")
        ax.scatter(P[[4, 8, 12, 16, 20], 0], -P[[4, 8, 12, 16, 20], 1], s=14, color=SERIES[0], zorder=3)
        ax.set_title(L, loc="center", fontsize=14, pad=4)
        ax.set_aspect("equal", adjustable="datalim"); ax.set_xlim(-1.6, 1.6); ax.set_ylim(-2.2, 2.2)
        ax.axis("off")
    fig.suptitle("Mean normalised hand skeleton per letter (thumb in orange, fingertips in blue)",
                 x=0.02, ha="left", fontweight="bold", fontsize=13)
    fig.tight_layout()
    fig.savefig(FIG / "fig04_mean_skeletons.png"); plt.close(fig)

    # ---- fig05: t-SNE embedding ------------------------------------------
    sub = feat.sample(4000, random_state=0)
    Z = PCA(30, random_state=0).fit_transform((sub[names] - feat[names].mean()) / feat[names].std().replace(0, 1))
    E = TSNE(2, perplexity=40, init="pca", random_state=0).fit_transform(Z)
    fig, ax = plt.subplots(figsize=(9, 7.4))
    ax.scatter(E[:, 0], E[:, 1], s=5, color="#9aa3ad", alpha=0.45, linewidths=0)
    confusable = set("AMNST")
    placed, span = [], np.ptp(E[:, 1])
    for L in letters:
        m = np.median(E[sub.label.values == L], axis=0)
        while any(abs(m[0] - p[0]) < span * 0.03 and abs(m[1] - p[1]) < span * 0.03 for p in placed):
            m = m + np.array([0, span * 0.032])  # stack colliding labels
        placed.append(m)
        ax.text(m[0], m[1], L, fontsize=12, fontweight="bold", ha="center", va="center",
                color=SERIES[7] if L in confusable else TEXT,
                bbox=dict(boxstyle="round,pad=0.2", fc="white", ec="none", alpha=0.85))
    ax.set_xticks([]); ax.set_yticks([]); ax.grid(False)
    ax.set_title("t-SNE map of 4,000 samples (88 engineered features)")
    subtitle(ax, "Labels mark each letter's median position; red = closed-fist letters A/M/N/S/T that differ only by thumb position")
    fig.savefig(FIG / "fig05_tsne_embedding.png"); plt.close(fig)

    # ---- fig06: thumb position separates the fist letters -----------------
    fist = ["A", "S", "T", "N", "M"]
    fig, ax = plt.subplots(figsize=(8, 3.8))
    data = [feat.loc[feat.label == L, "nx4"] for L in fist]
    bp = ax.boxplot(data, orientation="horizontal", patch_artist=True, widths=0.55, showfliers=False,
                    medianprops=dict(color=TEXT, lw=1.6))
    for b in bp["boxes"]:
        b.set(facecolor="#cfe2fa", edgecolor=SERIES[0])
    ax.set_yticks(range(1, 6), fist)
    ax.set_xlabel("thumb-tip x position (normalised, + = towards index finger)")
    ax.set_title("Fist-shaped letters are separated by where the thumb sits")
    subtitle(ax, "A: thumb beside index  >  S: across the front  >  T, N, M: tucked progressively further toward the pinky")
    fig.savefig(FIG / "fig06_fist_letters_thumb.png"); plt.close(fig)

    # ---- fig07: correlation of engineered features ------------------------
    eng = [n for n in names if n.startswith(("d_", "ang_"))]
    C = feat[eng].corr()
    cmap = LinearSegmentedColormap.from_list("div", list(DIVERGING))
    fig, ax = plt.subplots(figsize=(9.5, 8))
    im = ax.imshow(C, cmap=cmap, vmin=-1, vmax=1)
    ax.set_xticks(range(len(eng)), eng, rotation=90, fontsize=7); ax.set_yticks(range(len(eng)), eng, fontsize=7)
    ax.grid(False)
    cb = fig.colorbar(im, ax=ax, shrink=0.75); cb.outline.set_visible(False); cb.set_label("Pearson r")
    ax.set_title("Correlation between engineered features")
    subtitle(ax, "10 fingertip distances + 15 joint angles; strong blocks = fingers that move together")
    fig.savefig(FIG / "fig07_feature_correlation.png"); plt.close(fig)

    rep.update(n_signers=int(df.signer_id.nunique()), n_classes=len(letters),
               left_hand_share=round(float((df.handedness == "Left").mean()), 4),
               class_counts=counts.to_dict(), n_features=len(names))
    Path("reports").mkdir(exist_ok=True)
    Path("reports/eda_summary.json").write_text(json.dumps(rep, indent=2))
    print(json.dumps({k: v for k, v in rep.items() if k != "class_counts"}, indent=2))


if __name__ == "__main__":
    main()
