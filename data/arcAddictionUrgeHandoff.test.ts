import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * data/arcAddictionUrgeHandoff.test.ts
 *
 * Part E, Stage 28: source-text regression guard for the single
 * AsyncStorage slot bridging a completed/skipped ARC Urge sub-exercise
 * back to live/ArcAddictionSessionScreen.tsx -- mirrors
 * data/storage.ts's own loadActNowSmallActionTimerRun/saveX/clearX
 * template exactly (confirmed by data/storage.test.ts's own matching
 * tests for NeedAnsweringActionTimerRun).
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

function sliceFunctionBody(source: string, signature: string, maxLength: number): string {
  const index = source.indexOf(signature);
  if (index === -1) throw new Error(`signature not found: ${signature}`);
  return source.slice(index, index + maxLength);
}

const module_ = readSource("data/arcAddictionUrgeHandoff.ts");

test("AddictionUrgeHandoff has its own dedicated single-slot storage key, load/save/clear exports, and a reaction field that's acceptance-track-only (always null for capability)", () => {
  assert.match(module_, /const ARC_ADDICTION_URGE_HANDOFF_KEY = "archi\.arcAddictionUrgeHandoff\.v1";/);
  assert.match(module_, /export async function loadArcAddictionUrgeHandoff\(\): Promise<AddictionUrgeHandoff \| null>/);
  assert.match(module_, /export async function saveArcAddictionUrgeHandoff\(handoff: AddictionUrgeHandoff\): Promise<void>/);
  assert.match(module_, /export async function clearArcAddictionUrgeHandoff\(\): Promise<void>/);
  assert.match(module_, /kind: "capability" \| "acceptance";/);
  assert.match(module_, /skipped: boolean;/);
  assert.match(module_, /reaction: string \| null;/);
  assert.match(module_, /completedAt: string;/);
});

test("loadArcAddictionUrgeHandoff returns null when nothing has ever been saved, never throwing on invalid JSON -- same resilience discipline as every other single-slot loader in this codebase", () => {
  const fnBody = sliceFunctionBody(module_, "export async function loadArcAddictionUrgeHandoff(): Promise<AddictionUrgeHandoff | null> {", 600);
  assert.ok(fnBody.includes("const raw = await AsyncStorage.getItem(ARC_ADDICTION_URGE_HANDOFF_KEY);"));
  assert.ok(fnBody.includes("if (!raw) return null;"));
  assert.ok(fnBody.includes("return JSON.parse(raw) as AddictionUrgeHandoff;"));
  assert.ok(fnBody.includes("console.warn("), "a parse failure must warn and return null rather than crash");
});

test("saveArcAddictionUrgeHandoff is a plain single-object write, and clearArcAddictionUrgeHandoff removes the key entirely", () => {
  const saveBody = sliceFunctionBody(module_, "export async function saveArcAddictionUrgeHandoff(handoff: AddictionUrgeHandoff): Promise<void> {", 200);
  assert.ok(saveBody.includes("await AsyncStorage.setItem(ARC_ADDICTION_URGE_HANDOFF_KEY, JSON.stringify(handoff));"));
  const clearBody = sliceFunctionBody(module_, "export async function clearArcAddictionUrgeHandoff(): Promise<void> {", 150);
  assert.ok(clearBody.includes("await AsyncStorage.removeItem(ARC_ADDICTION_URGE_HANDOFF_KEY);"));
});

// --- Part E, Stage 28: the two new thin routes ---

const urgeCapabilityRoute = readSource("app/arc-addiction/urge-capability.tsx");
const urgeAcceptanceRoute = readSource("app/arc-addiction/urge-acceptance.tsx");
const layout = readSource("app/_layout.tsx");

test("app/arc-addiction/urge-capability.tsx reuses ActNowFlowScreen (mode arc_urge_capability, returnTo arc_addiction), reading the taskPhase param it's pushed with (defaulting to between_tasks) and (EntryUpgrade task) the skipCompetingUrgeGate param (defaulting to false)", () => {
  assert.match(urgeCapabilityRoute, /import ActNowFlowScreen from "\.\.\/\.\.\/live\/ActNowFlowScreen\.tsx";/);
  assert.ok(urgeCapabilityRoute.includes('mode="arc_urge_capability"'));
  assert.ok(urgeCapabilityRoute.includes('returnTo="arc_addiction"'));
  assert.ok(urgeCapabilityRoute.includes('taskPhase={taskPhase ?? "between_tasks"}'));
  assert.ok(urgeCapabilityRoute.includes('skipCompetingUrgeGate={skipCompetingUrgeGate === "true"}'));
});

test("app/arc-addiction/urge-acceptance.tsx reuses ActNowFlowScreen (mode arc_urge_acceptance, returnTo arc_addiction) with no params -- this track is never task-scoped", () => {
  assert.match(urgeAcceptanceRoute, /import ActNowFlowScreen from "\.\.\/\.\.\/live\/ActNowFlowScreen\.tsx";/);
  assert.match(urgeAcceptanceRoute, /mode="arc_urge_acceptance" returnTo="arc_addiction"/);
  assert.ok(!urgeAcceptanceRoute.includes("useLocalSearchParams"), "no params to read -- unlike urge-capability.tsx's own taskPhase");
});

test("both new routes are registered in the root Stack, same convention as every other ARC Addiction route", () => {
  assert.ok(layout.includes('<Stack.Screen name="arc-addiction/urge-capability"'));
  assert.ok(layout.includes('<Stack.Screen name="arc-addiction/urge-acceptance"'));
});
