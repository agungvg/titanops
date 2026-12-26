# HackTitan — Devpost submission draft (DO NOT SUBMIT without Lyso tap)

Verified on official page https://hacktitan.devpost.com (fetched 2026-12-26):
- $10,000 in prizes; prize listed as "state farm — $5,000 in cash — 2 winners" (= 2 × $5,000).
- Sponsors: State Farm, Growmark. Host: IWU. Online.
- Submissions 2 Feb 2027 5:00pm CST → 4 Feb 2027 1:00pm CST; winners 4 Feb 2:00pm CST.
- Judging criteria on page: "presentation — good presentation = more points" (only criterion shown).
- GAPS on official page: description is placeholder ("About the challenge challenge Get started"),
  judge listed as "idk", no rules/eligibility text visible in fetched page. Confirm eligibility
  (Indonesia / non-student) + whether pre-built projects are allowed BEFORE submitting — hackathon
  window is only ~44 hours, so a Feb 2-4 build-from-scratch rule would matter. Register = Lyso tap.

## Project name
TitanOps — Keep the Database Alive

## Tagline
90 seconds, one primary database, a traffic storm: spend a real ops budget on indexes, replicas,
cache, vacuum and failover — and learn production DBA levers by keeping the cluster alive.

## What it does
Playable database/DevOps survival game. Three scenarios (Claim Storm insurance surge, Harvest Rush
ag co-op peak, Black Friday checkout). Live cluster visualization with packet flow, demand-vs-capacity
chart, health/budget/latency gauges, incident log (runaway query, bloat, cold cache, replica lag,
primary down), six actions with costs/cooldowns modelled on real operations
(CREATE INDEX CONCURRENTLY, streaming replica, cache warming, VACUUM ANALYZE,
pg_terminate_backend, Patroni-style failover). Score, grade S–F, downloadable score-card PNG,
operator-bot demo mode, optional sound. Guest mode, no signup, phone-playable.

## How we built it
One pure deterministic engine (src/engine.js, seeded RNG, zero dependencies) shared by the browser
game, node --test suite (7/7) and a headless evidence bot. Static HTML/CSS/JS, canvas rendering,
WebAudio synth. Logo/stills/demo video rendered from an actual engine replay.

## Challenges
Making the simulation honest: every action had to move the metric it claims to move, with real
trade-offs (replicas add lag, cold cache after deploy, bloat creep), and difficulty had to be tuned
so an idle cluster dies but a reacting operator survives ~93% — proven over 600 seeded runs, not tuned by feel.

## Accomplishments
600-run evidence table (operated 92.3–93.1% uptime vs idle 62.7–75.4%, idle health 0).
Deterministic replay: same seed + actions = identical run. Playable in 10 seconds, no install.

## What we learned
Beginner-friendly works best when nothing is pretend: naming the production twin of every button
turns a game into a mental model of real on-call work.

## What's next
Multiplayer on-call shifts, real Postgres EXPLAIN-plan mini-games, scenario editor, leaderboard.

## Built with
JavaScript, HTML5 Canvas, Node.js (tests/evidence), Python/Pillow + ffmpeg (assets/video)

## Links (fill at submit time)
- Live demo: https://agungvg.github.io/titanops/
- Repo: https://github.com/agungvg/titanops
- Video: assets/demo.mp4 (13s) — upload to YouTube/Vimeo for Devpost field if required

## Gallery
assets/logo.png · assets/gallery-storm.png · assets/gallery-final.png
