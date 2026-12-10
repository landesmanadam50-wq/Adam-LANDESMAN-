import test from "node:test";
import assert from "node:assert/strict";

import { ABILITY_MANTRA_OPTIONS, findAbilityMantraOptionById, resolveAbilityMantraText } from "./abilityMantraCatalog.ts";

test("ABILITY_MANTRA_OPTIONS has the 3 fixed options from the spec, each with a unique id", () => {
  assert.equal(ABILITY_MANTRA_OPTIONS.length, 3);
  const ids = ABILITY_MANTRA_OPTIONS.map((option) => option.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(
    ABILITY_MANTRA_OPTIONS.map((option) => option.text),
    ["אני מסוגל", "אני אצליח", "אני מאמין בעצמי"]
  );
});

test("findAbilityMantraOptionById finds a known id, and returns null for an unknown id, \"custom\", or null", () => {
  assert.equal(findAbilityMantraOptionById("capable")?.text, "אני מסוגל");
  assert.equal(findAbilityMantraOptionById("not-a-real-id"), null);
  assert.equal(findAbilityMantraOptionById("custom"), null);
  assert.equal(findAbilityMantraOptionById(null), null);
});

test("resolveAbilityMantraText: a known id wins outright, custom text otherwise, empty string when neither is set", () => {
  assert.equal(resolveAbilityMantraText("will_succeed", null), "אני אצליח");
  assert.equal(resolveAbilityMantraText("custom", "אני חזק מהרגל הזה"), "אני חזק מהרגל הזה");
  assert.equal(resolveAbilityMantraText(null, null), "");
  assert.equal(resolveAbilityMantraText(null, "   "), "");
  assert.equal(resolveAbilityMantraText("custom", "  מרופדת ברווחים  "), "מרופדת ברווחים");
});
