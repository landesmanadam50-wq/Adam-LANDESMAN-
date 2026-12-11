import test from "node:test";
import assert from "node:assert/strict";

import { createActNowSession } from "./actNowFlow.ts";
import { findPausedActNowSession, removePausedActNowSession, upsertPausedActNowSession } from "./pausedActNowSession.ts";
import type { PausedActNowSession } from "./pausedActNowSession.ts";

const NOW = "2026-01-01T00:00:00.000Z";

function entry(taskId: string, pausedAt = NOW): PausedActNowSession {
  return { taskId, session: createActNowSession(taskId, NOW), pausedAt };
}

test("findPausedActNowSession matches by exact taskId only", () => {
  const all = [entry("t1"), entry("t2")];
  assert.equal(findPausedActNowSession("t1", all)?.taskId, "t1");
  assert.equal(findPausedActNowSession("t3", all), null);
  assert.equal(findPausedActNowSession("t1", []), null);
});

test("upsertPausedActNowSession appends a genuinely new taskId", () => {
  const result = upsertPausedActNowSession([entry("t1")], entry("t2"));
  assert.equal(result.length, 2);
  assert.ok(result.some((e) => e.taskId === "t1"));
  assert.ok(result.some((e) => e.taskId === "t2"));
});

test("upsertPausedActNowSession replaces an existing taskId's entry rather than accumulating a second one", () => {
  const first = entry("t1", "2026-01-01T00:00:00.000Z");
  const second = entry("t1", "2026-01-02T00:00:00.000Z");
  const result = upsertPausedActNowSession([first], second);
  assert.equal(result.length, 1);
  assert.equal(result[0].pausedAt, "2026-01-02T00:00:00.000Z");
});

test("removePausedActNowSession removes only the matching taskId, leaving the rest untouched", () => {
  const all = [entry("t1"), entry("t2")];
  const result = removePausedActNowSession(all, "t1");
  assert.equal(result.length, 1);
  assert.equal(result[0].taskId, "t2");
});

test("removePausedActNowSession is a no-op when the taskId isn't present", () => {
  const all = [entry("t1")];
  const result = removePausedActNowSession(all, "t2");
  assert.equal(result.length, 1);
  assert.equal(result[0].taskId, "t1");
});
