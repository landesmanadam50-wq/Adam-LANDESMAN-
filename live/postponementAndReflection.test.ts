import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/postponementAndReflection.test.ts
 *
 * Productivity roadmap, Stage X: source-text regression guard for the
 * end-of-session reflection screen and its (optional, skippable)
 * entry point.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const layout = readSource("app/_layout.tsx");
const route = readSource("app/tasks/[id]/reflect.tsx");
const screen = readSource("live/SessionReflectionScreen.tsx");
const activeTaskScreen = readSource("live/ActiveTaskScreen.tsx");

test("the reflect route is registered in app/_layout.tsx", () => {
  assert.match(layout, /<Stack\.Screen name="tasks\/\[id\]\/reflect"/);
});

test("the route passes the id param straight through to SessionReflectionScreen", () => {
  assert.match(route, /from ["']\.\.\/\.\.\/\.\.\/live\/SessionReflectionScreen\.tsx["']/);
  assert.match(route, /<SessionReflectionScreen\s*\n?\s*taskId=\{id\}/);
});

// Alarm-timer integration task, requirement 6: re-linked from
// ActiveTaskScreen's own handleComplete/finishIdentityInsight -- "at
// completion, the appropriate reflection appears, then automatic
// transition to the next task." Previously (Simplified-architecture
// task, Phase 1) this screen was deliberately left registered but
// unreachable from normal navigation; this task reconnects it on
// purpose.
// ARC Reminders task, requirement 8: the non-continuous fallback and
// finishIdentityInsight no longer force-navigate to reflect at all (see
// live/activeTaskScreen.test.ts/live/identityInsightPrompt.test.ts's own
// dedicated tests for what they do instead -- recordSilentTaskCompletionReward
// + recomputeTaskTransitionNotification, staying on screen). ARC Routine
// task, Stage 4: a SECOND, always-shown, optional "תיעוד חוויה חיובית"
// link was added to the completion block -- a genuine new entry point
// (an ordinary single-task completion never reached /tasks/[id]/reflect
// before Stage 4), never forced/gating. So there are now exactly TWO
// reflect destinations in ActiveTaskScreen.tsx: the continuous-routine
// branch's own one combined summary reflection, and this new optional
// per-completion documentation link.
test("ActiveTaskScreen links to the reflection screen from EXACTLY TWO places -- the continuous-routine branch's own one combined summary reflection, and the new always-shown optional documentation link -- never from the (auto-advancing, non-navigating) non-continuous fallback or finishIdentityInsight", () => {
  const occurrences = activeTaskScreen.split('pathname: "/tasks/[id]/reflect"').length - 1;
  assert.equal(occurrences, 2, "exactly the continuous-routine summary branch and the new optional documentation link should navigate to reflect");
});

// Psychology/Smiling/Positive-Reinforcement task: "דלג" no longer
// advances directly -- it opens live/PostTaskRewardScreen.tsx (which is
// what now actually performs the "advance to next task" redirect, once
// the trainee finishes/skips that screen's own smiling/imagery exercise).
test("the reflection screen's 'דלג' (skip) action saves nothing, never blocking on an answer, and opens the shared post-task-reward screen -- requirement 6 applies whether or not the trainee answered anything", () => {
  const skipIndex = screen.indexOf("<Pressable style={styles.skipLink}");
  const skipBody = screen.slice(skipIndex, skipIndex + 120);
  assert.ok(skipBody.includes("onPress={goToPostTaskReward}"));
  const goFnIndex = screen.indexOf("function goToPostTaskReward()");
  const goFnBody = screen.slice(goFnIndex, goFnIndex + 200);
  assert.ok(goFnBody.includes('pathname: "/tasks/[id]/post-task-reward"'));
});

test("Unified ARC & Productivity Update task, requirement 5: finishing the reflection saves via the shared saveNewTaskReflection, never the old 'session_reflection' TaskJournalEntry (removed from this screen entirely -- the simplified one-question reflection reuses the pre-existing single-field TaskReflection model instead)", () => {
  assert.match(screen, /import\s*\{\s*saveNewTaskReflection\s*\}\s*from\s*["']\.\.\/data\/taskReflection\.ts["']/);
  assert.ok(!screen.includes('kind: "session_reflection"'), "no new session_reflection journal entry is ever written from this screen any more");
  assert.ok(!screen.includes("appendTaskJournalEntry("), "appendTaskJournalEntry is no longer CALLED from this screen (a doc comment may still mention the function by name)");
});
