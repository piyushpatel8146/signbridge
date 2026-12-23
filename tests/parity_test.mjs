// Checks the JS feature + MLP port against scikit-learn on 200 held-out samples.
// run: node tests/parity_test.mjs
import fs from "node:fs";
import { SignModel } from "../server/src/ml/signModel.js";

const model = new SignModel(JSON.parse(fs.readFileSync(new URL("../ml/models/model.json", import.meta.url))));
const parse = (f) => {
  const [head, ...rows] = fs.readFileSync(new URL(f, import.meta.url), "utf8").trim().split("\n");
  const h = head.split(",");
  return rows.map((r) => Object.fromEntries(r.split(",").map((v, i) => [h[i], v])));
};
const samples = parse("../ml/models/parity_sample.csv");
const expected = parse("../ml/models/parity_expected.csv");
let agree = 0, maxDiff = 0;
const t0 = performance.now();
samples.forEach((s, i) => {
  const lm = Array.from({ length: 21 }, (_, k) => [+s[`x${k}`], +s[`y${k}`], +s[`z${k}`]]);
  const r = model.predict(lm, s.handedness);
  if (r.label === expected[i].pred) agree++;
  maxDiff = Math.max(maxDiff, Math.abs(r.confidence - +expected[i].p_max));
});
const ms = (performance.now() - t0) / samples.length;
console.log(`label agreement ${agree}/${samples.length}, max |p diff| ${maxDiff.toExponential(2)}, ${ms.toFixed(3)} ms/frame`);
if (agree !== samples.length || maxDiff > 1e-3) process.exit(1);
console.log("PARITY OK");
