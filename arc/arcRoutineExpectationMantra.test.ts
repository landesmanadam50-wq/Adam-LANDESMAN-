import test from "node:test";
import assert from "node:assert/strict";

import {
  resolveArcRoutineBodyLanguageMantra,
  resolveArcRoutineExpectationMantra,
  resolveArcRoutineFeelingSpreadMantra,
  resolveArcRoutineFinaleMantra,
  resolveArcRoutineImagineFeelingMantra,
  resolveArcRoutineImagineOutcomeMantra,
  resolveArcRoutineImagineSelfOutsideMantra,
  resolveArcRoutineMantraRepeatText,
} from "./arcRoutineExpectationMantra.ts";

test("resolveArcRoutineExpectationMantra matches the worked example's own template shape exactly (plug-in form, user-editable afterward)", () => {
  const mantra = resolveArcRoutineExpectationMantra("עבודה על מחקר", "אנשים יגלו עניין במחקר שלי ויקיימו איתי שיחות מעניינות לגביו");
  assert.equal(mantra, "אני מצפה לאנשים יגלו עניין במחקר שלי ויקיימו איתי שיחות מעניינות לגביו, ולכן אני פועל לעבודה על מחקר.");
});

test("resolveArcRoutineImagineOutcomeMantra / resolveArcRoutineImagineFeelingMantra / resolveArcRoutineImagineSelfOutsideMantra: each wraps its given text in a distinct, imagery-specific framing", () => {
  assert.equal(resolveArcRoutineImagineOutcomeMantra("X"), "אתה מדמיין: X.");
  assert.equal(resolveArcRoutineImagineFeelingMantra("עניין ומשמעות"), "אתה מדמיין את התחושה: עניין ומשמעות.");
  assert.equal(resolveArcRoutineImagineSelfOutsideMantra("עבודה על מחקר"), "אתה מדמיין את עצמך מהצד, מבצע את: עבודה על מחקר.");
});

test("resolveArcRoutineBodyLanguageMantra: an instruction to perform the body language, never an imagined scene", () => {
  assert.equal(resolveArcRoutineBodyLanguageMantra("פתיחת החזה"), "בצע את שפת הגוף התומכת: פתיחת החזה.");
});

test("resolveArcRoutineFeelingSpreadMantra wraps the given feeling in its own spreading framing", () => {
  assert.equal(resolveArcRoutineFeelingSpreadMantra("עניין ומשמעות"), "אתה מדמיין את התחושה עניין ומשמעות מתפשטת בכל גופך.");
});

test("resolveArcRoutineMantraRepeatText returns the trainee's own mantra text verbatim -- never regenerated or altered", () => {
  assert.equal(resolveArcRoutineMantraRepeatText("המנטרה האישית שלי"), "המנטרה האישית שלי");
});

test("resolveArcRoutineFinaleMantra combines every task's action text and treats the LAST one as 'just finished'", () => {
  const mantra = resolveArcRoutineFinaleMantra([{ actionText: "משימה א" }, { actionText: "משימה ב" }, { actionText: "משימה ג" }], "סיפוק");
  assert.ok(mantra.includes("משימה ג"), "must reference the last task as the one just finished");
  assert.ok(mantra.includes("משימה א, משימה ב, משימה ג"), "must list every task's cumulative results, in order");
  assert.ok(mantra.includes("סיפוק"));
  assert.ok(mantra.includes("מנוחה"), "must reference the transition to rest");
});

test("resolveArcRoutineFinaleMantra handles an empty task list (e.g. fewer than 3 tasks remained) without crashing", () => {
  const mantra = resolveArcRoutineFinaleMantra([], "רוגע");
  assert.ok(mantra.includes("רוגע"));
  assert.ok(mantra.includes("מנוחה"));
});
