import { useEffect, useRef, useState } from "react";
import CameraStage from "../components/CameraStage.jsx";
import HandSkeleton from "../components/HandSkeleton.jsx";
import { useSignStream } from "../lib/useSignStream.js";
import { TIPS } from "../data/letters.js";

const LETTERS = Object.keys(TIPS);

export default function Learn() {
  const [target, setTarget] = useState("A");
  const [streak, setStreak] = useState(0);
  const [done, setDone] = useState(false);
  const stream = useSignStream({ commit: false, minConfidence: 0.6, holdMs: 700 });
  const { pred, hasHand, status } = stream;
  const practiceRef = useRef(null);

  const match = hasHand && pred ? pred.probs[pred.labels.indexOf(target)] : 0;

  // success = the target letter is held with >= 75% probability for ~20 frames
  useEffect(() => {
    if (done) return;
    setStreak((s) => (match >= 0.75 ? s + 1 : 0));
  }, [pred]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (streak >= 20) setDone(true); }, [streak]);

  const pick = (L) => {
    setTarget(L); setDone(false); setStreak(0);
    practiceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const next = () => pick(LETTERS[(LETTERS.indexOf(target) + 1) % LETTERS.length]);

  return (
    <div className="container page">
      <span className="eyebrow">Learn & practise</span>
      <h2 style={{ marginTop: 8 }}>The fingerspelling alphabet</h2>
      <p className="muted" style={{ maxWidth: "60ch" }}>
        Each shape below is the <b>average hand pose</b> our model learned from thousands of examples. Pick a letter,
        turn on the camera and the meter shows how sure the model is that you are making it.
      </p>

      <section ref={practiceRef} className="card practice" style={{ margin: "24px 0 32px", scrollMarginTop: 80 }}>
        <div className="stack">
          <div className="row spread">
            <div><span className="tiny">Practising</span><h2 style={{ margin: 0, fontSize: "4rem" }}>{target}</h2></div>
            <HandSkeleton letter={target} size={140} />
          </div>
          <p>{TIPS[target]}</p>
          <div>
            <div className="row spread" style={{ marginBottom: 6 }}>
              <span className="tiny">Match</span><span className="mono tiny">{Math.round(match * 100)}%</span>
            </div>
            <div className={`meter ${match < 0.5 ? "low" : ""}`}><i style={{ width: `${match * 100}%` }} /></div>
          </div>
          {status === "running" && hasHand && pred && pred.label !== target && match < 0.5 && (
            <p className="tiny">The model currently sees <b>{pred.label}</b>. {TIPS[pred.label] && `(${pred.label}: ${TIPS[pred.label]})`}</p>
          )}
          {done && (
            <div className="success row spread">
              <span>Nailed it - {target} recognised clearly.</span>
              <button className="btn btn-sm btn-primary" onClick={next}>Next letter</button>
            </div>
          )}
        </div>
        <CameraStage stream={stream} showLetter={false} idleTitle="Practise with your camera" />
      </section>

      <div className="grid letters">
        {LETTERS.map((L) => (
          <button key={L} className={`letter-card ${L === target ? "sel" : ""}`} onClick={() => pick(L)}>
            <div className="row"><b>{L}</b><span className="tiny">static</span></div>
            <HandSkeleton letter={L} size={110} />
          </button>
        ))}
      </div>
    </div>
  );
}
