// TitanOps simulation engine — pure, deterministic, shared by browser + tests + evidence bot.
// Models a primary/replica database cluster under traffic waves and incidents.
// Every action maps to a real database/DevOps operation (see ACTIONS.lesson).

export const SCENARIOS = {
  "claim-storm": {
    id: "claim-storm", name: "Claim Storm", tag: "Insurance surge",
    story: "A hailstorm just hit three counties. 40,000 policyholders open the claims app in the same hour.",
    base: 900, wave: 650, spikeAt: [38, 82, 124], spikeSize: 1500, budget: 900,
  },
  "harvest-rush": {
    id: "harvest-rush", name: "Harvest Rush", tag: "Ag co-op peak",
    story: "Combines are rolling and every grain elevator is posting tickets, moisture readings and settlements at once.",
    base: 750, wave: 520, spikeAt: [30, 70, 110, 145], spikeSize: 1150, budget: 820,
  },
  "black-friday": {
    id: "black-friday", name: "Black Friday", tag: "Retail checkout",
    story: "Doors open at midnight. Carts, coupons and inventory locks hammer one primary database.",
    base: 1100, wave: 800, spikeAt: [24, 58, 96, 138], spikeSize: 1900, budget: 1050,
  },
};

export const ACTIONS = {
  index:    { id:"index",    name:"Add Index",      cost:120, cooldown:14, icon:"⌗",
    lesson:"A B-tree index turns a full table scan into a lookup. Latency falls, writes pay a small tax." },
  replica:  { id:"replica",  name:"Add Replica",    cost:220, cooldown:22, icon:"⧉",
    lesson:"Read replicas spread SELECT traffic. Writes still land on the primary — replication lag is the price." },
  cache:    { id:"cache",    name:"Warm Cache",     cost:150, cooldown:18, icon:"♨",
    lesson:"A hot cache serves repeat reads from memory. Cold cache after a deploy is a classic self-inflicted outage." },
  vacuum:   { id:"vacuum",   name:"Vacuum / Analyze",cost:60, cooldown:12, icon:"✦",
    lesson:"Dead tuples bloat tables and slow scans. VACUUM reclaims space; ANALYZE refreshes planner statistics." },
  killSlow: { id:"killSlow", name:"Kill Slow Query",cost:40,  cooldown:8,  icon:"✕",
    lesson:"One runaway report query can hold locks and starve checkout. pg_stat_activity finds it; pg_terminate_backend ends it." },
  failover: { id:"failover", name:"Fail Over",      cost:260, cooldown:40, icon:"⇄",
    lesson:"Promote a replica to primary when a node dies. Fencing the old primary prevents split-brain writes." },
};

export const RUN_TICKS = 180; // 90 seconds at 2 ticks/sec

// mulberry32 — small seeded RNG so runs, tests and evidence are reproducible.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRun(scenarioId = "claim-storm", seed = 42) {
  const sc = SCENARIOS[scenarioId] || SCENARIOS["claim-storm"];
  return {
    scenario: sc, seed, rand: rng(seed),
    tick: 0, done: false,
    budget: sc.budget, spent: 0,
    replicas: 1, indexLevel: 0, cacheHit: 0.18, bloat: 0.22,
    slowQueries: 0, nodeDown: false, lagMs: 40,
    demand: sc.base, capacity: 0, latencyMs: 42, errorRate: 0,
    health: 100, served: 0, dropped: 0, score: 0,
    cooldowns: {}, log: [], incidents: 0, actionsTaken: 0,
    history: [],
  };
}

export function capacityOf(s) {
  const replicaBoost = 1 + (s.replicas - 1) * 0.55;
  const indexBoost = 1 + s.indexLevel * 0.28;
  const cacheBoost = 1 + s.cacheHit * 0.9;
  const bloatDrag = 1 - s.bloat * 0.45;
  const slowDrag = 1 - Math.min(0.6, s.slowQueries * 0.18);
  const downDrag = s.nodeDown ? 0.45 : 1;
  return Math.round(1150 * replicaBoost * indexBoost * cacheBoost * bloatDrag * slowDrag * downDrag);
}

export function demandAt(sc, tick, rand) {
  const wave = Math.sin(tick / 16) * sc.wave * 0.55 + (tick / RUN_TICKS) * sc.wave;
  let spike = 0;
  for (const at of sc.spikeAt) {
    const d = tick - at;
    if (d >= 0 && d < 14) spike += sc.spikeSize * Math.exp(-d / 4.5);
  }
  return Math.max(120, Math.round(sc.base + wave + spike + (rand() - 0.5) * 90));
}

const INCIDENTS = [
  { id:"slow",  weight:3, text:"Runaway report query is holding locks", apply:s=>{ s.slowQueries++; } },
  { id:"bloat", weight:2, text:"Dead tuples piling up — table bloat rising", apply:s=>{ s.bloat=Math.min(0.95,s.bloat+0.28); } },
  { id:"cold",  weight:2, text:"Deploy flushed the cache — hit rate collapsed", apply:s=>{ s.cacheHit=Math.max(0.04,s.cacheHit-0.42); } },
  { id:"lag",   weight:2, text:"Replica lag spiking — reads going stale", apply:s=>{ s.lagMs+=420; } },
  { id:"down",  weight:1, text:"PRIMARY NODE DOWN — fail over or bleed traffic", apply:s=>{ s.nodeDown=true; } },
];

export function applyAction(s, actionId) {
  const a = ACTIONS[actionId];
  if (!a || s.done) return { ok:false, reason:"unknown action" };
  if ((s.cooldowns[actionId] || 0) > s.tick) return { ok:false, reason:"cooldown" };
  if (s.budget < a.cost) return { ok:false, reason:"insufficient budget" };
  if (actionId === "failover" && !s.nodeDown) return { ok:false, reason:"no node is down" };
  if (actionId === "killSlow" && s.slowQueries === 0) return { ok:false, reason:"no slow query running" };

  s.budget -= a.cost; s.spent += a.cost; s.actionsTaken++;
  s.cooldowns[actionId] = s.tick + a.cooldown;
  if (actionId === "index") s.indexLevel = Math.min(4, s.indexLevel + 1);
  if (actionId === "replica") { s.replicas = Math.min(5, s.replicas + 1); s.lagMs += 60; }
  if (actionId === "cache") s.cacheHit = Math.min(0.92, s.cacheHit + 0.34);
  if (actionId === "vacuum") s.bloat = Math.max(0.03, s.bloat - 0.4);
  if (actionId === "killSlow") s.slowQueries = Math.max(0, s.slowQueries - 1);
  if (actionId === "failover") { s.nodeDown = false; s.lagMs = 90; s.health = Math.min(100, s.health + 6); }
  s.log.unshift({ tick:s.tick, kind:"action", text:`${a.name} (−$${a.cost})` });
  return { ok:true };
}

export function step(s) {
  if (s.done) return s;
  s.tick++;
  s.demand = demandAt(s.scenario, s.tick, s.rand);
  s.capacity = capacityOf(s);

  // Incident dice: ~4.5% per tick, none in the opening calm.
  if (s.tick > 12 && s.rand() < 0.045) {
    const total = INCIDENTS.reduce((n,i)=>n+i.weight,0);
    let roll = s.rand() * total, inc = INCIDENTS[0];
    for (const i of INCIDENTS) { roll -= i.weight; if (roll <= 0) { inc = i; break; } }
    if (!(inc.id === "down" && s.nodeDown)) {
      inc.apply(s); s.incidents++;
      s.log.unshift({ tick:s.tick, kind:"incident", text:inc.text });
    }
  }

  // Slow drift: bloat creeps, cache cools, lag recovers.
  s.bloat = Math.min(0.95, s.bloat + 0.0016);
  s.cacheHit = Math.max(0.05, s.cacheHit - 0.0011);
  s.lagMs = Math.max(30, s.lagMs - 14);

  const servedNow = Math.min(s.demand, s.capacity);
  const droppedNow = Math.max(0, s.demand - s.capacity);
  s.served += servedNow; s.dropped += droppedNow;
  s.errorRate = s.demand ? droppedNow / s.demand : 0;
  const load = s.demand / Math.max(1, s.capacity);
  s.latencyMs = Math.round(24 + load * load * 95 + s.bloat * 70 + s.slowQueries * 85 + (s.nodeDown ? 260 : 0) + s.lagMs * 0.08);

  if (s.errorRate > 0.18) s.health -= (s.errorRate - 0.18) * 9;
  else if (s.errorRate < 0.03 && !s.nodeDown) s.health = Math.min(100, s.health + 0.22);
  if (s.nodeDown) s.health -= 0.55;
  s.health = Math.max(0, Math.min(100, s.health));

  s.score = Math.max(0, Math.round(s.served / 14 - s.dropped / 9 - s.spent / 6 + s.health * 4));
  s.history.push({ tick:s.tick, demand:s.demand, capacity:s.capacity, latencyMs:s.latencyMs, health:+s.health.toFixed(1) });
  if (s.tick >= RUN_TICKS || s.health <= 0) s.done = true;
  return s;
}

export function grade(s) {
  const uptime = s.served + s.dropped ? s.served / (s.served + s.dropped) : 1;
  if (!s.done) return "—";
  if (s.health <= 0) return "F — cluster down";
  if (uptime >= 0.985 && s.health >= 85) return "S — Titan-grade";
  if (uptime >= 0.96) return "A — production ready";
  if (uptime >= 0.92) return "B — survived the storm";
  if (uptime >= 0.85) return "C — bruised but alive";
  return "D — page the on-call";
}

// Simple operator bot used for evidence: reacts to the loudest signal first.
export function botMove(s) {
  if (s.nodeDown) return applyAction(s, "failover").ok;
  if (s.slowQueries > 0) return applyAction(s, "killSlow").ok;
  if (s.bloat > 0.5) return applyAction(s, "vacuum").ok;
  if (s.cacheHit < 0.35) return applyAction(s, "cache").ok;
  if (s.demand > s.capacity * 0.92 && s.indexLevel < 3) return applyAction(s, "index").ok;
  if (s.demand > s.capacity * 1.02) return applyAction(s, "replica").ok;
  return false;
}

export function runHeadless(scenarioId, seed, useBot) {
  const s = createRun(scenarioId, seed);
  while (!s.done) { if (useBot) botMove(s); step(s); }
  const uptime = s.served / Math.max(1, s.served + s.dropped);
  return { scenario:scenarioId, seed, bot:!!useBot, score:s.score, grade:grade(s),
    uptime:+uptime.toFixed(4), served:s.served, dropped:s.dropped, spent:s.spent,
    health:+s.health.toFixed(1), incidents:s.incidents, actions:s.actionsTaken, ticks:s.tick };
}
