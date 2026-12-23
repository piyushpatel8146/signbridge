import { SignModel } from "./signModel.js";

let cached = null;
// Prefer the API (lets you hot-swap a retrained model), fall back to the bundled copy.
export function loadSignModel() {
  if (!cached) {
    cached = fetch("/api/model/weights")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("api"))))
      .catch(() => fetch("/model.json").then((r) => r.json()))
      .then((json) => new SignModel(json));
    cached.catch(() => { cached = null; });
  }
  return cached;
}
