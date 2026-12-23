import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import CameraStage from "../components/CameraStage.jsx";
import { useToast } from "../components/Toast.jsx";
import { useSignStream } from "../lib/useSignStream.js";
import { useAuth } from "../lib/auth.jsx";
import { api } from "../lib/api.js";
import { canSpeak, speak, voices } from "../lib/speech.js";
import { suggest } from "../data/words.js";

export default function Translate() {
  const { user, prefs, savePrefs } = useAuth();
  const [settings, setSettings] = useState(prefs);
  const [text, setText] = useState("");
  const [fresh, setFresh] = useState(-1);
  const [showSettings, setShowSettings] = useState(false);
  const letters = useRef([]);
  const t0 = useRef(Date.now());
  const [toast, show] = useToast();

  useEffect(() => { setSettings(prefs); }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  const stream = useSignStream({
    ...settings,
    commit: true,
    onCommit: (ch, conf) => {
      setText((t) => {
        if (ch === " " && (t === "" || t.endsWith(" "))) return t;
        setFresh(t.length);
        return t + ch;
      });
      if (ch !== " ") letters.current.push({ label: ch, confidence: conf, t: Date.now() - t0.current });
      if (navigator.vibrate && ch !== " ") navigator.vibrate(12);
    },
  });
  const { pred, hold, hasHand, status, lastFrame } = stream;

  // keyboard shortcuts
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest("input,textarea,select")) return;
      if (e.code === "Space") { e.preventDefault(); setText((t) => (t.endsWith(" ") ? t : t + " ")); }
      if (e.key === "Backspace") setText((t) => t.slice(0, -1));
      if (e.key === "Enter") speak(text, { voice: settings.voice, rate: settings.speechRate });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [text, settings]);

  const lastWord = text.split(" ").pop();
  const suggestions = useMemo(() => suggest(lastWord), [lastWord]);

  const correct = async (label) => {
    // replace the last committed letter and send the frame as training feedback
    const lastLetter = [...text].reverse().find((c) => c !== " ");
    setText((t) => {
      const i = t.trimEnd().length - 1;
      return i < 0 ? label : t.slice(0, i) + label + t.slice(i + 1);
    });
    show(`Fixed: ${lastLetter || "?"} -> ${label}. Thanks, this helps the model learn.`);
    if (lastFrame.current.landmarks) {
      api("/feedback", { method: "POST", body: {
        predicted: lastLetter || pred?.label, corrected: label, confidence: pred?.confidence,
        handedness: lastFrame.current.handedness, landmarks: lastFrame.current.landmarks,
      } }).catch(() => {});
    }
  };

  const save = async () => {
    if (!user) { show("Sign in to save translations"); return; }
    try {
      await api("/translations", { method: "POST", body: {
        text, letters: letters.current, durationMs: Date.now() - t0.current, modelVersion: "1.0.0",
      } });
      show("Saved to history");
    } catch (e) { show(e.message); }
  };
  const clear = () => { setText(""); letters.current = []; t0.current = Date.now(); };
  const update = (k, v) => {
    const next = { ...settings, [k]: v };
    setSettings(next);
    savePrefs?.({ [k]: v }).catch?.(() => {});
  };

  const running = status === "running";
  return (
    <div className="container page">
      <div className="row spread" style={{ marginBottom: 18 }}>
        <div>
          <span className="eyebrow">Live studio</span>
          <h2 style={{ margin: "8px 0 0" }}>Fingerspell, and watch it become words</h2>
        </div>
        <div className="row">
          {running && <button className="btn btn-sm" onClick={stream.stop}>Stop camera</button>}
          <button className="btn btn-sm btn-ghost" onClick={() => setShowSettings((s) => !s)} aria-expanded={showSettings}>Settings</button>
        </div>
      </div>

      <div className="studio">
        <div className="stack">
          <CameraStage stream={stream} idleText="Hold a letter steady for about a second and it is added to your sentence. Drop your hand for a space." />
          <p className="tiny">Shortcuts: <span className="kbd">Space</span> space, <span className="kbd">Backspace</span> delete, <span className="kbd">Enter</span> speak. Static letters only - J and Z need motion and are coming next.</p>
        </div>

        <div className="panel">
          <section className="card">
            <div className="readout">
              <div className={`big-letter ${hasHand && pred ? "" : "idle"}`} aria-live="polite">{hasHand && pred ? pred.label : "-"}</div>
              <div className="stack" style={{ "--gap": "10px" }}>
                <div className="row spread"><span className="tiny">Confidence</span><span className="mono tiny">{hasHand && pred ? `${Math.round(pred.confidence * 100)}%` : "--"}</span></div>
                <div className="bar"><i style={{ width: `${hasHand && pred ? pred.confidence * 100 : 0}%` }} /></div>
                <div className="row spread"><span className="tiny">Hold to add</span><span className="mono tiny">{Math.round(hold * 100)}%</span></div>
                <div className="bar hold"><i style={{ width: `${hold * 100}%` }} /></div>
              </div>
            </div>
            {hasHand && pred && (
              <div style={{ marginTop: 16 }}>
                <div className="tiny" style={{ marginBottom: 8 }}>Wrong letter? Tap the right one to fix it</div>
                <div className="alts">
                  {pred.top3.slice(1).map((a) => (
                    <button key={a.label} className="alt" onClick={() => correct(a.label)}>
                      <b>{a.label}</b><span className="mono tiny">{Math.round(a.p * 100)}%</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="card">
            <div className="row spread"><span className="eyebrow">Translation</span><span className="tiny mono">{text.length} chars</span></div>
            <div className="output" aria-live="polite">
              {text ? [...text].map((c, i) => <span key={i} className={i === fresh ? "fresh" : ""}>{c}</span>)
                : <span className="placeholder">Your words appear here...</span>}
              <span className="caret" />
            </div>
            {suggestions.length > 0 && (
              <div className="suggest" style={{ marginBottom: 12 }}>
                {suggestions.map((w) => (
                  <button key={w} className="chip" style={{ border: 0, cursor: "pointer" }}
                    onClick={() => setText((t) => t.slice(0, t.length - lastWord.length) + w.toUpperCase() + " ")}>{w}</button>
                ))}
              </div>
            )}
            <div className="toolbar">
              <button className="btn btn-sm" onClick={() => setText((t) => (t.endsWith(" ") ? t : t + " "))}>Space</button>
              <button className="btn btn-sm" onClick={() => setText((t) => t.slice(0, -1))} disabled={!text}>Delete</button>
              <button className="btn btn-sm" onClick={clear} disabled={!text}>Clear</button>
              <button className="btn btn-sm" onClick={() => navigator.clipboard?.writeText(text).then(() => show("Copied"))} disabled={!text}>Copy</button>
            </div>
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn btn-primary" style={{ flex: 1 }} disabled={!text || !canSpeak}
                onClick={() => speak(text, { voice: settings.voice, rate: settings.speechRate })}>Speak aloud</button>
              <button className="btn btn-ember" style={{ flex: 1 }} disabled={!text.trim()} onClick={save}>Save</button>
            </div>
            {!user && <p className="tiny" style={{ marginTop: 10, marginBottom: 0 }}><Link to="/login">Sign in</Link> to keep a history of your translations.</p>}
          </section>

          {showSettings && (
            <section className="card settings">
              <h3>Recognition settings</h3>
              <div className="field">
                <label htmlFor="hold">Hold time before a letter is added: <span className="mono">{settings.holdMs} ms</span></label>
                <input id="hold" type="range" min="300" max="2000" step="100" value={settings.holdMs} onChange={(e) => update("holdMs", +e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="conf">Minimum confidence: <span className="mono">{Math.round(settings.minConfidence * 100)}%</span></label>
                <input id="conf" type="range" min="0.4" max="0.95" step="0.05" value={settings.minConfidence} onChange={(e) => update("minConfidence", +e.target.value)} />
              </div>
              <label className="toggle"><span>Add a space when my hand leaves the frame</span>
                <input type="checkbox" checked={settings.autoSpace} onChange={(e) => update("autoSpace", e.target.checked)} /></label>
              {canSpeak && (
                <div className="field">
                  <label htmlFor="voice">Voice</label>
                  <select id="voice" className="input" value={settings.voice} onChange={(e) => update("voice", e.target.value)}>
                    <option value="">System default</option>
                    {voices().map((v) => <option key={v.name} value={v.name}>{v.name} ({v.lang})</option>)}
                  </select>
                </div>
              )}
              <div className="field">
                <label htmlFor="rate">Speech rate: <span className="mono">{settings.speechRate}x</span></label>
                <input id="rate" type="range" min="0.5" max="2" step="0.1" value={settings.speechRate} onChange={(e) => update("speechRate", +e.target.value)} />
              </div>
            </section>
          )}
        </div>
      </div>
      {toast}
    </div>
  );
}
