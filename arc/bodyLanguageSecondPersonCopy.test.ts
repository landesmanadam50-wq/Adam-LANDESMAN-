import test from "node:test";
import assert from "node:assert/strict";
import { ACT_NOW_BODY_LANGUAGE_OPTIONS } from "./actNowFlow.ts";
import { BODY_LANGUAGE_OPTION_SECOND_PERSON_INSTRUCTIONS, resolveBodyLanguageInstructionLines } from "./bodyLanguageSecondPersonCopy.ts";

test("every BodyLanguageOptionId in the catalog has a non-empty second-person instruction line", () => {
  for (const option of ACT_NOW_BODY_LANGUAGE_OPTIONS) {
    const line = BODY_LANGUAGE_OPTION_SECOND_PERSON_INSTRUCTIONS[option.id];
    assert.ok(line && line.length > 0, `option ${option.id} must have a non-empty second-person instruction line`);
    assert.ok(line.includes("שלך") || line.includes("פניך"), `line for ${option.id} must read as a second-person description ("... שלך ...")`);
  }
});

test("the user's own worked-example lines match exactly", () => {
  assert.equal(BODY_LANGUAGE_OPTION_SECOND_PERSON_INSTRUCTIONS.relax_shoulders, "הכתפיים שלך רפויות.");
  assert.equal(BODY_LANGUAGE_OPTION_SECOND_PERSON_INSTRUCTIONS.straighten_neck, "הצוואר שלך ישר.");
  assert.equal(BODY_LANGUAGE_OPTION_SECOND_PERSON_INSTRUCTIONS.open_hands, "כפות הידיים שלך פתוחות.");
  assert.equal(BODY_LANGUAGE_OPTION_SECOND_PERSON_INSTRUCTIONS.straighten_back, "הגב שלך ישר.");
  assert.equal(BODY_LANGUAGE_OPTION_SECOND_PERSON_INSTRUCTIONS.open_chest, "בית החזה שלך פתוח.");
});

test("resolveBodyLanguageInstructionLines maps a list of option ids to their lines, in order", () => {
  assert.deepEqual(resolveBodyLanguageInstructionLines(["relax_shoulders", "straighten_neck"]), ["הכתפיים שלך רפויות.", "הצוואר שלך ישר."]);
  assert.deepEqual(resolveBodyLanguageInstructionLines([]), []);
});
