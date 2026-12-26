# TitanOps — Keep the Database Alive

![TitanOps logo](assets/logo.png)

**90 seconds. One primary database. A traffic storm that does not care about your feelings.**

TitanOps is a playable database/DevOps survival game built for **HackTitan** (IWU on Devpost,
2–4 Feb 2027 · Databases & DevOps · $10,000 in prizes — $5,000 cash × 2 winners).
You are the on-call operator. Spend a real ops budget on the same levers a production DBA pulls —
indexes, read replicas, cache warming, vacuum, killing slow queries, failover — while demand waves
and incidents (runaway queries, table bloat, cold cache, replica lag, a dead primary) try to flatline
your cluster. Beginner-friendly, but nothing is pretend: every button is modelled on the production
operation it names, trade-offs included.

![Claim Storm mid-run](assets/gallery-storm.png)

## Play

Open the live site (link in the repo description) or serve locally — no build step, no signup:

```bash
npm run serve   # http://localhost:4173
```

Pick a scenario — **Claim Storm** (insurance surge), **Harvest Rush** (ag co-op peak),
**Black Friday** (retail checkout) — hit *Start the storm*, and react. Or press
*Watch the operator bot* and study how it spends.

## Evidence, not vibes

The browser, the tests and the evidence bot all load the **same** pure engine file
(`src/engine.js`, seeded RNG, zero dependencies). 100 seeds × 3 scenarios, operated vs abandoned:

| Scenario | Uptime operated | Uptime idle | Score operated | Score idle | Idle health |
|---|---|---|---|---|---|
| Claim Storm | 92.6% | 71.2% | 13,537 | 2,575 | 0/100 |
| Harvest Rush | 93.1% | 75.4% | 11,593 | 3,412 | 0.9/100 |
| Black Friday | 92.3% | 62.7% | 17,141 | 921 | 0/100 |

Left alone, the cluster dies in every scenario. Operated, it survives ~93% of queries.
Reproduce: `npm run evidence` (600 runs, writes `evidence.json`).

## Verify

```bash
npm test            # 7 engine tests: determinism, bot > idle, per-action effects, guards
npm run evidence    # 600 headless runs -> evidence.json
node scripts/replay.js && python3 scripts/make_assets.py   # logo, stills, demo.mp4 from a real run
```

## How it works

- `src/engine.js` — deterministic simulation: demand waves + spikes, capacity model
  (replicas × index × cache × bloat × slow-query drag × node-down), incident dice, scoring, grades.
- `index.html` — playable hero: animated cluster with live packet flow, demand-vs-capacity chart,
  gauges, incident log, action deck with cooldowns, score card PNG download, optional synth sound.
- Same seed + same actions = identical run, so scores are comparable and bugs are reproducible.

## Honest limits

The capacity/latency model is a teaching model, not a benchmark of any real database.
Scenario stories are fictional composites; TitanOps is not affiliated with HackTitan's sponsors.
Demo video/stills are rendered from an actual engine replay (seed 42, grade S) — see `replay.json`.

MIT licensed.
