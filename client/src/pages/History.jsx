import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api.js";
import { useAuth } from "../lib/auth.jsx";
import { speak } from "../lib/speech.js";

export default function History() {
  const { user, ready, prefs } = useAuth();
  const [data, setData] = useState({ items: [], total: 0 });
  const [stats, setStats] = useState(null);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, s] = await Promise.all([api(`/translations?q=${encodeURIComponent(q)}`), api("/translations/stats")]);
      setData(list); setStats(s);
    } finally { setLoading(false); }
  }, [q]);

  useEffect(() => { if (user) { const t = setTimeout(load, 250); return () => clearTimeout(t); } }, [user, load]);

  if (!ready) return null;
  if (!user) return (
    <div className="container page"><div className="card empty">
      <h2>Your history lives here</h2>
      <p>Sign in to save translations, star favourites and see which letters you sign most.</p>
      <Link className="btn btn-primary" to="/login">Sign in</Link>
    </div></div>
  );

  const toggleStar = async (it) => {
    const upd = await api(`/translations/${it._id}`, { method: "PATCH", body: { starred: !it.starred } });
    setData((d) => ({ ...d, items: d.items.map((x) => (x._id === it._id ? upd : x)) }));
  };
  const remove = async (it) => {
    await api(`/translations/${it._id}`, { method: "DELETE" });
    setData((d) => ({ ...d, items: d.items.filter((x) => x._id !== it._id), total: d.total - 1 }));
  };
  const maxN = Math.max(1, ...(stats?.letters || []).map((l) => l.n));

  return (
    <div className="container page stack" style={{ "--gap": "24px" }}>
      <div><span className="eyebrow">History</span><h2 style={{ marginTop: 8 }}>Everything you have signed</h2></div>

      {stats && (
        <div className="grid kpis">
          <div className="card card-flat kpi"><span className="tiny">Translations</span><b>{stats.totals.count}</b></div>
          <div className="card card-flat kpi"><span className="tiny">Characters signed</span><b>{stats.totals.chars}</b></div>
          <div className="card card-flat kpi"><span className="tiny">Avg. confidence</span>
            <b>{stats.totals.avgConfidence ? `${Math.round(stats.totals.avgConfidence * 100)}%` : "--"}</b></div>
          {stats.letters.length > 0 && (
            <div className="card card-flat" style={{ gridColumn: "span 2", minWidth: 0 }}>
              <span className="tiny">Your most-signed letters</span>
              <div className="letter-freq" style={{ marginTop: 10, marginBottom: 20 }}>
                {stats.letters.slice(0, 16).map((l) => (
                  <div key={l._id} style={{ height: `${(l.n / maxN) * 100}%` }} title={`${l._id}: ${l.n}`}><span>{l._id}</span></div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <input className="input" placeholder="Search your translations" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />

      {loading && !data.items.length ? <p className="muted">Loading...</p> : data.items.length === 0 ? (
        <div className="card empty"><p>No translations yet.</p><Link className="btn btn-primary" to="/translate">Start signing</Link></div>
      ) : (
        <div className="list">
          {data.items.map((it) => (
            <article key={it._id} className="card card-flat item">
              <div>
                <div className="item-text">{it.text}</div>
                <div className="tiny">{new Date(it.createdAt).toLocaleString()}
                  {it.avgConfidence != null && <> · {Math.round(it.avgConfidence * 100)}% avg confidence</>}</div>
              </div>
              <div className="row">
                <button className="btn btn-sm btn-ghost" onClick={() => speak(it.text, { voice: prefs.voice, rate: prefs.speechRate })}>Speak</button>
                <button className="btn btn-sm btn-ghost" aria-pressed={it.starred} onClick={() => toggleStar(it)}>{it.starred ? "Starred" : "Star"}</button>
                <button className="btn btn-sm btn-ghost" onClick={() => remove(it)}>Delete</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
