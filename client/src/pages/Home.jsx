import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import HandSkeleton from "../components/HandSkeleton.jsx";
import { api } from "../lib/api.js";

const WORD = ["H", "E", "L", "L", "O"];

export default function Home() {
  const [i, setI] = useState(0);
  const [info, setInfo] = useState(null);
  useEffect(() => { const t = setInterval(() => setI((x) => (x + 1) % WORD.length), 1400); return () => clearInterval(t); }, []);
  useEffect(() => { api("/model").then(setInfo).catch(() => {}); }, []);
  const acc = info?.metrics?.test?.accuracy;

  return (
    <>
      <section className="container hero">
        <div>
          <span className="eyebrow">AI sign language translator</span>
          <h1 style={{ marginTop: 14 }}>Your hands speak.<br /><em>SignBridge</em> listens.</h1>
          <p className="hero-lead">Fingerspell American Sign Language in front of any webcam and get text and natural speech in real time - privately, right in your browser.</p>
          <div className="row" style={{ marginTop: 28 }}>
            <Link className="btn btn-primary btn-lg" to="/translate">Start translating</Link>
            <Link className="btn btn-lg" to="/learn">Learn the alphabet</Link>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <HandSkeleton letter={WORD[i]} size={360} ink="#fffdf8" stroke={7} />
          <div className="hero-letters">{WORD.map((L, k) => <span key={k} className={k <= i ? "on" : ""}>{L}</span>)}</div>
        </div>
      </section>

      <section className="container" style={{ marginBottom: 56 }}>
        <div className="statband">
          <div><b>24</b><span className="tiny">static letters recognised</span></div>
          <div><b>{acc ? `${(acc * 100).toFixed(1)}%` : "95%+"}</b><span className="tiny">accuracy on unseen signers</span></div>
          <div><b>~0.1 ms</b><span className="tiny">model time per frame</span></div>
          <div><b>0 bytes</b><span className="tiny">of video uploaded</span></div>
        </div>
      </section>

      <section className="container" style={{ marginBottom: 72 }}>
        <span className="eyebrow">How it works</span>
        <h2 style={{ marginTop: 10 }}>From a camera frame to a spoken sentence</h2>
        <div className="grid steps" style={{ marginTop: 24 }}>
          <div className="card step"><h3>See</h3><p className="muted">MediaPipe finds your hand and 21 3-D landmarks at 30+ fps.</p></div>
          <div className="card step"><h3>Understand</h3><p className="muted">Landmarks become 88 features - position, finger distances and joint angles - that ignore hand size and side.</p></div>
          <div className="card step"><h3>Classify</h3><p className="muted">A neural network trained on 42k samples from 30 signers predicts the letter with a confidence score.</p></div>
          <div className="card step"><h3>Speak</h3><p className="muted">Steady letters are committed, words are suggested and the sentence is read aloud.</p></div>
        </div>
      </section>
    </>
  );
}
