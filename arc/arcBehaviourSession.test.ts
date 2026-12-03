import test from "node:test";
import assert from "node:assert/strict";
import {
  completeArcBehaviourSession,
  createArcBehaviourSession,
  migrateLegacyArcBehaviourSession,
  resolveArcBehaviourImageryPrompt,
  setArcBehaviourSessionContextId,
  startArcBehaviourSession,
} from "./arcBehaviourSession.ts";

const NOW = "2026-11-10T12:00:00.000Z";

test("createArcBehaviourSession carries the task's own trigger/reaction text verbatim, with an unset context id and no timestamps yet", () => {
  const session = createArcBehaviourSession("task-1", "כשאני מרגיש צורך לפתוח את הטלפון", "אני ממשיך לקרוא", NOW);
  assert.equal(session.taskId, "task-1");
  assert.equal(session.triggerText, "כשאני מרגיש צורך לפתוח את הטלפון");
  assert.equal(session.reactionText, "אני ממשיך לקרוא");
  assert.equal(session.supportiveExperienceContextId, null);
  assert.equal(session.startedAt, null);
  assert.equal(session.completedAt, null);
  assert.ok(session.id.length > 0);
});

test("setArcBehaviourSessionContextId sets the link and nothing else", () => {
  const session = createArcBehaviourSession("task-1", "trigger", "reaction", NOW);
  const linked = setArcBehaviourSessionContextId(session, "context-1");
  assert.equal(linked.supportiveExperienceContextId, "context-1");
  assert.equal(linked.triggerText, session.triggerText);
});

test("startArcBehaviourSession sets startedAt once and is idempotent on a second call", () => {
  const session = createArcBehaviourSession("task-1", "trigger", "reaction", NOW);
  const started = startArcBehaviourSession(session, NOW);
  assert.equal(started.startedAt, NOW);
  const startedAgain = startArcBehaviourSession(started, "2026-11-10T12:05:00.000Z");
  assert.equal(startedAgain.startedAt, NOW, "a repeated start call must never move startedAt");
});

test("completeArcBehaviourSession sets completedAt once and is idempotent on a second call", () => {
  const session = startArcBehaviourSession(createArcBehaviourSession("task-1", "trigger", "reaction", NOW), NOW);
  const completed = completeArcBehaviourSession(session, "2026-11-10T12:10:00.000Z");
  assert.equal(completed.completedAt, "2026-11-10T12:10:00.000Z");
  const completedAgain = completeArcBehaviourSession(completed, "2026-11-10T12:20:00.000Z");
  assert.equal(completedAgain.completedAt, completed.completedAt, "the second call must never move the completion time");
});

test("resolveArcBehaviourImageryPrompt matches the user's own worked-example phrasing shape", () => {
  const prompt = resolveArcBehaviourImageryPrompt("הטריגר שלי", "הפעולה שלי");
  assert.equal(prompt, "דמיין את עצמך פוגש את הטריגר שלי, ומבצע את הפעולה שלי.");
});

test("migrateLegacyArcBehaviourSession returns null for a blob missing id/taskId/triggerText/reactionText -- never crashes", () => {
  assert.equal(migrateLegacyArcBehaviourSession(null, NOW), null);
  assert.equal(migrateLegacyArcBehaviourSession({}, NOW), null);
  assert.equal(migrateLegacyArcBehaviourSession({ id: "x" }, NOW), null);
  assert.equal(migrateLegacyArcBehaviourSession({ id: "x", taskId: "t" }, NOW), null);
});

test("migrateLegacyArcBehaviourSession backfills missing optional fields to safe defaults for an otherwise-valid blob", () => {
  const migrated = migrateLegacyArcBehaviourSession({ id: "x", taskId: "t", triggerText: "trig", reactionText: "react" }, NOW);
  assert.ok(migrated);
  assert.equal(migrated!.supportiveExperienceContextId, null);
  assert.equal(migrated!.createdAt, NOW);
  assert.equal(migrated!.startedAt, null);
  assert.equal(migrated!.completedAt, null);
});

test("migrateLegacyArcBehaviourSession preserves a fully-populated blob's own fields verbatim", () => {
  const raw = {
    id: "x",
    taskId: "t",
    triggerText: "trig",
    reactionText: "react",
    supportiveExperienceContextId: "ctx-1",
    createdAt: "2026-11-10T11:00:00.000Z",
    startedAt: "2026-11-10T11:05:00.000Z",
    completedAt: "2026-11-10T11:10:00.000Z",
  };
  const migrated = migrateLegacyArcBehaviourSession(raw, NOW);
  assert.deepEqual(migrated, raw);
});
