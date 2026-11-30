/**
 * live/arcFeelActTraining.test.ts
 *
 * ARC Feel / ARC Act progressive training task: source-text regression
 * guard for the new live/ArcFeelTrainingScreen.tsx/live/ArcActTrainingScreen.tsx
 * screens, their route registration, and live/NewArcLiveScreen.tsx's own
 * returnToTask() redirect into them -- same convention as every other
 * screen-level test in this codebase (build/arcGymScreens.test.ts,
 * live/miniArcEntry.test.ts): these files depend on expo-router/
 * AsyncStorage/React Native and are not executed directly with
 * `node --test`.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

function readSource(relativePath: string): string {
  return readFileSync(fileURLToPath(new URL(`../${relativePath}`, import.meta.url)), "utf8");
}

const liveScreen = readSource("live/NewArcLiveScreen.tsx");
const feelScreen = readSource("live/ArcFeelTrainingScreen.tsx");
const actScreen = readSource("live/ArcActTrainingScreen.tsx");
const feelRoute = readSource("app/arc-emotion/feel-training/[trackId].tsx");
const actRoute = readSource("app/arc-motivation/act-training/[trackId].tsx");
const layout = readSource("app/_layout.tsx");

// --- returnToTask()'s own redirect into the training screens ---

function returnToTaskBody(): string {
  const index = liveScreen.indexOf("async function returnToTask(autoStart: boolean)");
  return liveScreen.slice(index, index + 13000);
}

test("returnToTask redirects into ArcFeelTrainingScreen only when the session's own EmotionTrack actually has a supportive posture defined, never unconditionally", () => {
  const body = returnToTaskBody();
  assert.ok(body.includes("if (session?.emotionTrackId) {"));
  const branchIndex = body.indexOf("if (session?.emotionTrackId) {");
  const branchBody = body.slice(branchIndex, branchIndex + 700);
  assert.ok(branchBody.includes("emotionTrack.supportiveOpeningRegions.length > 0"));
  assert.ok(branchBody.includes('pathname: "/arc-emotion/feel-training/[trackId]"'));
});

test("returnToTask redirects into ArcActTrainingScreen only when the session's own MotivationTrack actually has a trained action defined, never unconditionally", () => {
  const body = returnToTaskBody();
  assert.ok(body.includes("if (session?.motivationTrackId) {"));
  const branchIndex = body.indexOf("if (session?.motivationTrackId) {");
  const branchBody = body.slice(branchIndex, branchIndex + 500);
  assert.ok(branchBody.includes("motivationTrack.actActionText.trim().length > 0"));
  assert.ok(branchBody.includes('pathname: "/arc-motivation/act-training/[trackId]"'));
});

test("the new training redirects are checked AFTER every ARC-GYM/Memory/Focus/Perspective/Saving branch (none of those change) and BEFORE returnToReplan/morningFlowCheckIn/standalone -- a dual-tagged (ARC GYM + track) session's existing ARC GYM behavior always wins, unchanged", () => {
  const body = returnToTaskBody();
  const gymIndex = body.indexOf("if (session?.arcGymSituationId) {");
  const savingIndex = body.indexOf("if (session?.arcSavingBodyOptionId");
  const emotionTrainingIndex = body.indexOf("if (session?.emotionTrackId) {");
  const motivationTrainingIndex = body.indexOf("if (session?.motivationTrackId) {");
  const replanIndex = body.indexOf("if (returnToReplan) {");
  assert.ok(gymIndex !== -1 && gymIndex < savingIndex);
  assert.ok(savingIndex < emotionTrainingIndex);
  assert.ok(emotionTrainingIndex < motivationTrainingIndex);
  assert.ok(motivationTrainingIndex < replanIndex);
});

// --- route registration ---

test("app/_layout.tsx registers both new training routes", () => {
  assert.match(layout, /<Stack\.Screen name="arc-emotion\/feel-training\/\[trackId\]"/);
  assert.match(layout, /<Stack\.Screen name="arc-motivation\/act-training\/\[trackId\]"/);
});

test("both route files render their matching screen component with no extra logic", () => {
  assert.ok(feelRoute.includes("import ArcFeelTrainingScreen from"));
  assert.ok(feelRoute.includes("<ArcFeelTrainingScreen />"));
  assert.ok(actRoute.includes("import ArcActTrainingScreen from"));
  assert.ok(actRoute.includes("<ArcActTrainingScreen />"));
});

// --- ArcFeelTrainingScreen's own behavior ---

test("ArcFeelTrainingScreen never forces holding the posture or performing the supportive action -- both the hold and action steps always offer an explicit skip", () => {
  assert.ok(feelScreen.includes('<Text style={styles.linkButtonText}>דילוג על שלב זה</Text>'));
  assert.ok(feelScreen.includes("דילוג -- אין צורך בפעולה הזו כרגע"));
});

test("ArcFeelTrainingScreen only advances feelHoldCurrentDurationSeconds via the shared computeNextDurationTarget rule, and persists the updated track via upsertEmotionTrack -- never a second, hand-rolled progression formula", () => {
  assert.ok(feelScreen.includes("computeNextDurationTarget(track_.feelHoldCurrentDurationSeconds, track_.feelHoldProgression, completedInFull)"));
  assert.ok(feelScreen.includes("await upsertEmotionTrack(updated)"));
});

test("ArcFeelTrainingScreen's hold timer is built on arc/taskTimer.ts's own pause-free math under its own dedicated ArcFeelHoldTimerRun slot -- never TASK_TIMER_RUN_KEY, never InternalActionTimerRun", () => {
  assert.ok(feelScreen.includes("createTaskTimerRun("));
  assert.ok(feelScreen.includes("getTaskTimerStatus("));
  assert.ok(feelScreen.includes("saveArcFeelHoldTimerRun"));
  assert.ok(feelScreen.includes("clearArcFeelHoldTimerRun"));
  assert.ok(!feelScreen.includes("saveTaskTimerRun") && !feelScreen.includes("saveInternalActionTimerRun"));
});

test("ArcFeelTrainingScreen reuses arc/postActionCompletion.ts's own gratitude stage copy unchanged, never inventing new gratitude wording", () => {
  assert.ok(feelScreen.includes('getPostActionCompletionCopy("gratitude", completion, null)'));
});

// --- ArcActTrainingScreen's own behavior ---

test("ArcActTrainingScreen only advances actCurrentDurationSeconds via the shared computeNextDurationTarget rule, and persists the updated track via upsertMotivationTrack", () => {
  assert.ok(actScreen.includes("computeNextDurationTarget(track_.actCurrentDurationSeconds, track_.actProgression, completedInFull)"));
  assert.ok(actScreen.includes("await upsertMotivationTrack(updated)"));
});

test("ArcActTrainingScreen's action timer is built on arc/taskTimer.ts's own math under its own dedicated ArcActTimerRun slot", () => {
  assert.ok(actScreen.includes("createTaskTimerRun("));
  assert.ok(actScreen.includes("saveArcActTimerRun"));
  assert.ok(actScreen.includes("clearArcActTimerRun"));
});

test("ArcActTrainingScreen's post-gratitude step offers all 3 required choices (another ARC exercise / a break / continue the task), and the 'continue the task' choice checks the existing main TaskTimerRun slot before deciding whether to offer resuming another active task or starting this one fresh -- never silently clobbering it", () => {
  assert.ok(actScreen.includes('<Text style={styles.buttonText}>תרגיל ARC נוסף</Text>'));
  assert.ok(actScreen.includes('<Text style={styles.buttonText}>לצאת להפסקה</Text>'));
  assert.ok(actScreen.includes("loadTaskTimerRun()"));
  assert.ok(actScreen.includes("activeTaskRun.taskId !== taskId"), "must distinguish an active run for a DIFFERENT task from one for this same task");
  assert.ok(actScreen.includes('להמשיך את הטיימר הפעיל (משימה אחרת)'));
  assert.ok(actScreen.includes('להתחיל טיימר חדש למשימה הזו'));
});
