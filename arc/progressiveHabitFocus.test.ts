import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canAddNewPrimaryHabit,
  createDefaultProgressiveHabitFocusState,
  isHabitUnlockedOrActive,
  isSameHabitRef,
  recordPrimaryHabitSuccess,
  setActivePrimaryHabit,
  type ProgressiveHabitRef,
} from "./progressiveHabitFocus.ts";

const TASK_HABIT: ProgressiveHabitRef = { kind: "task", id: "identity-1" };
const FEELING_HABIT: ProgressiveHabitRef = { kind: "feeling", id: "calm" };

test("createDefaultProgressiveHabitFocusState starts empty, nothing active, adding allowed", () => {
  const state = createDefaultProgressiveHabitFocusState();
  assert.deepEqual(state.unlockedHabits, []);
  assert.equal(state.activePrimaryHabit, null);
  assert.equal(state.activeHabitSuccessGoal, null);
  assert.equal(state.activeHabitSuccessCount, 0);
  assert.equal(canAddNewPrimaryHabit(state), true);
});

test("isSameHabitRef compares by kind+id, treats null as only equal to null", () => {
  assert.equal(isSameHabitRef(TASK_HABIT, { kind: "task", id: "identity-1" }), true);
  assert.equal(isSameHabitRef(TASK_HABIT, { kind: "feeling", id: "identity-1" }), false);
  assert.equal(isSameHabitRef(TASK_HABIT, FEELING_HABIT), false);
  assert.equal(isSameHabitRef(null, null), true);
  assert.equal(isSameHabitRef(TASK_HABIT, null), false);
  assert.equal(isSameHabitRef(null, TASK_HABIT), false);
});

test("setActivePrimaryHabit starts a new progressive focus, resetting its count to 0", () => {
  const state = createDefaultProgressiveHabitFocusState();
  const next = setActivePrimaryHabit(state, TASK_HABIT, 3);
  assert.deepEqual(next.activePrimaryHabit, TASK_HABIT);
  assert.equal(next.activeHabitSuccessGoal, 3);
  assert.equal(next.activeHabitSuccessCount, 0);
  assert.deepEqual(next.unlockedHabits, []);
});

test("setActivePrimaryHabit is a no-op while another habit is already being built -- one at a time", () => {
  const building = setActivePrimaryHabit(createDefaultProgressiveHabitFocusState(), TASK_HABIT, 3);
  const attempted = setActivePrimaryHabit(building, FEELING_HABIT, 2);
  assert.equal(attempted, building);
  assert.equal(canAddNewPrimaryHabit(building), false);
});

test("setActivePrimaryHabit is a no-op for a non-positive or non-integer successGoal", () => {
  const state = createDefaultProgressiveHabitFocusState();
  assert.equal(setActivePrimaryHabit(state, TASK_HABIT, 0), state);
  assert.equal(setActivePrimaryHabit(state, TASK_HABIT, -1), state);
  assert.equal(setActivePrimaryHabit(state, TASK_HABIT, 1.5), state);
});

test("recordPrimaryHabitSuccess increments the count without unlocking until the goal is reached", () => {
  const building = setActivePrimaryHabit(createDefaultProgressiveHabitFocusState(), TASK_HABIT, 3);
  const afterOne = recordPrimaryHabitSuccess(building);
  assert.equal(afterOne.activeHabitSuccessCount, 1);
  assert.deepEqual(afterOne.activePrimaryHabit, TASK_HABIT);
  assert.deepEqual(afterOne.unlockedHabits, []);
  const afterTwo = recordPrimaryHabitSuccess(afterOne);
  assert.equal(afterTwo.activeHabitSuccessCount, 2);
  assert.deepEqual(afterTwo.unlockedHabits, []);
});

test("recordPrimaryHabitSuccess unlocks and clears the active slot the moment the goal is met", () => {
  const building = setActivePrimaryHabit(createDefaultProgressiveHabitFocusState(), TASK_HABIT, 2);
  const afterOne = recordPrimaryHabitSuccess(building);
  const afterTwo = recordPrimaryHabitSuccess(afterOne);
  assert.deepEqual(afterTwo.unlockedHabits, [TASK_HABIT]);
  assert.equal(afterTwo.activePrimaryHabit, null);
  assert.equal(afterTwo.activeHabitSuccessGoal, null);
  assert.equal(afterTwo.activeHabitSuccessCount, 0);
  assert.equal(canAddNewPrimaryHabit(afterTwo), true);
});

test("recordPrimaryHabitSuccess is a no-op when nothing is currently active", () => {
  const state = createDefaultProgressiveHabitFocusState();
  assert.equal(recordPrimaryHabitSuccess(state), state);
});

test("after unlocking one habit, a second one can be started and tracked independently", () => {
  const first = setActivePrimaryHabit(createDefaultProgressiveHabitFocusState(), TASK_HABIT, 1);
  const unlockedFirst = recordPrimaryHabitSuccess(first);
  const second = setActivePrimaryHabit(unlockedFirst, FEELING_HABIT, 2);
  assert.deepEqual(second.activePrimaryHabit, FEELING_HABIT);
  assert.deepEqual(second.unlockedHabits, [TASK_HABIT]);
  const unlockedSecond = recordPrimaryHabitSuccess(recordPrimaryHabitSuccess(second));
  assert.deepEqual(unlockedSecond.unlockedHabits, [TASK_HABIT, FEELING_HABIT]);
});

test("isHabitUnlockedOrActive is true for the habit currently being built and every already-unlocked one, false otherwise", () => {
  const building = setActivePrimaryHabit(createDefaultProgressiveHabitFocusState(), TASK_HABIT, 5);
  assert.equal(isHabitUnlockedOrActive(building, TASK_HABIT), true);
  assert.equal(isHabitUnlockedOrActive(building, FEELING_HABIT), false);

  const unlocked = recordPrimaryHabitSuccess(setActivePrimaryHabit(createDefaultProgressiveHabitFocusState(), TASK_HABIT, 1));
  assert.equal(isHabitUnlockedOrActive(unlocked, TASK_HABIT), true);
  assert.equal(isHabitUnlockedOrActive(unlocked, FEELING_HABIT), false);
});
