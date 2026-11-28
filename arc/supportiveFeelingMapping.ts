/**
 * arc/supportiveFeelingMapping.ts
 *
 * ARCHI -- Unified 7-Part Update task, Part 3.1 ("AUTOMATIC EMOTIONAL
 * MAPPING"): the one centralized, deterministic current-emotion ->
 * supportive-feeling/quality/mantra table -- "use one centralized,
 * deterministic mapping," never several ad hoc guesses scattered
 * across call sites. These are supportive EXERCISE associations the
 * trainee's own earlier practice design chose, never a claim of
 * universal, scientifically established emotional opposites, and
 * never a claim that the trainee has actually already reached the
 * supportive state -- every caller of resolveSupportiveFeeling is
 * expected to phrase its own result as guided imagery/intention
 * ("giving room to," "imagining"), never as an already-measured fact.
 *
 * Pure data/lookup only -- no React, no session mutation. Keyed by the
 * SAME EmotionSelection values arc/newArcLiveTypes.ts's own
 * PREDEFINED_EMOTION_OPTIONS already uses, so this can never drift
 * from the real emotion taxonomy the "emotion" step itself offers.
 */

import type { EmotionSelection } from "./newArcLiveTypes.ts";

export interface SupportiveFeelingMapping {
  /** The supportive feeling word itself (e.g. "ביטחון"). */
  feeling: string;
  /** The abstract quality behind it (e.g. "יציבות"). */
  quality: string;
  /** The short, first-person mantra for Encoding (e.g. "אני יציב."). */
  mantra: string;
}

/**
 * Part 3.1's own suggested initial mapping, verbatim -- every one of
 * the nine predefined emotions arc/newArcLiveTypes.ts's PREDEFINED_EMOTION_OPTIONS
 * offers gets exactly one entry here, so the table is always complete
 * for every emotion the "emotion" step can actually produce.
 */
const EMOTION_SUPPORTIVE_FEELING_TABLE: Record<Exclude<EmotionSelection, "other">, SupportiveFeelingMapping> = {
  fear: { feeling: "ביטחון", quality: "יציבות", mantra: "אני יציב." },
  frustration: { feeling: "רוגע", quality: "מסוגלות", mantra: "אני מסוגל." },
  anger: { feeling: "רוגע", quality: "שלווה", mantra: "אני שליו." },
  overwhelm: { feeling: "קלילות", quality: "מרחב", mantra: "יש בי מרחב." },
  sadness: { feeling: "נחמה", quality: "תקווה", mantra: "יש בי תקווה." },
  shame: { feeling: "ביטחון", quality: "קבלה עצמית", mantra: "אני מקבל את עצמי." },
  boredom: { feeling: "עניין", quality: "סקרנות", mantra: "אני סקרן." },
  lack_of_motivation: { feeling: "התחדשות", quality: "מסוגלות", mantra: "אני מסוגל להתחיל." },
  tiredness: { feeling: "מנוחה", quality: "רכות", mantra: "אני נותן לעצמי מרחב." },
};

/**
 * Resolves the trainee's own CURRENT emotion (a predefined
 * EmotionSelection, or free-typed custom text when `selectedEmotion`
 * is "other") to its supportive mapping -- null for "no emotion
 * identified," "other" with blank/whitespace-only text, or (safety
 * requirement: "handle unknown or custom emotion values safely... do
 * not invent a specific emotion") any free-typed custom emotion, which
 * has no deterministic mapping and is never guessed at. Every caller
 * already has its own honest, generic fallback for exactly this null
 * case (e.g. arc/newArcLiveCopy.ts's own "התחושה התומכת" wording) --
 * this function itself never fabricates one.
 */
export function resolveSupportiveFeeling(selectedEmotion: EmotionSelection | null, customEmotionText: string | null): SupportiveFeelingMapping | null {
  if (!selectedEmotion || selectedEmotion === "other") return null;
  return EMOTION_SUPPORTIVE_FEELING_TABLE[selectedEmotion] ?? null;
}

/**
 * ARCHI -- Combined Emotion & Supportive Feeling Selection task: the
 * fixed set of ALTERNATIVE supportive feelings offered as one-tap
 * overrides next to the automatic suggestion -- "allow the trainee to
 * choose a different supportive feeling with one tap," reusing this
 * SAME table (never a second, separately-authored list of feeling
 * words). Deduplicated by `.feeling` so two emotions that happen to
 * share one feeling word (fear/shame both -> ביטחון) only ever offer
 * it once, in the table's own fixed iteration order, for a stable,
 * testable UI. `excludeFeeling` (normally the current suggestion or
 * override) is dropped so the same feeling is never offered as its
 * own "alternative" to itself.
 */
export function listSupportiveFeelingAlternatives(excludeFeeling?: string | null): SupportiveFeelingMapping[] {
  const seen = new Set<string>();
  const alternatives: SupportiveFeelingMapping[] = [];
  for (const mapping of Object.values(EMOTION_SUPPORTIVE_FEELING_TABLE)) {
    if (mapping.feeling === excludeFeeling || seen.has(mapping.feeling)) continue;
    seen.add(mapping.feeling);
    alternatives.push(mapping);
  }
  return alternatives;
}

/**
 * ARCHI -- Adaptive ARC Method & Action Readiness task: the automatic
 * current-emotion -> arousal-type table "arousal_classification" uses to
 * seed arousalMode before ever asking the trainee anything. "low"/"high"
 * are the two cases with a confident default (still always overridable --
 * see setArousalModeManually, arc/newArcLiveSteps.ts); "ask" means the
 * emotion is genuinely ambiguous (or doesn't exist as a predefined option
 * at all) and the trainee is always asked explicitly instead of guessed
 * at -- "fear," "frustration" and "overwhelm" are deliberately "ask" here
 * (user-confirmed: frustration/overwhelm can manifest as either high or
 * low arousal depending on the person/situation, exactly like fear).
 * Every one of the nine predefined emotions gets exactly one entry, same
 * completeness guarantee as EMOTION_SUPPORTIVE_FEELING_TABLE above --
 * "all emotions currently in the app must be mapped." Emotions with no
 * predefined slot at all (e.g. guilt, apathy, lack of energy, despair,
 * rage, irritability, restlessness, impulsiveness) only ever reach the
 * app via customEmotionText/"other," which resolveEmotionArousalHint
 * below already resolves to "ask" unconditionally -- never a guess at an
 * emotion the trainee typed in their own words.
 */
export type EmotionArousalHint = "low" | "high" | "ask";

const EMOTION_AROUSAL_TABLE: Record<Exclude<EmotionSelection, "other">, EmotionArousalHint> = {
  sadness: "low",
  shame: "low",
  lack_of_motivation: "low",
  tiredness: "low",
  boredom: "low",
  anger: "high",
  fear: "ask",
  frustration: "ask",
  overwhelm: "ask",
};

/**
 * Resolves the trainee's own CURRENT emotion to its automatic arousal
 * hint -- "ask" (never a guess) for "other"/free-typed custom text, and
 * for no emotion identified at all (skipEmotionSelection sessions, or any
 * session that simply hasn't reached "emotion" yet). Called once by
 * initializeArousalClassification (arc/newArcLiveSteps.ts) when
 * "arousal_classification" is first entered; never re-derived
 * automatically afterward -- the trainee's own explicit answer or
 * override always wins from that point on.
 */
export function resolveEmotionArousalHint(selectedEmotion: EmotionSelection | null, customEmotionText: string | null): EmotionArousalHint {
  if (!selectedEmotion || selectedEmotion === "other") return "ask";
  return EMOTION_AROUSAL_TABLE[selectedEmotion];
}
