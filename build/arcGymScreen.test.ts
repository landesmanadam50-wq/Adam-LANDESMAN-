import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * build/arcGymScreen.test.ts
 *
 * MethodUnify task, Stage 24: source-text regression guard for
 * build/ArcGymScreen.tsx's own new rehearsal section -- no React
 * Native component test renderer exists in this codebase, same
 * convention as every other screen test.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("build/ArcGymScreen.tsx");

test("imports the Stage 23 rehearsal-log module and storage functions, never a second, independently-written logging mechanism", () => {
  assert.match(screen, /import \{ appendArcGymRehearsalLogEntry \} from "\.\.\/data\/storage\.ts";/);
  assert.match(screen, /import \{ createArcGymRehearsalLogEntry \} from "\.\.\/arc\/arcGymRehearsal\.ts";/);
});

test("openRehearsal records a rehearsal-log entry before navigating, fire-and-forget (never blocking/awaiting the navigation itself)", () => {
  const fnIndex = screen.indexOf("function openRehearsal(");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("void appendArcGymRehearsalLogEntry(createArcGymRehearsalLogEntry(category, new Date().toISOString()));"));
  assert.ok(fnBody.includes("router.push(destination);"));
});

test("exactly 4 rehearsal categories, each reusing the SAME shared engine routes the real thing already uses -- never a parallel engine", () => {
  assert.equal((screen.match(/openRehearsal\(/g) ?? []).length, 5, "4 calls inside Pressable onPress handlers + 1 in the function's own signature");
  assert.ok(screen.includes('openRehearsal("emotional_state", "/arc-feel")'));
  assert.ok(screen.includes('openRehearsal("urge", { pathname: "/act-now", params: { mode: "arc_urge_capability" } })'));
  assert.ok(screen.includes('openRehearsal("behavior", "/act-now")'));
  assert.ok(screen.includes('openRehearsal("ability", "/task-library")'));
});

test("the 'ability' rehearsal routes through the task library (MethodUnify Stage 19), never a standalone /act-now call with no taskId -- the ability track is always configured per task identity, never a default", () => {
  const abilityLineIndex = screen.indexOf('openRehearsal("ability"');
  const abilityLine = screen.slice(abilityLineIndex, abilityLineIndex + 60);
  assert.ok(abilityLine.includes('"/task-library"'));
  assert.ok(!abilityLine.includes('"/act-now"'));
});

test("the existing ARC Focus/Decision/Writing/focus-exercise links are untouched by this stage", () => {
  assert.ok(screen.includes('onPress={() => router.push("/arc-gym/arc-focus")}'));
  assert.ok(screen.includes('onPress={() => router.push("/arc-gym/decision")}'));
  assert.ok(screen.includes('onPress={() => router.push("/arc-gym/focus-exercise")}'));
  assert.ok(screen.includes('onPress={() => router.push("/arc-gym/writing")}'));
});
