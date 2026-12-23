const BASE = import.meta.env.VITE_API_URL || "";

export function getToken() {
  try { return localStorage.getItem("sb_token"); } catch { return null; }
}
export function setToken(t) {
  try { t ? localStorage.setItem("sb_token", t) : localStorage.removeItem("sb_token"); } catch { /* private mode */ }
}

export async function api(path, { method = "GET", body, raw } = {}) {
  const headers = { "Content-Type": "application/json" };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}/api${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  if (raw) return res;
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}
