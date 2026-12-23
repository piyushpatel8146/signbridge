import fs from "node:fs";
import { SignModel } from "./signModel.js";

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), "utf8"));

export const modelJson = read("./model.json");
export const model = new SignModel(modelJson);
export const metrics = read("./metrics.json");
export const edaSummary = read("./eda_summary.json");
