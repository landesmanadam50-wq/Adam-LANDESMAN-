import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/arcFeelFlowScreen.test.ts
 *
 * ARC Feel task: source-text regression guard for the ARC-Feel-specific
 * wiring inside live/ActNowFlowScreen.tsx and
 * live/components/ActNowCircleStepRenderer.tsx -- both depend on expo-
 * router/React Native, so they aren't executed directly with
 * `node --test` (same convention as live/actNowFlowScreen.test.ts).
 * General Need ARC (mode === "task") regression coverage stays in that
 * file, unchanged; this file covers only what's new for mode === "feel".
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/ActNowFlowScreen.tsx");
const circleStepRenderer = readSource("live/components/ActNowCircleStepRenderer.tsx");
const route = readSource("app/arc-feel.tsx");
const layout = readSource("app/_layout.tsx");

test("ActNowFlowScreen accepts an optional mode prop defaulting to \"task\" -- every existing caller (which never passes it) is completely unaffected", () => {
  const sigIndex = screen.indexOf("export default function ActNowFlowScreen({");
  // Contextual Learning + ARC Urge task, Part C: widened (1600 -> 1900)
  // for the mode prop's own widened JSDoc comment.
  const sigBody = screen.slice(sigIndex, sigIndex + 1900);
  // ARC Urge Choice Algorithm task, Part A: the prop is destructured as
  // `modeProp` internally (the render body's own `mode` becomes a
  // derived const, `session?.mode ?? modeProp`) -- the externally-
  // facing prop name/type/default are otherwise unchanged.
  assert.ok(sigBody.includes('mode: modeProp = "task",'));
  assert.ok(sigBody.includes('mode?: "task" | "feel" | "arc_urge_capability" | "arc_urge_acceptance";'));
  assert.ok(screen.includes("const mode = session?.mode ?? modeProp;"));
});

test("the mount effect's mode === \"feel\" branch is checked and returns BEFORE any task-mode logic (resume check, task lookup, SavedArcExercise pre-fill) -- always a genuinely fresh, task-less session via createArcFeelSession, never resuming an existing short-action-timer run", () => {
  const mountEffectIndex = screen.indexOf("useEffect(() => {\n    let cancelled = false;\n    (async () => {");
  const feelBranchIndex = screen.indexOf('if (mode === "feel") {', mountEffectIndex);
  assert.ok(feelBranchIndex !== -1);
  const resumeCheckIndex = screen.indexOf("const existingRun = await loadActNowSmallActionTimerRun();", mountEffectIndex);
  assert.ok(feelBranchIndex < resumeCheckIndex, "the feel-mode branch must be checked BEFORE the task-mode resume check, never after");
  const feelBranchBody = screen.slice(feelBranchIndex, resumeCheckIndex);
  assert.ok(feelBranchBody.includes("void clearSupportiveExperienceContext();"));
  assert.ok(feelBranchBody.includes("setSession(createArcFeelSession(new Date().toISOString()));"));
  assert.ok(feelBranchBody.includes('setPhase("flow");'));
  assert.ok(feelBranchBody.includes("return;"));
});

test("Unified feeling question task: unpleasant_feeling_check is the same yes/no question in every ARC track -- 'כן' / 'לא' only, the old 'אני רוצה לחזק רגש חיובי' third option is gone; acceptance_choice's own early exit keeps its mode-aware label", () => {
  const fnIndex = screen.indexOf("function renderUnpleasantFeelingCheck()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("function renderUnpleasantFeelingName", fnIndex));
  assert.ok(fnBody.includes(">כן</Text>"));
  assert.ok(fnBody.includes(">לא</Text>"));
  assert.ok(!fnBody.includes("אני רוצה לחזק רגש חיובי"));
  assert.ok(!fnBody.includes('"strengthen_positive"'));
  const occurrences = [...screen.matchAll(/\{mode === "feel" \|\| mode === "arc_urge_acceptance" \? "אני רוצה לסיים" : "אני מוכן לפעולה"\}/g)];
  assert.equal(occurrences.length, 1, "only acceptance_choice's own early exit keeps this ternary now");
});

test("Contextual Learning + ARC Urge task, Part B/D: the two 'ready_for_action' early-exit buttons keep calling finishFlow directly ONLY for mode === \"feel\"/\"arc_urge_acceptance\" -- for every other mode they now advance the session instead (regulation, then encoding), never ending the flow here", () => {
  const checkFnIndex = screen.indexOf("function renderUnpleasantFeelingCheck()");
  const checkFnBody = screen.slice(checkFnIndex, screen.indexOf("function renderUnpleasantFeelingName", checkFnIndex));
  assert.ok(checkFnBody.includes("const updated = answerUnpleasantFeelingCheck(session!, \"ready_for_action\");"));
  assert.ok(checkFnBody.includes('if (mode === "feel" || mode === "arc_urge_acceptance") {\n                setSession(updated);\n                void finishFlow({ skipManifest: true, sessionOverride: updated });\n              } else {\n                setSession(advanceActNowSession(updated));\n              }'));

  const choiceFnIndex = screen.indexOf("function renderAcceptanceChoice()");
  const choiceFnBody = screen.slice(choiceFnIndex, screen.indexOf("function renderChooseBodyLanguage", choiceFnIndex));
  assert.ok(choiceFnBody.includes("const updated = answerAcceptanceChoice(session!, \"ready_for_action\");"));
  assert.ok(choiceFnBody.includes('if (mode === "feel" || mode === "arc_urge_acceptance") {\n                setSession(updated);\n                void finishFlow({ skipManifest: true, sessionOverride: updated });\n              } else {\n                setSession(advanceActNowSession(updated));\n              }'));
});

test("Unified feeling question task: the combined feelings screen shows the heading 'איזה רגש חיובי לחזק?' right above the positive feelings, with ARC Urge's own capability catalog, and the body-language question after dwelling names the chosen positive feeling", () => {
  const nameIndex = screen.indexOf("function renderUnpleasantFeelingName()");
  const nameBody = screen.slice(nameIndex, screen.indexOf("function renderAcceptanceChoice", nameIndex));
  assert.ok(nameBody.includes("<Text style={styles.prompt}>{POSITIVE_FEELING_TO_STRENGTHEN_QUESTION}</Text>"));
  assert.ok(nameBody.includes('mode === "arc_urge_capability" ? CAPABILITY_FEELINGS : SUPPORTIVE_FEELINGS'));
  const pickerIndex = screen.indexOf('function renderBodyLanguagePicker(slot: "regulation" | "positive") {');
  const pickerBody = screen.slice(pickerIndex, pickerIndex + 3400);
  assert.ok(pickerBody.includes('slot === "regulation" && session!.unpleasantFeelingChoice === "has_feeling"'));
  assert.ok(pickerBody.includes("resolveChooseBodyLanguageQuestion("));
  assert.ok(pickerBody.includes("<Text style={styles.prompt}>{bodyLanguageQuestion}</Text>"));
});

test("Stuck-flow fix: the generic circle tap finishes the flow when the current step has no next step, instead of silently doing nothing", () => {
  const fnIndex = screen.indexOf("function handleCircleAdvance()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("if (session && resolveNextStepForSession(session) === null) {"));
  assert.ok(fnBody.includes("void finishFlow({ skipManifest: false });"));
  assert.ok(screen.includes("onAdvance={handleCircleAdvance}"));
});

test("unpleasant_feeling_name's own 'continue' button resolves feelingKey (via resolveArcFeelKeyAndPrefill) for mode === \"feel\"/\"arc_urge_acceptance\" -- the other point either track's session can first learn its scoping key, from whatever name was given or the general-bucket skip", () => {
  const fnIndex = screen.indexOf("function renderUnpleasantFeelingName()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("function renderAcceptanceChoice", fnIndex));
  assert.ok(fnBody.includes("const advanced = advanceActNowSession(session!);"));
  assert.ok(fnBody.includes('if (mode === "feel" || mode === "arc_urge_acceptance") void resolveArcFeelKeyAndPrefill(advanced);'));
  assert.ok(fnBody.includes("else setSession(advanced);"));
});

test("resolveArcFeelKeyAndPrefill resolves the scoping key via resolveArcFeelKey for EVERY mode that calls it (feel/arc_urge_acceptance), but only continues into the whole-exercise SavedArcExercise prefill (savedArcExercisesForFeeling) for mode === \"feel\" -- mirroring the mount effect's own task-mode prefill, just triggered reactively, and never creating an 'arc_feel'-sourced saved exercise under the acceptance track's own feelingKey", () => {
  const fnIndex = screen.indexOf("async function resolveArcFeelKeyAndPrefill(");
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }\n", fnIndex + 10));
  assert.ok(fnBody.includes("const key = resolveArcFeelKey(advanced.unpleasantFeelingName);"));
  assert.ok(fnBody.includes("setFeelingKey(key);"));
  assert.ok(fnBody.includes('if (mode !== "feel") {\n      setSession(advanced);\n      return;\n    }'));
  assert.ok(fnBody.includes("const allExercises = await loadSavedArcExercises();"));
  assert.ok(fnBody.includes("const preferred = resolvePreferredSavedArcExercise(savedArcExercisesForFeeling(allExercises, key));"));
  assert.ok(fnBody.includes("setSession(applySavedArcExerciseToSession(advanced, preferred));"));
  assert.ok(fnBody.includes("setPrefillSource(preferred);"));
  assert.ok(fnBody.includes("setSession(advanced);"), "falls back to the plain advanced session when no preferred exercise exists for this key yet");
});

test("renderGoalFeeling's preference-boost sort prioritizes the capability track's own flat tier first, then the feeling-scoped boost (mode === \"feel\" && feelingKey), then the task-scoped one, falling back further to the plain catalog order for neither -- each against feelingCatalog, never the plain SUPPORTIVE_FEELINGS literal, so the mode-aware catalog swap is never bypassed", () => {
  const fnIndex = screen.indexOf("function renderGoalFeeling()");
  // Contextual Learning + ARC Urge task, Part C step 5 / Part D step 4
  // / Part D step 5: widened (1100 -> 2100 -> 2300 -> 2400) for the new
  // mode-aware feelingCatalog resolution (now a 3-way ternary incl.
  // SELF_ACCEPTANCE_FEELINGS) + the capability track's own flat boost
  // tier + the acceptance track's own feeling-scoped boost tier
  // (urge_acceptance_positive_feeling), all inserted before the
  // feel-mode feeling-scoped tier this test originally anchored on.
  const fnBody = screen.slice(fnIndex, fnIndex + 2400);
  assert.ok(
    fnBody.includes(
      'const feelingCatalog = mode === "arc_urge_capability" ? CAPABILITY_FEELINGS : mode === "arc_urge_acceptance" ? SELF_ACCEPTANCE_FEELINGS : SUPPORTIVE_FEELINGS;'
    )
  );
  assert.ok(fnBody.includes('sortByPreferenceBoost(feelingCatalog, bodyLanguagePrefs, "urge_capability_positive_feeling", (entry) => entry.key)'));
  assert.ok(fnBody.includes('mode === "arc_urge_acceptance" && feelingKey'));
  assert.ok(fnBody.includes('sortScopedByPreferenceBoost(feelingCatalog, bodyLanguagePrefs, "urge_acceptance_positive_feeling", { kind: "feeling", id: feelingKey }, (entry) => entry.key)'));
  assert.ok(fnBody.includes('mode === "feel" && feelingKey'));
  assert.ok(fnBody.includes('sortScopedByPreferenceBoost(feelingCatalog, bodyLanguagePrefs, "feel_positive_feeling", { kind: "feeling", id: feelingKey }, (entry) => entry.key)'));
  assert.ok(fnBody.includes("taskIdentityId"));
  assert.ok(fnBody.includes('sortScopedByPreferenceBoost(feelingCatalog, bodyLanguagePrefs, "task_positive_feeling", { kind: "task", id: taskIdentityId }, (entry) => entry.key)'));
  assert.ok(fnBody.includes(": feelingCatalog;"));
});

// --- ARC Urge self-acceptance track, Part D step 4: mode-aware copy ---

test("renderUnpleasantFeelingName swaps in SELF_CRITICISM_FEELINGS for mode === \"arc_urge_acceptance\", never UNPLEASANT_FEELINGS/customUnpleasantFeelings -- and a custom addition in this mode is never persisted via addCustomUnpleasantFeeling, keeping the two catalogs' own contexts fully independent", () => {
  const fnIndex = screen.indexOf("function renderUnpleasantFeelingName()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("function renderAcceptanceChoice", fnIndex));
  assert.ok(fnBody.includes('const isSelfAcceptance = mode === "arc_urge_acceptance";'));
  assert.ok(
    fnBody.includes(
      "const allLabels = isSelfAcceptance\n      ? SELF_CRITICISM_FEELINGS.map((entry) => entry.label)\n      : [...UNPLEASANT_FEELINGS.map((entry) => entry.label), ...customUnpleasantFeelings];"
    )
  );
  assert.ok(fnBody.includes("if (!isSelfAcceptance) void addCustomUnpleasantFeeling(label).then((updatedList) => setCustomUnpleasantFeelings(updatedList));"));
});

// --- ARC Urge self-acceptance track, Part D step 5: supportive-action + positive-feeling wiring ---

test("the goal_feeling auto-select effect's new arc_urge_acceptance branch tries ONLY urge_acceptance_positive_feeling (scoped by feelingKey) against SELF_ACCEPTANCE_FEELINGS, with no further fallback tier, and is a sibling of (never inside) the capability track's own flat branch", () => {
  const effectIndex = screen.indexOf('if (enteringStep === "goal_feeling" && !autoSelectedFeelingAppliedRef.current) {');
  const effectBody = screen.slice(effectIndex, screen.indexOf('if (enteringStep === "choose_body_language"', effectIndex));
  assert.ok(effectBody.includes('} else if (mode === "arc_urge_acceptance") {'));
  const acceptanceBranchIndex = effectBody.indexOf('} else if (mode === "arc_urge_acceptance") {');
  const acceptanceBranchBody = effectBody.slice(acceptanceBranchIndex, effectBody.indexOf("} else {", acceptanceBranchIndex));
  assert.ok(
    acceptanceBranchBody.includes(
      'resolveScopedAutoSelectedByPreference(SELF_ACCEPTANCE_FEELINGS, loaded, "urge_acceptance_positive_feeling", { kind: "feeling", id: feelingKey }, (entry) => entry.key)'
    )
  );
  assert.ok(acceptanceBranchBody.includes("const winner = feelingKey"));
  assert.ok(acceptanceBranchBody.includes("if (winner) updateSession((current) => setFeelingSelection(current, winner.key, null));"));
});

test("finishArcUrgeAcceptanceFlow exists, mirrors finishArcUrgeCapabilityFlow's own exit shape (resetPerPracticeState + router.back(), no ARC Manifest, no SavedArcExercise save/prefill), and is wired as the feedback screen's own continue handler for mode arc_urge_acceptance", () => {
  const fnIndex = screen.indexOf("function finishArcUrgeAcceptanceFlow()");
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
  assert.ok(fnBody.includes("resetPerPracticeState();"));
  assert.ok(fnBody.includes("router.back();"));
  assert.ok(!fnBody.includes("SavedArcExercise"), "this track never saves/prefills a whole-exercise SavedArcExercise, unlike finishArcFeelFlow");
  assert.ok(screen.includes("finishArcUrgeAcceptanceFlow"));
});

test("the feedback screen's usedFeelingLabel is now a 3-way mode-aware resolver (capability/acceptance/default), fixing a latent gap where a capability- or acceptance-track feeling key previously always looked up SUPPORTIVE_FEELINGS and silently fell back to the raw internal key", () => {
  const phaseIndex = screen.indexOf('if (phase === "feedback" && session) {');
  const phaseBody = screen.slice(phaseIndex, phaseIndex + 1400);
  assert.ok(
    phaseBody.includes(
      'const usedFeelingCatalogKey: FeelingCatalogKey =\n      mode === "arc_urge_capability" ? "capability" : mode === "arc_urge_acceptance" ? "selfAcceptance" : "supportive";\n    const usedFeelingLabel = resolveFeelingLabel(usedFeelingCatalogKey, session.selectedFeeling, session.customFeelingText);'
    )
  );
});

test("isAcceptancePositiveFeelingLiked reads the urge_acceptance_positive_feeling category scoped by feelingKey via isFeelingPreferenceLiked, guarded on a non-null feelingKey -- mirrors isCapabilityPositiveFeelingLiked's own shape but feeling-scoped instead of flat", () => {
  const phaseIndex = screen.indexOf('if (phase === "feedback" && session) {');
  const phaseBody = screen.slice(phaseIndex, phaseIndex + 5500);
  assert.ok(
    phaseBody.includes(
      'const isAcceptancePositiveFeelingLiked = (componentId: string) => !!feelingKey && isScopedPreferenceLiked(taskComponentPrefs, "urge_acceptance_positive_feeling", { kind: "feeling", id: feelingKey }, componentId);'
    )
  );
});

test("renderBodyLanguagePicker's preference-boost sort has the identical priority (feeling-scoped > task-scoped > plain global) for the regulation slot, applied strictly AFTER resolveEligibleBodyLanguageOptions' own eligibility filtering -- never changing which options are eligible, only their order; MethodUnify task: the feeling-scoped tier applies to mode \"task\" too via resolveArcFeelKey, and the positive slot's own posfeel_body_language tier lives in the same generic, slot-parameterized function", () => {
  const fnIndex = screen.indexOf('function renderBodyLanguagePicker(slot: "regulation" | "positive")');
  const fnBody = screen.slice(fnIndex, fnIndex + 2200);
  assert.ok(fnBody.includes("const eligibleOptions = resolveEligibleBodyLanguageOptions(session!.contractionRegions);"));
  assert.ok(fnBody.includes('const negativeFeelingKey = mode === "feel" || mode === "arc_urge_acceptance" ? feelingKey : resolveArcFeelKey(session!.unpleasantFeelingName);'));
  assert.ok(fnBody.includes('sortScopedByPreferenceBoost(eligibleOptions, bodyLanguagePrefs, "feel_body_language", { kind: "feeling", id: negativeFeelingKey }, (option) => option.id)'));
  assert.ok(fnBody.includes('sortScopedByPreferenceBoost(eligibleOptions, bodyLanguagePrefs, "task_body_language", { kind: "task", id: taskIdentityId }, (option) => option.id)'));
  assert.ok(fnBody.includes('sortByPreferenceBoost(eligibleOptions, bodyLanguagePrefs, "body_language")'));
  assert.ok(fnBody.includes('"posfeel_body_language"'));
});

test("ActNowCircleStepRenderer accepts an optional mode prop defaulting to \"task\" -- every existing caller (ARC Behaviour's own reuse included) is unaffected, and ActNowFlowScreen passes its own mode through to it", () => {
  assert.ok(circleStepRenderer.includes('mode?: "task" | "feel" | "arc_urge_capability" | "arc_urge_acceptance";'));
  assert.ok(circleStepRenderer.includes('mode = "task",'));
  const callIndex = screen.indexOf("<ActNowCircleStepRenderer");
  const callBody = screen.slice(callIndex, screen.indexOf("/>", callIndex));
  assert.ok(callBody.includes("mode={mode}"));
});

test("finishArcFeelFlow creates/updates this run's own feeling-scoped SavedArcExercise (source \"arc_feel\", mirroring startSmallActionTimer's exact unedited/edited/fresh logic via the SAME shared resolveComparableExerciseFields helper), consumes pendingWholeExerciseLikePromotion, then resets per-practice state and navigates back -- never phase-transitioning into ARC Manifest or the short-action timer", () => {
  const fnIndex = screen.indexOf("async function finishArcFeelFlow()");
  assert.ok(fnIndex !== -1);
  const fnBody = screen.slice(fnIndex, screen.indexOf("\n  async function", fnIndex + 50));
  assert.ok(fnBody.includes("if (session && feelingKey) {"));
  assert.ok(fnBody.includes("resolveComparableExerciseFields(session)"));
  assert.ok(fnBody.includes("resolveComparableExerciseFields(prefillSource)"));
  assert.ok(fnBody.includes("updated = incrementSavedArcExerciseUsage(prefillSource, nowIso);"));
  assert.ok(fnBody.includes('createSavedArcExerciseFromSession(session, prefillSource.id, "arc_feel", nowIso, { feelingKey });'));
  assert.ok(fnBody.includes('createSavedArcExerciseFromSession(session, generateSavedArcExerciseId(), "arc_feel", nowIso, { feelingKey });'));
  assert.ok(fnBody.includes("if (pendingWholeExerciseLikePromotion) {"));
  assert.ok(fnBody.includes("updated = setSavedArcExerciseLiked(updated, true, nowIso);"));
  assert.ok(fnBody.includes("setPendingWholeExerciseLikePromotion(false);"));
  assert.ok(fnBody.includes("await saveSavedArcExercises(upsertSavedArcExerciseInList(allExercises, updated));"));
  assert.ok(fnBody.includes("resetPerPracticeState();"));
  assert.ok(fnBody.includes("router.back();"));
  assert.ok(!fnBody.includes("setPhase("), "must never transition into any further phase -- ARC Feel simply ends here");
  assert.ok(!fnBody.includes("continuePastFeedbackAsync"));
});

test("resolveComparableExerciseFields is a single shared helper (module-level, outside the component) used by BOTH startSmallActionTimer (task mode) and finishArcFeelFlow (feel mode) -- never two separate, duplicated comparator implementations", () => {
  const defIndex = screen.indexOf("function resolveComparableExerciseFields(");
  assert.ok(defIndex !== -1);
  const occurrences = [...screen.matchAll(/resolveComparableExerciseFields\(/g)];
  // 1 definition + 2 call-sites (each passed twice, session and prefillSource) in startSmallActionTimer, + 2 call-sites in finishArcFeelFlow = 1 + 2 + 2 = 5.
  assert.equal(occurrences.length, 5, "exactly one definition and two call sites (each comparing session vs. prefillSource)");
});

test("the /arc-feel route is registered and the thin route wrapper never reads or passes taskId/returnTo/arcFocusPracticeId/enjoyActionText -- ARC Feel is never tied to any task. Automatic Preference Learning task: supportiveActionCommand is the ONE param this route now reads -- never a task-scoping param, so it doesn't change this route's own param-less-for-task-scoping character", () => {
  assert.match(layout, /<Stack\.Screen name="arc-feel"/);
  assert.match(route, /import ActNowFlowScreen from "\.\.\/live\/ActNowFlowScreen\.tsx";/);
  assert.ok(route.includes('<ActNowFlowScreen mode="feel" supportiveActionCommand={supportiveActionCommand ?? null} />'));
  assert.ok(route.includes("const { supportiveActionCommand } = useLocalSearchParams<{ supportiveActionCommand?: \"pause\" | \"resume\" | \"finish\" }>();"));
  for (const taskFlavoredParam of ["taskId", "returnTo", "arcFocusPracticeId", "enjoyActionText", "needArcAlertClear"]) {
    assert.ok(!route.includes(taskFlavoredParam), `app/arc-feel.tsx must never reference ${taskFlavoredParam} -- it has no task to scope to`);
  }
});
