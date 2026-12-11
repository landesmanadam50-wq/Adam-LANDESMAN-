import test from "node:test";
import assert from "node:assert/strict";

import { ACT_NOW_STEP_COPY, CUT_THOUGHT_NO_THOUGHT_MESSAGE, CUT_THOUGHT_WRITE_THOUGHT_PLACEHOLDER, POSITIVE_FEELING_TO_STRENGTHEN_QUESTION, resolveChooseBodyLanguageQuestion } from "./actNowCopy.ts";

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

test("Unified feeling question task: the positive-feelings heading, and the body-language question naming the chosen positive feeling (old balance question when none was chosen)", () => {
  assert.equal(POSITIVE_FEELING_TO_STRENGTHEN_QUESTION, "איזה רגש חיובי לחזק?");
  assert.equal(resolveChooseBodyLanguageQuestion("ביטחון"), "איזו שפת גוף מחזקת את הרגש החיובי – ביטחון?");
  assert.equal(resolveChooseBodyLanguageQuestion(null), "איזה שינוי בשפת הגוף יכול לעזור לך להרגיש מאוזן יותר כרגע?");
  assert.equal(resolveChooseBodyLanguageQuestion("  "), "איזה שינוי בשפת הגוף יכול לעזור לך להרגיש מאוזן יותר כרגע?");
  assert.equal(ACT_NOW_STEP_COPY.unpleasant_feeling_check.question, "האם אתה חווה רגש לא נעים כרגע?");
});
