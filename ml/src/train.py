"""Model selection, training, evaluation and export.

usage: python src/train.py
 - signer-wise hold-out test set (6 unseen signers)
 - 5-fold GroupKFold comparison of 5 model families
 - small hyper-parameter search for the production MLP
 - exports: models/sign_mlp.joblib (Python service)
            models/model.json (browser + Node.js inference)
            reports/metrics.json, reports/figures/fig08..fig11
"""
import json
import time
from pathlib import Path

import joblib
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (accuracy_score, classification_report, confusion_matrix, f1_score)
from sklearn.model_selection import GroupKFold, GroupShuffleSplit, cross_validate
from sklearn.neighbors import KNeighborsClassifier
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC
from matplotlib.colors import LinearSegmentedColormap

from features import feature_names
from viz_style import SEQ_BLUES, SERIES, TEXT, TEXT2, setup, subtitle

FIG = Path("reports/figures")
SEED = 42


def main():
    setup()
    df = pd.read_csv("data/processed/features.csv")
    names = feature_names()
    X, y, g = df[names].to_numpy(), df.label.to_numpy(), df.signer_id.to_numpy()

    tr, te = next(GroupShuffleSplit(1, test_size=0.2, random_state=SEED).split(X, y, g))
    Xtr, ytr, gtr, Xte, yte = X[tr], y[tr], g[tr], X[te], y[te]
    print(f"train {len(tr):,} rows / {len(set(gtr))} signers | test {len(te):,} rows / {len(set(g[te]))} unseen signers")

    # ---------------- model comparison (signer-grouped CV) -----------------
    rng = np.random.default_rng(SEED)
    sub = rng.choice(len(Xtr), min(14000, len(Xtr)), replace=False)
    candidates = {
        "Logistic Regression": make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000, C=1.0)),
        "k-NN (k=7)": make_pipeline(StandardScaler(), KNeighborsClassifier(7)),
        "Random Forest": RandomForestClassifier(300, n_jobs=-1, random_state=SEED),
        "SVM (RBF)": make_pipeline(StandardScaler(), SVC(C=10, gamma="scale")),
        "MLP (neural net)": make_pipeline(StandardScaler(), MLPClassifier((256, 128), alpha=1e-3, max_iter=300,
                                                                          early_stopping=True, random_state=SEED)),
    }
    comp = []
    for name, model in candidates.items():
        t = time.time()
        cv = cross_validate(model, Xtr[sub], ytr[sub], groups=gtr[sub], cv=GroupKFold(5),
                            scoring=["accuracy", "f1_macro"], n_jobs=1)
        comp.append(dict(model=name, acc=cv["test_accuracy"].mean(), acc_sd=cv["test_accuracy"].std(),
                         f1=cv["test_f1_macro"].mean(), f1_sd=cv["test_f1_macro"].std(), secs=time.time() - t))
        print(f"  {name:22s} acc {comp[-1]['acc']:.4f} ± {comp[-1]['acc_sd']:.4f}  f1 {comp[-1]['f1']:.4f}  ({comp[-1]['secs']:.0f}s)")
    comp = pd.DataFrame(comp)

    # ---------------- hyper-parameter search for the MLP -------------------
    grid = [((128,), 1e-4), ((256, 128), 1e-3), ((256, 128), 1e-2), ((256, 128, 64), 1e-3)]
    search = []
    for hidden, alpha in grid:
        m = make_pipeline(StandardScaler(), MLPClassifier(hidden, alpha=alpha, max_iter=300, early_stopping=True,
                                                          random_state=SEED))
        s = cross_validate(m, Xtr[sub], ytr[sub], groups=gtr[sub], cv=GroupKFold(3), scoring="f1_macro")["test_score"]
        search.append(dict(hidden=list(hidden), alpha=alpha, f1_macro=float(s.mean())))
        print(f"  MLP {hidden} alpha={alpha}: f1 {s.mean():.4f}")
    best = max(search, key=lambda r: r["f1_macro"])

    # ---------------- final model on all training signers ------------------
    scaler = StandardScaler().fit(Xtr)
    mlp = MLPClassifier(tuple(best["hidden"]), alpha=best["alpha"], max_iter=400, early_stopping=True,
                        n_iter_no_change=15, random_state=SEED).fit(scaler.transform(Xtr), ytr)
    t = time.time()
    proba = mlp.predict_proba(scaler.transform(Xte))
    infer_ms = (time.time() - t) / len(Xte) * 1000
    pred = mlp.classes_[proba.argmax(1)]
    acc, f1m = accuracy_score(yte, pred), f1_score(yte, pred, average="macro")
    top3 = np.mean([yte[i] in mlp.classes_[np.argsort(proba[i])[-3:]] for i in range(len(yte))])
    print(f"TEST (unseen signers): acc {acc:.4f}  macro-F1 {f1m:.4f}  top-3 {top3:.4f}")

    # ---------------- figures ----------------------------------------------
    c = comp.sort_values("f1")
    fig, ax = plt.subplots(figsize=(8.5, 3.8))
    yy = np.arange(len(c))
    ax.barh(yy + 0.19, c.acc, 0.36, xerr=c.acc_sd, color=SERIES[0], label="Accuracy", error_kw=dict(ecolor=TEXT2, lw=1))
    ax.barh(yy - 0.19, c.f1, 0.36, xerr=c.f1_sd, color=SERIES[1], label="Macro F1", error_kw=dict(ecolor=TEXT2, lw=1))
    for i, (a_, f_, asd, fsd) in enumerate(zip(c.acc, c.f1, c.acc_sd, c.f1_sd)):
        ax.text(a_ + asd + 0.006, i + 0.19, f"{a_:.3f}", va="center", fontsize=8, color=TEXT)
        ax.text(f_ + fsd + 0.006, i - 0.19, f"{f_:.3f}", va="center", fontsize=8, color=TEXT)
    ax.set_yticks(yy, c.model); ax.set_xlim(max(0, c[["acc", "f1"]].min().min() - 0.1), 1.04)
    ax.grid(axis="y", visible=False)
    ax.set_title("Model comparison - 5-fold cross-validation grouped by signer")
    subtitle(ax, "Error bars = 1 SD across folds. Each fold tests on signers the model never saw.")
    ax.legend(frameon=False, ncol=2, loc="upper center", bbox_to_anchor=(0.5, -0.1))
    fig.savefig(FIG / "fig08_model_comparison.png"); plt.close(fig)

    fig, ax = plt.subplots(figsize=(8, 3.6))
    ax.plot(np.arange(1, len(mlp.loss_curve_) + 1), mlp.loss_curve_, color=SERIES[0], lw=2)
    ax.set_xlabel("epoch"); ax.set_ylabel("training loss (log-loss)")
    ax.set_title("Production MLP training curve")
    subtitle(ax, f"hidden layers {best['hidden']}, L2 alpha {best['alpha']}; early stopping on a 10% validation split "
                 f"(best val acc {max(mlp.validation_scores_):.3f})")
    fig.savefig(FIG / "fig09_training_curve.png"); plt.close(fig)

    labels = list(mlp.classes_)
    cm = confusion_matrix(yte, pred, labels=labels, normalize="true")
    fig, ax = plt.subplots(figsize=(9, 8))
    im = ax.imshow(cm, cmap=LinearSegmentedColormap.from_list("seq", SEQ_BLUES), vmin=0, vmax=1)
    ax.set_xticks(range(24), labels); ax.set_yticks(range(24), labels); ax.grid(False)
    ax.set_xlabel("predicted"); ax.set_ylabel("true")
    for i in range(24):
        for j in range(24):
            if cm[i, j] >= 0.02:
                ax.text(j, i, f"{cm[i, j] * 100:.0f}", ha="center", va="center", fontsize=6.5,
                        color="white" if cm[i, j] > 0.55 else TEXT)
    cb = fig.colorbar(im, ax=ax, shrink=0.75); cb.outline.set_visible(False); cb.set_label("share of true class")
    ax.set_title("Confusion matrix on 6 unseen signers (row-normalised, %)")
    subtitle(ax, f"accuracy {acc:.3f} | macro F1 {f1m:.3f} | top-3 accuracy {top3:.3f}")
    fig.savefig(FIG / "fig10_confusion_matrix.png"); plt.close(fig)

    rep = classification_report(yte, pred, output_dict=True)
    per = pd.Series({L: rep[L]["f1-score"] for L in labels}).sort_values()
    fig, ax = plt.subplots(figsize=(10, 3.8))
    ax.bar(per.index, per.values, color=[SERIES[7] if v < 0.9 else SERIES[0] for v in per.values], width=0.7)
    ax.axhline(0.9, color=TEXT2, lw=1, ls=":")
    ax.set_ylim(max(0, per.min() - 0.1), 1.0); ax.grid(axis="x", visible=False)
    ax.set_title("F1 score per letter (test signers), sorted")
    subtitle(ax, "Red = below 0.90 (dotted line) - these letters get extra data collection & a 'did you mean' hint in the UI")
    fig.savefig(FIG / "fig11_per_class_f1.png"); plt.close(fig)

    # ---------------- export -----------------------------------------------
    Path("models").mkdir(exist_ok=True)
    joblib.dump({"scaler": scaler, "model": mlp, "features": names}, "models/sign_mlp.joblib")
    model_json = {
        "name": "signbridge-asl-mlp", "version": "1.0.0", "feature_version": "lm88-v1",
        "labels": labels, "feature_names": names,
        "scaler": {"mean": scaler.mean_.round(7).tolist(), "scale": scaler.scale_.round(7).tolist()},
        "activation": mlp.activation,
        "layers": [{"W": W.round(6).tolist(), "b": b.round(6).tolist()} for W, b in zip(mlp.coefs_, mlp.intercepts_)],
        "metrics": {"test_accuracy": round(acc, 4), "test_macro_f1": round(f1m, 4), "test_top3": round(float(top3), 4)},
    }
    Path("models/model.json").write_text(json.dumps(model_json, separators=(",", ":")))
    metrics = {
        "split": {"train_rows": int(len(tr)), "test_rows": int(len(te)), "train_signers": int(len(set(gtr))),
                  "test_signers": sorted(set(g[te]))},
        "model_comparison": comp.round(4).to_dict("records"), "mlp_search": search, "best": best,
        "test": {"accuracy": round(acc, 4), "macro_f1": round(f1m, 4), "top3_accuracy": round(float(top3), 4),
                 "python_inference_ms_per_sample": round(infer_ms, 4)},
        "per_class_f1": per.round(4).to_dict(),
        "top_confusions": sorted(
            [{"true": labels[i], "pred": labels[j], "rate": round(float(cm[i, j]), 4)}
             for i in range(24) for j in range(24) if i != j and cm[i, j] > 0.02], key=lambda r: -r["rate"])[:10],
    }
    Path("reports/metrics.json").write_text(json.dumps(metrics, indent=2))
    # a fixed sample for the JS parity test
    raw = pd.read_csv("data/processed/clean.csv").iloc[te[:200]]
    raw.to_csv("models/parity_sample.csv", index=False)
    pd.DataFrame({"pred": pred[:200], "p_max": proba[:200].max(1)}).to_csv("models/parity_expected.csv", index=False)
    print("exported models/model.json", round(Path("models/model.json").stat().st_size / 1024), "KB")


if __name__ == "__main__":
    main()
