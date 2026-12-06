import test from "node:test";
import assert from "node:assert/strict";

import { createEmptyTask, TIME_PLANNING_TASK_ID } from "./tasks.ts";
import type { Task } from "./tasks.ts";
import { filterTaskIdentityLibrary, resolveTaskIdentityLibrary } from "./taskIdentityLibrary.ts";

function withOverrides(task: Task, overrides: Partial<Task>): Task {
  return { ...task, ...overrides };
}

test("resolveTaskIdentityLibrary returns one entry per distinct taskIdentityId, even when every task happens to be its own identity", () => {
  const a = withOverrides(createEmptyTask("a", "קריאת ספר", "לפתוח ספר", "2026-01-01T09:00:00.000Z"), { updatedAt: "2026-01-01T09:00:00.000Z" });
  const b = withOverrides(createEmptyTask("b", "ריצה", "לנעול נעליים", "2026-01-02T09:00:00.000Z"), { updatedAt: "2026-01-02T09:00:00.000Z" });
  const entries = resolveTaskIdentityLibrary([a, b]);
  assert.equal(entries.length, 2);
  assert.ok(entries.some((entry) => entry.taskIdentityId === "a" && entry.occurrenceCount === 1));
  assert.ok(entries.some((entry) => entry.taskIdentityId === "b" && entry.occurrenceCount === 1));
});

test("resolveTaskIdentityLibrary groups several Task rows sharing the same taskIdentityId into ONE entry, with occurrenceCount reflecting all of them", () => {
  const first = withOverrides(createEmptyTask("occ-1", "קריאת ספר", "לפתוח ספר", "2026-01-01T09:00:00.000Z"), {
    taskIdentityId: "book-identity",
    updatedAt: "2026-01-01T09:00:00.000Z",
  });
  const second = withOverrides(createEmptyTask("occ-2", "קריאת ספר", "לפתוח ספר", "2026-01-08T09:00:00.000Z"), {
    taskIdentityId: "book-identity",
    updatedAt: "2026-01-08T09:00:00.000Z",
  });
  const third = withOverrides(createEmptyTask("occ-3", "קריאת ספר", "לפתוח ספר", "2026-01-08T09:05:00.000Z"), {
    taskIdentityId: "book-identity",
    updatedAt: "2026-01-08T09:05:00.000Z",
  });
  const entries = resolveTaskIdentityLibrary([first, second, third]);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].occurrenceCount, 3);
});

test("the representative is the most recently updated row among the identity's own occurrences", () => {
  const older = withOverrides(createEmptyTask("occ-1", "קריאת ספר (ישן)", "לפתוח ספר", "2026-01-01T09:00:00.000Z"), {
    taskIdentityId: "book-identity",
    updatedAt: "2026-01-01T09:00:00.000Z",
  });
  const newer = withOverrides(createEmptyTask("occ-2", "קריאת ספר (חדש)", "לפתוח ספר", "2026-01-08T09:00:00.000Z"), {
    taskIdentityId: "book-identity",
    updatedAt: "2026-01-08T09:00:00.000Z",
  });
  const entries = resolveTaskIdentityLibrary([older, newer]);
  assert.equal(entries[0].representative.id, "occ-2");
  assert.equal(entries[0].representative.title, "קריאת ספר (חדש)");
});

test("entries are sorted by the representative's own updatedAt, most recent first", () => {
  const a = withOverrides(createEmptyTask("a", "א", "פעולה", "2026-01-01T09:00:00.000Z"), { updatedAt: "2026-01-01T09:00:00.000Z" });
  const b = withOverrides(createEmptyTask("b", "ב", "פעולה", "2026-01-05T09:00:00.000Z"), { updatedAt: "2026-01-05T09:00:00.000Z" });
  const entries = resolveTaskIdentityLibrary([a, b]);
  assert.deepEqual(entries.map((entry) => entry.taskIdentityId), ["b", "a"]);
});

test("archived and completed occurrences still appear in the library -- the whole point is surfacing a task after its only instance was archived/removed, and a currently-scheduled task must still be pickable again for a second simultaneous instance", () => {
  const archived = withOverrides(createEmptyTask("a", "קריאת ספר", "לפתוח ספר", "2026-01-01T09:00:00.000Z"), { status: "archived" });
  const active = withOverrides(createEmptyTask("b", "ריצה", "לנעול נעליים", "2026-01-01T09:00:00.000Z"), { status: "active" });
  const entries = resolveTaskIdentityLibrary([archived, active]);
  assert.equal(entries.length, 2);
});

test("the reserved time-planning task is never shown in the library -- it's a singleton utility task, never a real task identity to re-add", () => {
  const timePlanning = createEmptyTask(TIME_PLANNING_TASK_ID, "תכנון הזמן שלי", "לתכנן את היום", "2026-01-01T09:00:00.000Z");
  const real = createEmptyTask("a", "ריצה", "לנעול נעליים", "2026-01-01T09:00:00.000Z");
  const entries = resolveTaskIdentityLibrary([timePlanning, real]);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].taskIdentityId, "a");
});

test("filterTaskIdentityLibrary matches the representative's own title, case-insensitively, substring", () => {
  const book = createEmptyTask("a", "קריאת ספר מעניין", "לפתוח ספר", "2026-01-01T09:00:00.000Z");
  const run = createEmptyTask("b", "ריצה בוקר", "לנעול נעליים", "2026-01-01T09:00:00.000Z");
  const entries = resolveTaskIdentityLibrary([book, run]);
  const filtered = filterTaskIdentityLibrary(entries, "ספר");
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].taskIdentityId, "a");
});

test("filterTaskIdentityLibrary with a blank query returns every entry unchanged", () => {
  const book = createEmptyTask("a", "קריאת ספר", "לפתוח ספר", "2026-01-01T09:00:00.000Z");
  const entries = resolveTaskIdentityLibrary([book]);
  assert.equal(filterTaskIdentityLibrary(entries, "   ").length, 1);
  assert.equal(filterTaskIdentityLibrary(entries, "").length, 1);
});
