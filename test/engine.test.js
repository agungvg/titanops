import { test } from "node:test";
import assert from "node:assert/strict";
import { createRun, step, applyAction, capacityOf, runHeadless, grade, SCENARIOS } from "../src/engine.js";

test("deterministic: same seed + scenario = identical run", () => {
  const a = runHeadless("claim-storm", 42, true);
  const b = runHeadless("claim-storm", 42, true);
  assert.deepEqual(a, b);
});

test("different seeds diverge", () => {
  const a = runHeadless("claim-storm", 1, true);
  const b = runHeadless("claim-storm", 999, true);
  assert.notEqual(a.served + a.dropped, b.served + b.dropped);
});

test("operator bot beats idle cluster in every scenario", () => {
  for (const id of Object.keys(SCENARIOS)) {
    const bot = runHeadless(id, 42, true);
    const idle = runHeadless(id, 42, false);
    assert.ok(bot.uptime > idle.uptime, `${id}: bot ${bot.uptime} vs idle ${idle.uptime}`);
    assert.ok(bot.score > idle.score, `${id}: bot score ${bot.score} vs idle ${idle.score}`);
  }
});

test("each action moves the metric it claims to move", () => {
  const s = createRun("claim-storm", 7); s.budget = 5000;
  const cap0 = capacityOf(s);
  assert.equal(applyAction(s, "index").ok, true);
  assert.ok(capacityOf(s) > cap0, "index raises capacity");
  assert.equal(applyAction(s, "replica").ok, true);
  assert.equal(s.replicas, 2);
  const hit0 = s.cacheHit;
  assert.equal(applyAction(s, "cache").ok, true);
  assert.ok(s.cacheHit > hit0, "cache warm raises hit rate");
  s.bloat = 0.8;
  assert.equal(applyAction(s, "vacuum").ok, true);
  assert.ok(s.bloat < 0.8, "vacuum cuts bloat");
  s.slowQueries = 2;
  assert.equal(applyAction(s, "killSlow").ok, true);
  assert.equal(s.slowQueries, 1);
  s.nodeDown = true;
  assert.equal(applyAction(s, "failover").ok, true);
  assert.equal(s.nodeDown, false);
});

test("guards: budget, cooldown, failover-without-outage, kill-without-slow-query", () => {
  const s = createRun("claim-storm", 7);
  assert.equal(applyAction(s, "failover").ok, false);
  assert.equal(applyAction(s, "killSlow").ok, false);
  s.budget = 10;
  assert.equal(applyAction(s, "index").ok, false);
  s.budget = 5000;
  assert.equal(applyAction(s, "index").ok, true);
  assert.equal(applyAction(s, "index").ok, false, "cooldown blocks spam");
});

test("run terminates, grades, and accounts every query", () => {
  const s = createRun("harvest-rush", 123);
  let guard = 0;
  while (!s.done && guard++ < 1000) step(s);
  assert.ok(s.done);
  assert.ok(s.tick <= 180);
  assert.ok(s.served > 0 && s.served + s.dropped > 100000);
  assert.match(grade(s), /^[SABCD F]/);
  assert.equal(s.history.length, s.tick);
});

test("node-down bleeds health until failover", () => {
  const s = createRun("claim-storm", 5);
  for (let i = 0; i < 15; i++) step(s);
  s.nodeDown = true;
  const h0 = s.health;
  for (let i = 0; i < 20; i++) step(s);
  assert.ok(s.health < h0, "health falls while primary is down");
});
