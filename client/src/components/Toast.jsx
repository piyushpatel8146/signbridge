import { useCallback, useState } from "react";

export function useToast() {
  const [msg, setMsg] = useState("");
  const show = useCallback((m) => { setMsg(m); setTimeout(() => setMsg(""), 2200); }, []);
  const node = msg ? <div className="toast" role="status">{msg}</div> : null;
  return [node, show];
}
