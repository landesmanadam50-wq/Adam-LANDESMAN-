/**
 * data/arcFeelActTimerStorage.test.ts
 *
 * ARC Feel / ARC Act progressive training task: source-text regression
 * guard for the two new single-slot TaskTimerRun stores added to
 * data/storage.ts (loadArcFeelHoldTimerRun/loadArcActTimerRun and
 * friends) -- same convention as every other data/*.ts storage module
 * (data/emotionTrackStorage.test.ts, data/arcAddictionStorage.test.ts),
 * since data/storage.ts depends on the native AsyncStorage module and
 * isn't executed directly with `node --test`.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const storage = readFileSync(fileURLToPath(new URL("./storage.ts", import.meta.url)), "utf8");

test("ArcFeelHoldTimerRun and ArcActTimerRun each get their own versioned, isolated key -- never TASK_TIMER_RUN_KEY, never INTERNAL_ACTION_TIMER_RUN_KEY, never each other's", () => {
  assert.match(storage, /const ARC_FEEL_HOLD_TIMER_RUN_KEY = "archi\.arcFeelHoldTimerRun\.v1";/);
  assert.match(storage, /const ARC_ACT_TIMER_RUN_KEY = "archi\.arcActTimerRun\.v1";/);
});

test("both stores expose the full load/save/clear trio, reusing TaskTimerRun's own shape (never a duplicated timer type)", () => {
  for (const name of ["ArcFeelHoldTimerRun", "ArcActTimerRun"]) {
    assert.ok(storage.includes(`export async function load${name}(): Promise<TaskTimerRun | null>`));
    assert.ok(storage.includes(`export async function save${name}(run: TaskTimerRun): Promise<void>`));
    assert.ok(storage.includes(`export async function clear${name}(): Promise<void>`));
  }
});

test("neither store's load ever throws on bad/missing JSON -- same defensive null-on-absence contract as loadInternalActionTimerRun", () => {
  const feelLoadIndex = storage.indexOf("export async function loadArcFeelHoldTimerRun(");
  const feelLoadBody = storage.slice(feelLoadIndex, storage.indexOf("\n}", feelLoadIndex));
  assert.ok(feelLoadBody.includes("return raw ? (JSON.parse(raw) as TaskTimerRun) : null;"));
  const actLoadIndex = storage.indexOf("export async function loadArcActTimerRun(");
  const actLoadBody = storage.slice(actLoadIndex, storage.indexOf("\n}", actLoadIndex));
  assert.ok(actLoadBody.includes("return raw ? (JSON.parse(raw) as TaskTimerRun) : null;"));
});
