import test from "node:test";
import assert from "node:assert/strict";

import { resolveEmotionArousalHint } from "./supportiveFeelingMapping.ts";
import { PREDEFINED_EMOTION_OPTIONS } from "./newArcLiveTypes.ts";

/**
 * arc/supportiveFeelingMapping.test.ts
 *
 * ARCHI -- Adaptive ARC Method & Action Readiness task: regression
 * tests for resolveEmotionArousalHint's own automatic emotion ->
 * arousal table -- "sadness, shame, guilt, lack of motivation, fatigue,
 * boredom, apathy, lack of energy, despair" default low; "anger, rage,
 * stress, irritability, restlessness, impulsiveness" default high;
 * "fear, ambiguous emotions, or free-text custom emotions" always ask
 * explicitly, never guessed. User-confirmed: "frustration"/"overwhelm"
 * (two of the app's own 9 predefined emotions, not covered by either of
 * the user's explicit candidate lists) are classified "ask" too, same
 * as fear -- this is a literal, reviewable assertion below, not a
 * silent default.
 */

const LOW_AROUSAL_EMOTIONS = ["sadness", "shame", "lack_of_motivation", "tiredness", "boredom"] as const;
const HIGH_AROUSAL_EMOTIONS = ["anger"] as const;
const ASK_EMOTIONS = ["fear", "frustration", "overwhelm"] as const;

test("every low-arousal candidate among the 9 predefined emotions resolves to 'low', always overridable afterward by the trainee's own tap (setArousalModeManually, never re-derived here)", () => {
  for (const emotion of LOW_AROUSAL_EMOTIONS) {
    assert.equal(resolveEmotionArousalHint(emotion, null), "low", `${emotion} must default to low arousal`);
  }
});

test("every high-arousal candidate among the 9 predefined emotions resolves to 'high'", () => {
  for (const emotion of HIGH_AROUSAL_EMOTIONS) {
    assert.equal(resolveEmotionArousalHint(emotion, null), "high", `${emotion} must default to high arousal`);
  }
});

test("fear, frustration, and overwhelm all resolve to 'ask' -- never auto-classified, exactly matching the spec's own explicit fear rule, extended by user confirmation to the two predefined emotions the spec's own candidate lists never mentioned", () => {
  for (const emotion of ASK_EMOTIONS) {
    assert.equal(resolveEmotionArousalHint(emotion, null), "ask", `${emotion} must always ask explicitly, never be guessed`);
  }
});

test("free-text 'other' always resolves to 'ask', regardless of what the trainee actually typed -- never a guess at an emotion the engine has no table entry for", () => {
  assert.equal(resolveEmotionArousalHint("other", "קנאה"), "ask");
  assert.equal(resolveEmotionArousalHint("other", ""), "ask");
  assert.equal(resolveEmotionArousalHint("other", null), "ask");
});

test("no emotion identified at all (null -- e.g. a skipEmotionSelection session, or a session that hasn't reached 'emotion' yet) also resolves to 'ask', never a fabricated classification", () => {
  assert.equal(resolveEmotionArousalHint(null, null), "ask");
});

test("every one of the 9 predefined emotions has exactly one classification -- the table is always complete for every emotion the 'emotion' step can actually produce, same completeness guarantee as EMOTION_SUPPORTIVE_FEELING_TABLE", () => {
  for (const emotion of PREDEFINED_EMOTION_OPTIONS) {
    const hint = resolveEmotionArousalHint(emotion, null);
    assert.ok(hint === "low" || hint === "high" || hint === "ask", `${emotion} must resolve to a real hint, never undefined`);
  }
  assert.equal(PREDEFINED_EMOTION_OPTIONS.length, LOW_AROUSAL_EMOTIONS.length + HIGH_AROUSAL_EMOTIONS.length + ASK_EMOTIONS.length, "every predefined emotion is accounted for in exactly one of the three groups above, with none left over");
});
