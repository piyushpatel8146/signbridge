import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { useAuth } from "../lib/auth.jsx";

export function Logo() {
  return (
    <svg className="brand-mark" viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#16151a" />
      <path d="M20 44V24m8 20V18m8 26V20m8 24V28" stroke="#ff6b3d" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

const LINKS = [["/translate", "Translate"], ["/learn", "Learn"], ["/history", "History"], ["/insights", "Model insights"]];

export default function Navbar() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  return (
    <header className="nav">
      <div className="container">
        <Link to="/" className="brand" onClick={() => setOpen(false)}><Logo />SignBridge</Link>
        <nav className={`nav-links ${open ? "open" : ""}`} onClick={() => setOpen(false)}>
          {LINKS.map(([to, label]) => <NavLink key={to} to={to}>{label}</NavLink>)}
          <div className="nav-user-mobile">
            {user ? <button className="btn btn-sm" onClick={logout}>Sign out {user.name.split(" ")[0]}</button>
              : <Link className="btn btn-sm btn-primary" to="/login">Sign in</Link>}
          </div>
        </nav>
        <div className="nav-user">
          {user ? (
            <>
              <span className="tiny">Hi, {user.name.split(" ")[0]}</span>
              <button className="btn btn-sm btn-ghost" onClick={logout}>Sign out</button>
            </>
          ) : <Link className="btn btn-sm btn-primary" to="/login">Sign in</Link>}
        </div>
        <button className="btn btn-ghost icon-btn nav-toggle" aria-label="Menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h10" />}
          </svg>
        </button>
      </div>
    </header>
  );
}
