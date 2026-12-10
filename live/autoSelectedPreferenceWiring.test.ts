import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/autoSelectedPreferenceWiring.test.ts
 *
 * Automatic Preference Learning task: source-text regression guard
 * for live/ActNowFlowScreen.tsx's own by-likes pre-selection wiring
 * (both Need ARC and ARC Feel share this, parametrized by `mode`
 * exactly like every other dual-mode piece of this screen). Per the
 * user's own explicit decision: this is a PRE-SELECTION aid only --
 * goal_feeling/choose_body_language are NEVER skipped, and no inline
 * "change selection" control is ever added to a later step. Depends
 * on expo-router/React Native, so not executed directly with
 * `node --test` -- same convention as every other screen test here.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/ActNowFlowScreen.tsx");

test("two per-practice refs guard the auto-select from ever re-firing mid-step (never clobbering a manual choice), both reset in resetPerPracticeState() -- the same lifetime as every other per-practice flag on this screen", () => {
  assert.ok(screen.includes("const autoSelectedFeelingAppliedRef = useRef(false);"));
  assert.ok(screen.includes("const autoSelectedBodyLanguageAppliedRef = useRef(false);"));
  const fnIndex = screen.indexOf("function resetPerPracticeState()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("autoSelectedFeelingAppliedRef.current = false;"));
  assert.ok(fnBody.includes("autoSelectedBodyLanguageAppliedRef.current = false;"));
});

test("resetPerPracticeState is called both from restartFlow (Need ARC's own mid-mount restart) and finishArcFeelFlow (ARC Feel's own cleanup before navigating away) -- so a SECOND practice in either mode, within the same mounted screen, always gets a fresh chance to auto-select again", () => {
  const restartFnIndex = screen.indexOf("async function restartFlow()");
  const restartFnBody = screen.slice(restartFnIndex, screen.indexOf("\n  }", restartFnIndex));
  assert.ok(restartFnBody.includes("resetPerPracticeState();"));

  const finishArcFeelFnIndex = screen.indexOf("async function finishArcFeelFlow()");
  const finishArcFeelFnBody = screen.slice(finishArcFeelFnIndex, screen.indexOf("\n  }", finishArcFeelFnIndex));
  assert.ok(finishArcFeelFnBody.includes("resetPerPracticeState();"));
});

test("the bodyLanguagePrefs loading effect's own .then() callback -- not a separate effect watching bodyLanguagePrefs -- is where the auto-select runs, using the freshly-resolved `loaded` list directly (never the possibly-stale bodyLanguagePrefs state variable, which could still reflect a PRIOR step's load at the moment this one resolves)", () => {
  // ARC Method Upgrade task, Part A: the guard clause now also excludes
  // choose_positive_body_language, so it reads as a multi-line condition
  // rather than one single-line "if (...) return;".
  const effectIndex = screen.indexOf(
    'session.currentStep !== "choose_body_language" && session.currentStep !== "goal_feeling" && session.currentStep !== "choose_positive_body_language"'
  );
  assert.ok(effectIndex !== -1);
  const effectBody = screen.slice(effectIndex, screen.indexOf("}, [session?.currentStep]);", effectIndex));
  assert.ok(effectBody.includes("const enteringStep = session.currentStep;"));
  assert.ok(effectBody.includes("void loadArcEnjoyPreferences().then((loaded) => {"));
  assert.ok(effectBody.includes("if (cancelled) return;"));
  assert.ok(effectBody.includes("setBodyLanguagePrefs(loaded);"));
  assert.ok(effectBody.includes('if (enteringStep === "goal_feeling" && !autoSelectedFeelingAppliedRef.current) {'));
  assert.ok(effectBody.includes('if (enteringStep === "choose_body_language" && !autoSelectedBodyLanguageAppliedRef.current) {'));
});

test("goal_feeling's own auto-select: the negative-feeling tier (feel_positive_feeling) now runs for BOTH modes -- for mode==\"feel\" keyed by feelingKey, for mode==\"task\" keyed directly by resolveArcFeelKey(session.unpleasantFeelingName), since Need ARC has no feelingKey state -- and falls back to the task-scoped tier, OVERRIDING whatever a SavedArcExercise prefill already set -- likes are the stronger, more specific evidence, per spec's own fallback order (likes > ARC Behaviour's saved initial preference > nothing)", () => {
  const effectIndex = screen.indexOf('if (enteringStep === "goal_feeling" && !autoSelectedFeelingAppliedRef.current) {');
  const effectBody = screen.slice(effectIndex, screen.indexOf('if (enteringStep === "choose_body_language"', effectIndex));
  assert.ok(effectBody.includes('const negativeFeelingKey = mode === "feel" ? feelingKey : resolveArcFeelKey(session.unpleasantFeelingName);'));
  assert.ok(effectBody.includes('resolveScopedAutoSelectedByPreference(SUPPORTIVE_FEELINGS, loaded, "feel_positive_feeling", { kind: "feeling", id: negativeFeelingKey }, (entry) => entry.key)'));
  assert.ok(effectBody.includes("taskIdentityId"));
  assert.ok(effectBody.includes('resolveScopedAutoSelectedByPreference(SUPPORTIVE_FEELINGS, loaded, "task_positive_feeling", { kind: "task", id: taskIdentityId }, (entry) => entry.key)'));
  assert.ok(effectBody.includes("negativeFeelingWinner ??"), "the negative-feeling tier must win outright over the task-scoped tier when it has a result");
  assert.ok(effectBody.includes("if (winner) updateSession((current) => setFeelingSelection(current, winner.key, null));"));
  // Unconditional -- no "only if not already selected" guard for positive feeling, unlike body language below: a likes-winner always overrides a prior SavedArcExercise prefill.
  assert.ok(!effectBody.includes("current.selectedFeeling"));
});

test("Contextual Learning + ARC Urge task, Part C step 5: goal_feeling's own auto-select tries the capability track's own flat urge_capability_positive_feeling tier (against CAPABILITY_FEELINGS, never SUPPORTIVE_FEELINGS) for mode === \"arc_urge_capability\", BEFORE ever reaching the negative-feeling/task-scoped tiers below -- this track has no unpleasant-feeling concept, so those two tiers would never fire for it anyway", () => {
  const effectIndex = screen.indexOf('if (enteringStep === "goal_feeling" && !autoSelectedFeelingAppliedRef.current) {');
  const effectBody = screen.slice(effectIndex, screen.indexOf('if (enteringStep === "choose_body_language"', effectIndex));
  assert.ok(effectBody.includes('if (mode === "arc_urge_capability") {'));
  assert.ok(effectBody.includes('resolveAutoSelectedByPreference(CAPABILITY_FEELINGS, loaded, "urge_capability_positive_feeling", (entry) => entry.key)'));
  const capabilityBranchIndex = effectBody.indexOf('if (mode === "arc_urge_capability") {');
  const capabilityBranchBody = effectBody.slice(capabilityBranchIndex, effectBody.indexOf("} else {", capabilityBranchIndex));
  assert.ok(capabilityBranchBody.includes("if (winner) updateSession((current) => setFeelingSelection(current, winner.key, null));"));
  assert.ok(!capabilityBranchBody.includes("negativeFeelingKey"), "the capability branch must never read the negative-feeling tier at all, not just skip acting on it");
});

test("choose_body_language's own auto-select applies ONLY when selectedBodyLanguageOptionIds is still empty -- never overriding a selection already made during dwelling or an earlier visit, per the ARC Feel algorithm's own 'only if not already chosen' wording -- and falls back to the plain, global 'body_language' category for the truly-standalone (no task, not ARC Feel) case, exactly mirroring renderChooseBodyLanguage's own reordering ternary; ARC Method Upgrade task, Part A: the old posfeel_body_language/hasPositiveFeeling tier is gone (this step is regulation-only now), and the feeling-scoped tier's own key now covers mode \"task\" too via resolveArcFeelKey", () => {
  const effectIndex = screen.indexOf('if (enteringStep === "choose_body_language" && !autoSelectedBodyLanguageAppliedRef.current) {');
  const effectBody = screen.slice(effectIndex, screen.indexOf('if (enteringStep === "choose_positive_body_language"', effectIndex));
  assert.ok(effectBody.includes("if (current.selectedBodyLanguageOptionIds.length > 0) return current;"));
  assert.ok(effectBody.includes("const eligibleOptions = resolveEligibleBodyLanguageOptions(current.contractionRegions);"));
  assert.ok(effectBody.includes('const negativeFeelingKey = mode === "feel" || mode === "arc_urge_acceptance" ? feelingKey : resolveArcFeelKey(current.unpleasantFeelingName);'));
  assert.ok(effectBody.includes('resolveScopedAutoSelectedByPreference(eligibleOptions, loaded, "feel_body_language", { kind: "feeling", id: negativeFeelingKey }, (option) => option.id)'));
  assert.ok(effectBody.includes("taskIdentityId"));
  assert.ok(effectBody.includes('resolveScopedAutoSelectedByPreference(eligibleOptions, loaded, "task_body_language", { kind: "task", id: taskIdentityId }, (option) => option.id)'));
  assert.ok(effectBody.includes('resolveAutoSelectedByPreference(eligibleOptions, loaded, "body_language", (option) => option.id)'), "the truly-standalone fallback reuses the generic function directly against the plain global category -- same category renderChooseBodyLanguage's own last ternary branch already boosts by");
  assert.ok(effectBody.includes('return winner ? toggleBodyLanguageOption(current, "regulation", winner.id) : current;'));
  assert.ok(!effectBody.includes('"posfeel_body_language"'), "the positive-feeling tier call moved wholesale to choose_positive_body_language's own auto-select");
});

test("ARC Method Upgrade task, Part A: choose_positive_body_language's own auto-select is a single tier only (posfeel_body_language, scoped by resolvePositiveFeelingKey), guarded by its own ref and 'only if not already chosen' check", () => {
  const effectIndex = screen.indexOf('if (enteringStep === "choose_positive_body_language" && !autoSelectedPositiveBodyLanguageAppliedRef.current) {');
  assert.ok(effectIndex !== -1);
  const effectBody = screen.slice(effectIndex, screen.indexOf("\n    });", effectIndex));
  assert.ok(effectBody.includes("if (current.selectedPositiveBodyLanguageOptionIds.length > 0) return current;"));
  assert.ok(effectBody.includes("const eligibleOptions = resolveEligibleBodyLanguageOptions(current.contractionRegions);"));
  assert.ok(
    effectBody.includes(
      'resolveScopedAutoSelectedByPreference(\n            eligibleOptions,\n            loaded,\n            "posfeel_body_language", { kind: "positiveFeeling", id: resolvePositiveFeelingKey(current.selectedFeeling, current.customFeelingText) },\n            (option) => option.id\n          );'
    )
  );
  assert.ok(effectBody.includes('return winner ? toggleBodyLanguageOption(current, "positive", winner.id) : current;'));
});

test("renderGoalFeeling/renderChooseBodyLanguage themselves are completely untouched by this wiring -- same chip grid, same ActNowBodyLanguagePicker, same unconditional continue button -- the screens are NEVER skipped, and no new 'change selection' control exists anywhere in either function", () => {
  const goalFeelingFnIndex = screen.indexOf("function renderGoalFeeling()");
  const goalFeelingFnBody = screen.slice(goalFeelingFnIndex, screen.indexOf("function renderPresenceRating()", goalFeelingFnIndex));
  assert.ok(goalFeelingFnBody.includes("onPress={() => updateSession((current) => advanceActNowSession(current))}"));
  assert.ok(!goalFeelingFnBody.includes("שנה בחירה"), "no new inline change-selection control -- the user's own explicit decision ruled this out");

  const bodyLanguageFnIndex = screen.indexOf('function renderBodyLanguagePicker(slot: "regulation" | "positive")');
  const bodyLanguageFnBody = screen.slice(bodyLanguageFnIndex, screen.indexOf("\n  /**", bodyLanguageFnIndex));
  assert.ok(bodyLanguageFnBody.includes("<ActNowBodyLanguagePicker eligibleOptions={eligible} selectedOptionIds={selectedOptionIds} onToggle={handleToggle} />"));
  assert.ok(!bodyLanguageFnBody.includes("שנה בחירה"));
});

// --- Contextual Learning + ARC Urge task, Part A item 2: mantra's own, previously-missing auto-select ---

test("a third ref, autoSelectedMantraAppliedRef, guards encoding's own mantra auto-select with the same once-per-practice lifetime as the feeling/body-language refs, reset in resetPerPracticeState() too", () => {
  assert.ok(screen.includes("const autoSelectedMantraAppliedRef = useRef(false);"));
  const fnIndex = screen.indexOf("function resetPerPracticeState()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("autoSelectedMantraAppliedRef.current = false;"));
});

test("the mantra-loading effect's own .then() callback pre-selects (via setSelectedMantraId, never skipping the picker) using the SAME two-tier shape as feeling/body-language: positive-feeling-scoped posfeel_mantra first (only when a positive feeling is already known this session), falling back to the existing plain, unscoped \"mantra\" category", () => {
  const effectIndex = screen.indexOf('if (!session || session.currentStep !== "encoding") return;');
  const effectBody = screen.slice(effectIndex, screen.indexOf("}, [session?.currentStep]);", effectIndex));
  assert.ok(effectBody.includes("if (!autoSelectedMantraAppliedRef.current) {"));
  assert.ok(effectBody.includes("const hasPositiveFeeling = !!(session.selectedFeeling || session.customFeelingText?.trim());"));
  assert.ok(effectBody.includes('resolveScopedAutoSelectedByPreference(\n              mantras,\n              prefs,\n              "posfeel_mantra", { kind: "positiveFeeling", id: resolvePositiveFeelingKey(session.selectedFeeling, session.customFeelingText) },'));
  assert.ok(effectBody.includes("resolveAutoSelectedByPreference(mantras, prefs, \"mantra\", (mantra) => mantra.id)"));
  assert.ok(effectBody.includes("if (winner) setSelectedMantraId(winner.id);"));
});
