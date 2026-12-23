import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth.jsx";

export default function Login() {
  const { login, register } = useAuth();
  const nav = useNavigate();
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault(); setErr(""); setBusy(true);
    try {
      if (mode === "login") await login(form.email, form.password);
      else await register(form.name, form.email, form.password);
      nav("/translate");
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };

  return (
    <div className="container page">
      <div className="card auth">
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={mode === "login"} className={mode === "login" ? "on" : ""} onClick={() => setMode("login")}>Sign in</button>
          <button role="tab" aria-selected={mode === "register"} className={mode === "register" ? "on" : ""} onClick={() => setMode("register")}>Create account</button>
        </div>
        <form className="stack" onSubmit={submit}>
          {mode === "register" && (
            <div className="field"><label htmlFor="name">Name</label>
              <input id="name" className="input" value={form.name} onChange={set("name")} required autoComplete="name" /></div>
          )}
          <div className="field"><label htmlFor="email">Email</label>
            <input id="email" type="email" className="input" value={form.email} onChange={set("email")} required autoComplete="email" /></div>
          <div className="field"><label htmlFor="pw">Password</label>
            <input id="pw" type="password" className="input" value={form.password} onChange={set("password")} required minLength={8}
              autoComplete={mode === "login" ? "current-password" : "new-password"} />
            {mode === "register" && <span className="tiny">At least 8 characters</span>}</div>
          {err && <div className="alert" role="alert">{err}</div>}
          <button className="btn btn-primary btn-lg" style={{ width: "100%" }} disabled={busy}>
            {busy ? "Please wait..." : mode === "login" ? "Sign in" : "Create account"}</button>
        </form>
      </div>
    </div>
  );
}
