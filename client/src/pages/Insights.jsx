import { useEffect, useState } from "react";
import { api } from "../lib/api.js";

const FIGS = [
  ["fig01_class_distribution", "Class balance - letters are roughly balanced, so accuracy is meaningful; we still report macro-F1."],
  ["fig02_data_quality", "Data cleaning - rows with missing landmarks, duplicates and low-confidence detections are removed."],
  ["fig03_signers_handedness", "Signers & handedness - left hands are mirrored during feature engineering. Splits are by signer."],
  ["fig04_mean_skeletons", "Average hand pose per letter - the same shapes power the Learn page."],
  ["fig05_tsne_embedding", "t-SNE map - most letters form clean clusters; A/M/N/S/T and U/V/R overlap."],
  ["fig06_fist_letters_thumb", "Why the fist letters are hard - only the thumb position differs."],
  ["fig07_feature_correlation", "Correlation of engineered distance & angle features."],
  ["fig08_model_comparison", "Five model families compared with signer-grouped cross-validation."],
  ["fig09_training_curve", "Production MLP training curve with early stopping."],
  ["fig10_confusion_matrix", "Confusion matrix on 6 signers the model never saw."],
  ["fig11_per_class_f1", "Per-letter F1 - weak letters drive the 'did you mean' UI and future data collection."],
];
const pct = (v) => (v == null ? "--" : `${(v * 100).toFixed(1)}%`);

export default function Insights() {
  const [info, setInfo] = useState(null);
  const [feedback, setFeedback] = useState([]);
  const [zoom, setZoom] = useState(null);

  useEffect(() => {
    api("/model").then(setInfo).catch(() => {});
    api("/feedback/summary").then(setFeedback).catch(() => {});
  }, []);
  const m = info?.metrics;
  const best = m?.model_comparison?.reduce((a, b) => (b.f1 > a.f1 ? b : a));

  return (
    <div className="container page stack" style={{ "--gap": "28px" }}>
      <div>
        <span className="eyebrow">Model insights</span>
        <h2 style={{ marginTop: 8 }}>How the recogniser was built and how well it works</h2>
        <p className="muted" style={{ maxWidth: "70ch" }}>
          Camera frames are turned into 21 hand landmarks by MediaPipe, converted to 88 features (normalised coordinates,
          fingertip distances, joint angles) and classified by a neural network that runs in your browser in about 0.1 ms.
        </p>
      </div>

      <div className="statband">
        <div><span className="tiny">Test accuracy</span><b>{pct(m?.test.accuracy)}</b></div>
        <div><span className="tiny">Macro F1</span><b>{pct(m?.test.macro_f1)}</b></div>
        <div><span className="tiny">Top-3 accuracy</span><b>{pct(m?.test.top3_accuracy)}</b></div>
        <div><span className="tiny">Clean samples</span><b>{info ? info.eda.clean_rows.toLocaleString() : "--"}</b></div>
      </div>
      <p className="tiny" style={{ marginTop: 8 }}>Measured on {m?.split.test_rows?.toLocaleString() ?? "--"} frames from {m?.split.test_signers?.length ?? "--"} signers who were not in the training data.
        Architecture {info?.architecture?.join(" → ") ?? "--"}, model v{info?.version ?? "--"}.</p>

      {m && (
        <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))" }}>
          <section className="card">
            <h3>Model comparison</h3>
            <table className="table">
              <thead><tr><th>Model</th><th style={{ textAlign: "right" }}>Accuracy</th><th style={{ textAlign: "right" }}>Macro F1</th></tr></thead>
              <tbody>
                {[...m.model_comparison].sort((a, b) => b.f1 - a.f1).map((r) => (
                  <tr key={r.model} className={r.model.startsWith("MLP") ? "best" : ""}>
                    <td>{r.model}{r.model.startsWith("MLP") && " (deployed)"}</td>
                    <td className="num">{pct(r.acc)}</td><td className="num">{pct(r.f1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="tiny" style={{ marginTop: 12, marginBottom: 0 }}>
              {best && `${best.model} edges ahead in cross-validation, but `}the MLP is within one standard deviation, ships as a small JSON file and runs client-side - so the video never leaves the device.
            </p>
          </section>
          <section className="card">
            <h3>Most confused letter pairs</h3>
            <table className="table">
              <thead><tr><th>True</th><th>Predicted as</th><th style={{ textAlign: "right" }}>Rate</th></tr></thead>
              <tbody>{m.top_confusions.slice(0, 6).map((c) => (
                <tr key={c.true + c.pred}><td><b>{c.true}</b></td><td>{c.pred}</td><td className="num">{pct(c.rate)}</td></tr>
              ))}</tbody>
            </table>
            <h3 style={{ marginTop: 20 }}>User corrections collected</h3>
            {feedback.length ? (
              <p className="tiny">{feedback.slice(0, 5).map((f) => `${f.predicted}→${f.corrected} (${f.n})`).join(" · ")}</p>
            ) : <p className="tiny">None yet - corrections from the Translate page appear here and are exported for retraining.</p>}
          </section>
        </div>
      )}

      <div className="grid figs">
        {FIGS.map(([f, cap]) => (
          <figure key={f} className="card card-flat fig" style={{ margin: 0 }}>
            <img src={`/reports/${f}.png`} alt={cap} loading="lazy" onClick={() => setZoom(f)} />
            <figcaption>{cap}</figcaption>
          </figure>
        ))}
      </div>
      {zoom && <div className="lightbox" onClick={() => setZoom(null)}><img src={`/reports/${zoom}.png`} alt="" /></div>}
    </div>
  );
}
