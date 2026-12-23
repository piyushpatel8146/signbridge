import Ring from "./Ring.jsx";

export default function CameraStage({ stream, showLetter = true, idleTitle = "Camera is off", idleText }) {
  const { videoRef, canvasRef, status, error, pred, hold, hasHand, fps, start } = stream;
  const running = status === "running";
  return (
    <div className="stage">
      <video ref={videoRef} playsInline muted />
      <canvas ref={canvasRef} />
      {!running && (
        <div className="stage-empty">
          <div>
            <h3 style={{ color: "var(--paper)" }}>{status === "loading" ? "Warming up the hand tracker..." : idleTitle}</h3>
            <p>{error || idleText || "Video is processed on this device - nothing is uploaded."}</p>
            {status !== "loading" && (
              <button className="btn btn-ember btn-lg" onClick={start}>{status === "denied" ? "Try again" : "Turn on camera"}</button>
            )}
          </div>
        </div>
      )}
      {running && (
        <>
          <div className="stage-hud">
            <span className={`chip ${hasHand ? "live" : ""}`}><span className="dot" />{hasHand ? "Hand detected" : "Looking for a hand"}</span>
            <span className="chip mono">{fps} fps</span>
          </div>
          {!hasHand && <div className="stage-hint">Show one hand, palm toward the camera</div>}
          {showLetter && hasHand && pred && (
            <div className="live-letter" aria-live="polite">
              <Ring value={hold} />
              <b>{pred.label}</b>
            </div>
          )}
        </>
      )}
    </div>
  );
}
