// Evidence: 100 seeds x 3 scenarios, operator bot vs idle cluster. Writes evidence.json.
import { writeFileSync } from "node:fs";
import { runHeadless, SCENARIOS } from "../src/engine.js";

const t0 = performance.now();
const rows = [];
for (const id of Object.keys(SCENARIOS)) {
  for (const bot of [true, false]) {
    const runs = Array.from({ length: 100 }, (_, i) => runHeadless(id, 1000 + i, bot));
    const avg = k => +(runs.reduce((n, r) => n + r[k], 0) / runs.length).toFixed(4);
    rows.push({ scenario: id, operator: bot ? "bot" : "idle", runs: 100,
      avgUptime: avg("uptime"), avgScore: Math.round(avg("score")),
      avgHealth: +avg("health").toFixed(1), avgDropped: Math.round(avg("dropped")),
      avgSpent: Math.round(avg("spent")), avgIncidents: +avg("incidents").toFixed(1) });
  }
}
const out = { generatedAt: new Date().toISOString(), engine: "src/engine.js (same file the browser loads)",
  totalRuns: 600, wallMs: Math.round(performance.now() - t0), rows };
writeFileSync(new URL("../evidence.json", import.meta.url), JSON.stringify(out, null, 2));
console.table(rows);
console.log(`600 runs in ${out.wallMs}ms -> evidence.json`);
