// Export one bot run as replay.json for the demo video renderer.
import { writeFileSync } from "node:fs";
import { createRun, step, botMove, grade } from "../src/engine.js";
const s = createRun("claim-storm", 42);
const frames = [];
while (!s.done) {
  botMove(s); step(s);
  frames.push({ tick:s.tick, demand:s.demand, capacity:s.capacity, health:+s.health.toFixed(1),
    latencyMs:s.latencyMs, budget:s.budget, score:s.score, dropped:s.dropped,
    replicas:s.replicas, nodeDown:s.nodeDown, cacheHit:+s.cacheHit.toFixed(2),
    bloat:+s.bloat.toFixed(2), slowQueries:s.slowQueries, indexLevel:s.indexLevel,
    log:s.log.slice(0,3) });
}
writeFileSync(new URL("../replay.json", import.meta.url),
  JSON.stringify({ scenario:"Claim Storm", grade:grade(s), score:s.score, frames }, null, 1));
console.log("replay.json", frames.length, "frames, grade", grade(s), "score", s.score);
