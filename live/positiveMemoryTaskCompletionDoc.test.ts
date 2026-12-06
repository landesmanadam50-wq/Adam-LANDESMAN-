import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/positiveMemoryTaskCompletionDoc.test.ts
 *
 * Positive Memory, Success Recall & Quick Capture task, sections
 * 10-12, reworked by the ARC Routine task, section 3 / Stage 2:
 * source-text regression guard for live/SessionReflectionScreen.tsx's
 * always-visible, independently-optional "document a positive
 * experience" block -- no React Native component test renderer
 * exists in this codebase, same convention as every other screen
 * test.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/SessionReflectionScreen.tsx");

test("the documentation block is always visible -- no up-front choice/gate to pass through first", () => {
  assert.ok(screen.includes(">תיעוד חוויה חיובית (רשות)<"));
  assert.ok(!screen.includes("successDocChoice"), "the old undecided/documenting/skipped gate must be fully removed");
  const favoriteQuestionIndex = screen.indexOf("לאיזה חלק מהמשימה הכי התחברתי?");
  assert.ok(favoriteQuestionIndex !== -1, "the existing favoritePartText question must still render unconditionally");
});

test("exactly 3 independently-optional sections render: moments, emotions (via the shared multi-select), and outcome", () => {
  assert.ok(screen.includes(">רגעים חיוביים<"));
  assert.ok(screen.includes(">תחושות חיוביות<"));
  assert.ok(screen.includes(">תוצאות הפעולה<"));
  assert.ok(screen.includes("<PositiveFeelingMultiSelect selectedFeelings={feelings} onChange={setFeelings} options={feelingOptions} />"));
});

test("addMoment trims the typed text, never appends a blank entry, and clears the input afterward", () => {
  const fnIndex = screen.indexOf("function addMoment() {");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("const trimmed = momentDraft.trim();"));
  assert.ok(fnBody.includes("if (!trimmed) return;"));
  assert.ok(fnBody.includes("setMoments((prev) => [...prev, trimmed]);"));
  assert.ok(fnBody.includes('setMomentDraft("");'));
});

test("removeMoment removes exactly the one entry at the given index, by index, never by value (so a duplicate moment is still removable individually)", () => {
  const fnIndex = screen.indexOf("function removeMoment(index: number) {");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("setMoments((prev) => prev.filter((_, i) => i !== index));"));
});

test("saveDocumentation is a true partial save: a no-op when all 3 fields are empty, and never requires any single one of them", () => {
  const fnIndex = screen.indexOf("async function saveDocumentation() {");
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("if (savingDocumentationRef.current || documentationSaved) return;"));
  assert.ok(fnBody.includes("if (moments.length === 0 && feelings.length === 0 && !trimmedOutcome) return;"), "must never create an empty PositiveMemory record");
  assert.ok(fnBody.includes("savingDocumentationRef.current = true;"), "guarded against a double-tap/re-entry, same convention as finish()");
});

test("saveDocumentation maps outcomeText onto the existing successDescription field (never a new/duplicate field), attaches every selected feeling, every moment, and the taskId", () => {
  const fnIndex = screen.indexOf("async function saveDocumentation() {");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("updatePositiveMemory(memory, { successDescription: trimmedOutcome || null, taskId }, now);"));
  assert.ok(fnBody.includes("setPositiveMemoryFeelings(memory, feelings, now);"));
  assert.ok(fnBody.includes("setPositiveMemoryMoments(memory, moments, now);"));
  assert.ok(fnBody.includes("await upsertPositiveMemoryEntry(memory);"));
  assert.ok(fnBody.includes("setDocumentationSaved(true);"));
});

test("the old lastEncodingFeeling-seeded feeling field, its opt-out checkbox, and loadLastEncodingFeelingForTask are all retired from this screen", () => {
  assert.ok(!screen.includes("lastEncodingFeeling"));
  assert.ok(!screen.includes("successFeelingNotExperienced"));
  assert.ok(!screen.includes("loadLastEncodingFeelingForTask"));
});

test("the old draft-on-exit escape hatch (createPositiveMemoryDraft/upsertPositiveMemoryDraftEntry) is gone from this screen -- the new design has no separate 'exit as draft' action", () => {
  assert.ok(!screen.includes("createPositiveMemoryDraft"));
  assert.ok(!screen.includes("upsertPositiveMemoryDraftEntry"));
});

test("getTask is still loaded on every focus, via the same useFocusEffect", () => {
  const effectIndex = screen.indexOf("useFocusEffect(\n    useCallback(() => {");
  const effectBody = screen.slice(effectIndex, effectIndex + 700);
  assert.ok(effectBody.includes("getTask(taskId).then((loadedTask) => {"));
  assert.ok(effectBody.includes("setTask(loadedTask);"));
});

test("the existing finish()/goToPostTaskReward()/favoritePartText question and their own saveNewTaskReflection call are completely untouched", () => {
  assert.ok(screen.includes("async function finish() {"));
  assert.ok(screen.includes("await saveNewTaskReflection(taskId, favoritePartText, new Date());"));
  assert.ok(screen.includes("function goToPostTaskReward() {"));
  assert.ok(screen.includes('<Pressable style={styles.primaryButton} onPress={finish}>'));
  assert.ok(screen.includes('<Pressable style={styles.skipLink} onPress={goToPostTaskReward}>'));
});

/**
 * ARC Enjoy task, section 2: a 4th always-visible, independently-
 * optional section -- a reusable TaskEnjoyableAction (its own
 * duration/like/usage), distinct from the PositiveMemory block above
 * and from the single favoritePartText question below -- plus a
 * top-level task-level like, independent of saveDocumentation()'s own
 * all-blank no-op rule. Same source-text regression convention as
 * every test above (no React Native component test renderer exists in
 * this codebase).
 */
test("the enjoyable-action section renders between the PositiveMemory block and the single reflection question, always visible, no gate", () => {
  const enjoyableQuestionIndex = screen.indexOf(">מה היה החלק שהכי נהנית ממנו במשימה?<");
  // The RENDERED occurrence, wrapped in its <Text> tags -- this exact
  // question text also appears earlier in the file's own doc comment
  // (explaining the single reflection question), so a bare indexOf
  // would find that unrelated, earlier occurrence instead.
  const favoriteQuestionIndex = screen.indexOf(">לאיזה חלק מהמשימה הכי התחברתי?<");
  const successDocIndex = screen.indexOf(">תיעוד חוויה חיובית (רשות)<");
  assert.ok(enjoyableQuestionIndex !== -1);
  assert.ok(successDocIndex !== -1 && successDocIndex < enjoyableQuestionIndex, "must render AFTER the PositiveMemory documentation block");
  assert.ok(enjoyableQuestionIndex < favoriteQuestionIndex, "must render BEFORE the single reflection question");
});

test("handleSaveNewEnjoyableAction calls saveNewEnjoyableAction, appends the result to local state, and resets the draft fields -- a no-op (created === null) changes nothing", () => {
  const fnIndex = screen.indexOf("async function handleSaveNewEnjoyableAction() {");
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("const created = await saveNewEnjoyableAction(task?.taskIdentityId ?? taskId, newActionText, newActionMinutes);"));
  assert.ok(fnBody.includes("if (!created) return;"));
  assert.ok(fnBody.includes("setEnjoyableActions((prev) => [...prev, created]);"));
  assert.ok(fnBody.includes('setNewActionText("");'));
  assert.ok(fnBody.includes("setNewActionMinutes(ADJUSTABLE_TIMER_DEFAULT_MINUTES);"));
});

test("handleSaveEditedEnjoyableAction persists via editEnjoyableAction and updates exactly the matching entry in local state, by id", () => {
  const fnIndex = screen.indexOf("async function handleSaveEditedEnjoyableAction() {");
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("if (!editingActionId) return;"));
  assert.ok(fnBody.includes("if (!trimmed) return;"), "never saves a blank edited text");
  assert.ok(fnBody.includes("await editEnjoyableAction(editingActionId, editActionText, editActionMinutes);"));
  assert.ok(fnBody.includes("action.id === editingActionId ?"));
});

test("handleToggleEnjoyableActionLiked flips exactly the tapped action's own liked flag, persisted via toggleEnjoyableActionLiked", () => {
  const fnIndex = screen.indexOf("async function handleToggleEnjoyableActionLiked(action: TaskEnjoyableAction) {");
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("const nextLiked = !action.liked;"));
  assert.ok(fnBody.includes("await toggleEnjoyableActionLiked(action.id, nextLiked);"));
});

test("handleDeleteEnjoyableAction persists via deleteEnjoyableAction and removes exactly that entry from local state", () => {
  const fnIndex = screen.indexOf("async function handleDeleteEnjoyableAction(id: string) {");
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("await deleteEnjoyableAction(id);"));
  assert.ok(fnBody.includes("prev.filter((action) => action.id !== id)"));
});

test("the top-level task-like toggle goes through the shared arc/arcEnjoyPreferences.ts module (category \"task\"), completely independent of saveDocumentation()'s own all-blank no-op rule", () => {
  const fnIndex = screen.indexOf("async function handleToggleTaskLiked() {");
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes('toggleLike(arcEnjoyPrefs, "task", taskId, nextLiked, new Date().toISOString());'));
  assert.ok(fnBody.includes("await saveArcEnjoyPreferences(updated);"));
  // This toggle's own render button must sit outside/above the successDocBlock, never inside it (never gated by its fields).
  const taskLikeButtonIndex = screen.indexOf("styles.taskLikeButton");
  const successDocBlockIndex = screen.indexOf("styles.successDocBlock");
  assert.ok(taskLikeButtonIndex !== -1 && taskLikeButtonIndex < successDocBlockIndex);
});

test("every per-task side-table (enjoyable actions + preferences) is loaded in the SAME useFocusEffect as getTask, never a second effect", () => {
  const effectIndex = screen.indexOf("useFocusEffect(\n    useCallback(() => {");
  const effectBody = screen.slice(effectIndex, effectIndex + 800);
  assert.ok(effectBody.includes("getTask(taskId).then((loadedTask) => {"));
  assert.ok(effectBody.includes("setTask(loadedTask);"));
  // Persistent Task Identity task: the enjoyable-actions list is keyed
  // by the task's own resolved taskIdentityId (never the raw taskId
  // prop), resolved from the SAME getTask lookup this effect already
  // does -- never a second, independent task fetch.
  assert.ok(effectBody.includes("listEnjoyableActionsForTask(loadedTask?.taskIdentityId ?? taskId).then(setEnjoyableActions);"));
  assert.ok(effectBody.includes("loadArcEnjoyPreferences().then(setArcEnjoyPrefs);"));
});

test("live/components/TimerDurationStepper.tsx is NOT imported into this screen -- a local DurationStepperRow is used instead, since the shared component's contract bakes in a start button this screen must not show", () => {
  assert.ok(!screen.includes('from "./components/TimerDurationStepper.tsx"'));
  assert.ok(screen.includes("function DurationStepperRow("));
});
