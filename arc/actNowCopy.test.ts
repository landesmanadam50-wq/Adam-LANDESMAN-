import test from "node:test";
import assert from "node:assert/strict";

import { ACT_NOW_STEP_COPY, CUT_THOUGHT_NO_THOUGHT_MESSAGE, CUT_THOUGHT_WRITE_THOUGHT_PLACEHOLDER } from "./actNowCopy.ts";

test("cut_thought's own copy entry is the Step-1 thought-present question, shown SIMULTANEOUSLY with the free-breathing instruction (Need ARC Choice Algorithm/Presence task, Part C) -- never the old unconditional instruction text", () => {
  assert.equal(ACT_NOW_STEP_COPY.cut_thought.question, "האם יש מחשבה שנוכחת כרגע?");
  assert.equal(ACT_NOW_STEP_COPY.cut_thought.instruction, "אתה מאפשר לעצמך לנשום באופן חופשי וטבעי");
});

test("presence_dual_attention/presence_attention_transfer have the exact wording from the spec", () => {
  assert.equal(ACT_NOW_STEP_COPY.presence_dual_attention.instruction, "אתה שם לב לנקודה ובו־זמנית שם לב למחשבה שלך.");
  assert.equal(ACT_NOW_STEP_COPY.presence_attention_transfer.instruction, "אתה מעביר את תשומת הלב לנקודה.");
});

test("CUT_THOUGHT_NO_THOUGHT_MESSAGE is deliberately different wording from the OLD cut_thought instruction (\"תשומת לב לנקודה\") -- the user's own spec text, never a reused string", () => {
  assert.equal(CUT_THOUGHT_NO_THOUGHT_MESSAGE, "אתה שם לב לנקודה");
  assert.notEqual(CUT_THOUGHT_NO_THOUGHT_MESSAGE, "תשומת לב לנקודה");
});

test("CUT_THOUGHT_WRITE_THOUGHT_PLACEHOLDER exists and is non-empty, for the thought-writing TextInput", () => {
  assert.ok(CUT_THOUGHT_WRITE_THOUGHT_PLACEHOLDER.length > 0);
});

test("widen_field's own existing copy is completely untouched by this upgrade", () => {
  assert.equal(ACT_NOW_STEP_COPY.widen_field.instruction, "הרחבת שדה הראייה");
});
