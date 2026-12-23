// Copies the freshly trained model + reports from ml/ into the server and client.
import fs from "node:fs";
const cp = (a, b) => { fs.copyFileSync(a, b); console.log("copied", a, "->", b); };
cp("ml/models/model.json", "server/src/ml/model.json");
cp("ml/models/model.json", "client/public/model.json");
cp("ml/reports/metrics.json", "server/src/ml/metrics.json");
cp("ml/reports/eda_summary.json", "server/src/ml/eda_summary.json");
fs.mkdirSync("client/public/reports", { recursive: true });
for (const f of fs.readdirSync("ml/reports/figures")) cp(`ml/reports/figures/${f}`, `client/public/reports/${f}`);
