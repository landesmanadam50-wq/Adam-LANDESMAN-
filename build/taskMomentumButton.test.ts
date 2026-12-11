import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Source-text guard: each task row in the flexible day and the fixed week has its own separate momentum button. */
const read = (relative: string) => readFileSync(fileURLToPath(new URL(relative, import.meta.url)), "utf8");
const flexible = read("./FlexibleDailyScreen.tsx");
const weekly = read("./WeeklyRoutineScreen.tsx");
const layout = read("../app/_layout.tsx");
const route = read("../app/tasks/[id]/momentum.tsx");

for (const [name, source, idExpr] of [
  ["flexible day", flexible, "entry.task.id"],
  ["fixed week", weekly, "task.id"],
] as const) {
  test(`${name}: task rows have a separate momentum button opening /tasks/[id]/momentum`, () => {
    assert.ok(source.includes("loadTaskArcBehaviourSettings()"));
    assert.ok(source.includes(`router.push({ pathname: "/tasks/[id]/momentum", params: { id: ${idExpr} } })`));
    assert.ok(source.includes("resolveTaskMomentumButtonLabel(resolveTaskMomentumLevel(taskArcBehaviourSettings,"));
    assert.ok(source.includes("style={styles.momentumButton}"));
  });
}

test("the momentum route is registered and renders TaskMomentumScreen", () => {
  assert.ok(layout.includes('name="tasks/[id]/momentum"'));
  assert.ok(route.includes("<TaskMomentumScreen taskId={id} />"));
});
