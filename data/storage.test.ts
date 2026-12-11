import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * data/storage.test.ts
 *
 * ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 4:
 * source-text regression guard for data/storage.ts's own
 * AsyncStorage-backed SavedArcExercise store + its one-time, lazy,
 * non-destructive migration off the legacy ActNowSnapshot store -- same
 * "not callable from a plain `node --test` run, source-text only"
 * convention data/taskReflection.test.ts already established for every
 * data/*.ts AsyncStorage-orchestration file in this codebase. The pure
 * SavedArcExercise model itself (createSavedArcExerciseFromSession,
 * normalizeSavedArcExercise, fromLegacyActNowSnapshot, etc.) is fully
 * exercised in arc/savedArcExercise.test.ts.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const storageModule = readSource("data/storage.ts");

function sliceFunctionBody(moduleSource: string, fnSignature: string, maxLength = 1200): string {
  const index = moduleSource.indexOf(fnSignature);
  assert.ok(index !== -1, `expected to find "${fnSignature}" in the module source`);
  return moduleSource.slice(index, index + maxLength);
}

test("SavedArcExercise has its own dedicated storage key, completely separate from the legacy ActNowSnapshot store", () => {
  assert.match(storageModule, /const SAVED_ARC_EXERCISES_KEY = "archi\.savedArcExercises\.v1";/);
  assert.match(storageModule, /export async function loadSavedArcExercises\(\): Promise<SavedArcExercise\[\]>/);
  assert.match(storageModule, /export async function saveSavedArcExercises\(exercises: SavedArcExercise\[\]\): Promise<void>/);
});

test("loadSavedArcExercises distinguishes a never-migrated key (AsyncStorage returns null) from a migrated-but-genuinely-empty one (a present, parseable \"[]\") by checking `raw !== null`, never a falsy/truthy check that would re-run migration on an empty list", () => {
  const fnBody = sliceFunctionBody(storageModule, "export async function loadSavedArcExercises(): Promise<SavedArcExercise[]> {");
  assert.ok(fnBody.includes("const raw = await AsyncStorage.getItem(SAVED_ARC_EXERCISES_KEY);"));
  assert.ok(fnBody.includes("if (raw !== null) {"), "must distinguish null (never migrated) from a present empty-array string, not use a bare `if (!raw)` style check");
});

test("loadSavedArcExercises's migration branch reuses the EXISTING loadActNowSnapshots() (never re-parses ACT_NOW_SNAPSHOTS_KEY itself) and converts via arc/savedArcExercise.ts's own fromLegacyActNowSnapshot, filtering out every null (a legacy taskId: null snapshot never converts)", () => {
  const fnBody = sliceFunctionBody(storageModule, "export async function loadSavedArcExercises(): Promise<SavedArcExercise[]> {");
  assert.ok(fnBody.includes("const legacySnapshots = await loadActNowSnapshots();"));
  assert.ok(fnBody.includes("fromLegacyActNowSnapshot(snapshot, now)"));
  assert.ok(fnBody.includes("filter((entry): entry is SavedArcExercise => entry !== null)"));
});

test("loadSavedArcExercises writes the migrated (possibly empty) list back via saveSavedArcExercises exactly once, and NEVER writes to or deletes ACT_NOW_SNAPSHOTS_KEY anywhere in its own body -- the legacy store is read-only, forever, per the plan's own explicit non-destructive-migration requirement", () => {
  const fnBody = sliceFunctionBody(storageModule, "export async function loadSavedArcExercises(): Promise<SavedArcExercise[]> {");
  assert.ok(fnBody.includes("await saveSavedArcExercises(migrated);"));
  assert.ok(!fnBody.includes("AsyncStorage.setItem(ACT_NOW_SNAPSHOTS_KEY"), "loadSavedArcExercises must never write to the legacy snapshot key");
  assert.ok(!fnBody.includes("AsyncStorage.removeItem(ACT_NOW_SNAPSHOTS_KEY"), "loadSavedArcExercises must never delete the legacy snapshot key");
});

test("saveSavedArcExercises is a plain whole-array write, mirroring saveTaskEnjoyableActions's own exact convention", () => {
  const fnBody = sliceFunctionBody(storageModule, "export async function saveSavedArcExercises(exercises: SavedArcExercise[]): Promise<void> {", 200);
  assert.ok(fnBody.includes("await AsyncStorage.setItem(SAVED_ARC_EXERCISES_KEY, JSON.stringify(exercises));"));
});

test("the existing ActNowSnapshot store's own functions (loadActNowSnapshots/upsertActNowSnapshotEntry/deleteActNowSnapshotEntry/ACT_NOW_SNAPSHOTS_KEY) are completely untouched by this stage -- still present, unmodified", () => {
  assert.match(storageModule, /const ACT_NOW_SNAPSHOTS_KEY = "archi\.actNowSnapshots\.v1";/);
  assert.match(storageModule, /export async function loadActNowSnapshots\(\): Promise<ActNowSnapshot\[\]>/);
  assert.match(storageModule, /export async function upsertActNowSnapshotEntry\(snapshot: ActNowSnapshot\): Promise<void>/);
  assert.match(storageModule, /export async function deleteActNowSnapshotEntry\(id: string\): Promise<void>/);
});

// --- Need ARC: Adaptive Habit Preparation & Task Support task: the unpleasant_feeling_name step's own trainee-grown vocabulary ---

test("custom unpleasant feelings have their own dedicated storage key, a plain load/save pair, and an append-and-dedupe helper", () => {
  assert.match(storageModule, /const CUSTOM_UNPLEASANT_FEELINGS_KEY = "archi\.customUnpleasantFeelings\.v1";/);
  assert.match(storageModule, /export async function loadCustomUnpleasantFeelings\(\): Promise<string\[\]>/);
  assert.match(storageModule, /export async function saveCustomUnpleasantFeelings\(labels: string\[\]\): Promise<void>/);
  assert.match(storageModule, /export async function addCustomUnpleasantFeeling\(label: string\): Promise<string\[\]>/);
});

test("addCustomUnpleasantFeeling trims, skips a blank label without writing, and dedupes case-insensitively against the existing list rather than always appending", () => {
  const fnBody = sliceFunctionBody(storageModule, "export async function addCustomUnpleasantFeeling(label: string): Promise<string[]> {", 600);
  assert.ok(fnBody.includes("const trimmed = label.trim();"));
  assert.ok(fnBody.includes("if (!trimmed) return loadCustomUnpleasantFeelings();"));
  assert.ok(fnBody.includes('if (existing.some((entry) => entry.toLowerCase() === trimmed.toLowerCase())) return existing;'));
  assert.ok(fnBody.includes("await saveCustomUnpleasantFeelings(updated);"));
});

// --- Contextual Learning + ARC Urge task, Part C step 3: the "which need is the urge trying to answer?" step's own trainee-grown vocabulary ---

test("custom needs have their own dedicated storage key, a plain load/save pair, and an append-and-dedupe helper, mirroring custom unpleasant feelings' exact convention", () => {
  assert.match(storageModule, /const CUSTOM_NEEDS_KEY = "archi\.customNeeds\.v1";/);
  assert.match(storageModule, /export async function loadCustomNeeds\(\): Promise<string\[\]>/);
  assert.match(storageModule, /export async function saveCustomNeeds\(labels: string\[\]\): Promise<void>/);
  assert.match(storageModule, /export async function addCustomNeed\(label: string\): Promise<string\[\]>/);
});

test("addCustomNeed trims, skips a blank label without writing, and dedupes case-insensitively against the existing list rather than always appending", () => {
  const fnBody = sliceFunctionBody(storageModule, "export async function addCustomNeed(label: string): Promise<string[]> {", 600);
  assert.ok(fnBody.includes("const trimmed = label.trim();"));
  assert.ok(fnBody.includes("if (!trimmed) return loadCustomNeeds();"));
  assert.ok(fnBody.includes('if (existing.some((entry) => entry.toLowerCase() === trimmed.toLowerCase())) return existing;'));
  assert.ok(fnBody.includes("await saveCustomNeeds(updated);"));
});

// --- Automatic Preference Learning task: FeelSupportiveAction's own store ---

test("FeelSupportiveAction has its own dedicated storage key, completely separate from TaskEnjoyableAction's own -- a load/save pair following the exact same template", () => {
  assert.match(storageModule, /const FEEL_SUPPORTIVE_ACTIONS_KEY = "archi\.feelSupportiveActions\.v1";/);
  assert.match(storageModule, /export async function loadFeelSupportiveActions\(\): Promise<FeelSupportiveAction\[\]>/);
  assert.match(storageModule, /export async function saveFeelSupportiveActions\(actions: FeelSupportiveAction\[\]\): Promise<void>/);
});

test("loadFeelSupportiveActions returns [] when nothing has ever been saved, never throwing, and normalizes every parsed entry via normalizeFeelSupportiveAction, mirroring loadTaskEnjoyableActions's own exact shape", () => {
  const fnBody = sliceFunctionBody(storageModule, "export async function loadFeelSupportiveActions(): Promise<FeelSupportiveAction[]> {", 600);
  assert.ok(fnBody.includes("const raw = await AsyncStorage.getItem(FEEL_SUPPORTIVE_ACTIONS_KEY);"));
  assert.ok(fnBody.includes("if (!raw) return [];"));
  assert.ok(fnBody.includes("return Array.isArray(parsed) ? parsed.map(normalizeFeelSupportiveAction) : [];"));
  assert.ok(fnBody.includes("console.warn("), "a parse failure must warn and return [] rather than crash");
});

test("saveFeelSupportiveActions is a plain whole-array write, mirroring saveTaskEnjoyableActions's own exact convention", () => {
  const fnBody = sliceFunctionBody(storageModule, "export async function saveFeelSupportiveActions(actions: FeelSupportiveAction[]): Promise<void> {", 200);
  assert.ok(fnBody.includes("await AsyncStorage.setItem(FEEL_SUPPORTIVE_ACTIONS_KEY, JSON.stringify(actions));"));
});

// --- Contextual Learning + ARC Urge task, Part C step 4: NeedAnsweringAction's own store ---

test("NeedAnsweringAction has its own dedicated storage key, completely separate from FeelSupportiveAction's own -- a load/save pair following the exact same template", () => {
  assert.match(storageModule, /const NEED_ANSWERING_ACTIONS_KEY = "archi\.needAnsweringActions\.v1";/);
  assert.match(storageModule, /export async function loadNeedAnsweringActions\(\): Promise<NeedAnsweringAction\[\]>/);
  assert.match(storageModule, /export async function saveNeedAnsweringActions\(actions: NeedAnsweringAction\[\]\): Promise<void>/);
});

test("loadNeedAnsweringActions returns [] when nothing has ever been saved, never throwing, and normalizes every parsed entry via normalizeNeedAnsweringAction, mirroring loadFeelSupportiveActions's own exact shape", () => {
  const fnBody = sliceFunctionBody(storageModule, "export async function loadNeedAnsweringActions(): Promise<NeedAnsweringAction[]> {", 600);
  assert.ok(fnBody.includes("const raw = await AsyncStorage.getItem(NEED_ANSWERING_ACTIONS_KEY);"));
  assert.ok(fnBody.includes("if (!raw) return [];"));
  assert.ok(fnBody.includes("return Array.isArray(parsed) ? parsed.map(normalizeNeedAnsweringAction) : [];"));
  assert.ok(fnBody.includes("console.warn("), "a parse failure must warn and return [] rather than crash");
});

test("saveNeedAnsweringActions is a plain whole-array write, mirroring saveFeelSupportiveActions's own exact convention", () => {
  const fnBody = sliceFunctionBody(storageModule, "export async function saveNeedAnsweringActions(actions: NeedAnsweringAction[]): Promise<void> {", 200);
  assert.ok(fnBody.includes("await AsyncStorage.setItem(NEED_ANSWERING_ACTIONS_KEY, JSON.stringify(actions));"));
});

// --- Contextual Learning + ARC Urge task, Part C step 7: NeedAnsweringActionTimerRun's own single slot ---

test("NeedAnsweringActionTimerRun has its own dedicated single-slot storage key, completely separate from ACT_NOW_SMALL_ACTION_TIMER_KEY -- a load/save/clear set mirroring loadActNowSmallActionTimerRun's own exact template", () => {
  assert.match(storageModule, /const NEED_ANSWERING_ACTION_TIMER_KEY = "archi\.needAnsweringActionTimer\.v1";/);
  assert.match(storageModule, /export async function loadNeedAnsweringActionTimerRun\(\): Promise<NeedAnsweringActionTimerRun \| null>/);
  assert.match(storageModule, /export async function saveNeedAnsweringActionTimerRun\(run: NeedAnsweringActionTimerRun\): Promise<void>/);
  assert.match(storageModule, /export async function clearNeedAnsweringActionTimerRun\(\): Promise<void>/);
});

test("loadNeedAnsweringActionTimerRun returns null when nothing has ever been saved, never throwing on invalid JSON, mirroring loadActNowSmallActionTimerRun's own exact shape", () => {
  const fnBody = sliceFunctionBody(storageModule, "export async function loadNeedAnsweringActionTimerRun(): Promise<NeedAnsweringActionTimerRun | null> {", 600);
  assert.ok(fnBody.includes("const raw = await AsyncStorage.getItem(NEED_ANSWERING_ACTION_TIMER_KEY);"));
  assert.ok(fnBody.includes("if (!raw) return null;"));
  assert.ok(fnBody.includes("return JSON.parse(raw) as NeedAnsweringActionTimerRun;"));
  assert.ok(fnBody.includes("console.warn("), "a parse failure must warn and return null rather than crash");
});

test("saveNeedAnsweringActionTimerRun is a plain single-object write, and clearNeedAnsweringActionTimerRun removes the key entirely -- mirroring saveActNowSmallActionTimerRun/clearActNowSmallActionTimerRun's own exact convention", () => {
  const saveBody = sliceFunctionBody(storageModule, "export async function saveNeedAnsweringActionTimerRun(run: NeedAnsweringActionTimerRun): Promise<void> {", 200);
  assert.ok(saveBody.includes("await AsyncStorage.setItem(NEED_ANSWERING_ACTION_TIMER_KEY, JSON.stringify(run));"));
  const clearBody = sliceFunctionBody(storageModule, "export async function clearNeedAnsweringActionTimerRun(): Promise<void> {", 150);
  assert.ok(clearBody.includes("await AsyncStorage.removeItem(NEED_ANSWERING_ACTION_TIMER_KEY);"));
});

// --- ARC Strategy task: ArcStrategy + ArcStrategyStage's own stores ---

test("ArcStrategy has its own dedicated storage key, a load/save/get/upsert/delete set mirroring loadPersonalDevelopmentPrograms's own exact template", () => {
  assert.match(storageModule, /const ARC_STRATEGIES_KEY = "archi\.arcStrategies\.v1";/);
  assert.match(storageModule, /export async function loadArcStrategies\(\): Promise<ArcStrategy\[\]>/);
  assert.match(storageModule, /export async function saveArcStrategies\(strategies: ArcStrategy\[\]\): Promise<void>/);
  assert.match(storageModule, /export async function getArcStrategy\(id: string\): Promise<ArcStrategy \| null>/);
  assert.match(storageModule, /export async function upsertArcStrategy\(strategy: ArcStrategy\): Promise<void>/);
  assert.match(storageModule, /export async function deleteArcStrategy\(id: string\): Promise<void>/);
});

test("loadArcStrategies returns [] when nothing has ever been saved, never throwing, and normalizes every parsed entry via normalizeArcStrategy", () => {
  const fnBody = sliceFunctionBody(storageModule, "export async function loadArcStrategies(): Promise<ArcStrategy[]> {", 600);
  assert.ok(fnBody.includes("const raw = await AsyncStorage.getItem(ARC_STRATEGIES_KEY);"));
  assert.ok(fnBody.includes("if (!raw) return [];"));
  assert.ok(fnBody.includes("return Array.isArray(parsed) ? parsed.map(normalizeArcStrategy) : [];"));
  assert.ok(fnBody.includes("console.warn("), "a parse failure must warn and return [] rather than crash");
});

test("saveArcStrategies is a plain whole-array write", () => {
  const fnBody = sliceFunctionBody(storageModule, "export async function saveArcStrategies(strategies: ArcStrategy[]): Promise<void> {", 200);
  assert.ok(fnBody.includes("await AsyncStorage.setItem(ARC_STRATEGIES_KEY, JSON.stringify(strategies));"));
});

test("upsertArcStrategy/deleteArcStrategy read-modify-write through the pure arc/arcStrategy.ts helpers, never duplicating that logic inline", () => {
  const upsertBody = sliceFunctionBody(storageModule, "export async function upsertArcStrategy(strategy: ArcStrategy): Promise<void> {", 250);
  assert.ok(upsertBody.includes("upsertArcStrategyInList(strategies, strategy)"));
  const deleteBody = sliceFunctionBody(storageModule, "export async function deleteArcStrategy(id: string): Promise<void> {", 250);
  assert.ok(deleteBody.includes("deleteArcStrategyFromList(strategies, id)"));
});

test("ArcStrategyStage has its own dedicated storage key, completely separate from ArcStrategy's own, same load/save/get/upsert/delete set", () => {
  assert.match(storageModule, /const ARC_STRATEGY_STAGES_KEY = "archi\.arcStrategyStages\.v1";/);
  assert.match(storageModule, /export async function loadArcStrategyStages\(\): Promise<ArcStrategyStage\[\]>/);
  assert.match(storageModule, /export async function saveArcStrategyStages\(stages: ArcStrategyStage\[\]\): Promise<void>/);
  assert.match(storageModule, /export async function getArcStrategyStage\(id: string\): Promise<ArcStrategyStage \| null>/);
  assert.match(storageModule, /export async function upsertArcStrategyStage\(stage: ArcStrategyStage\): Promise<void>/);
  assert.match(storageModule, /export async function deleteArcStrategyStage\(id: string\): Promise<void>/);
});

test("loadArcStrategyStages returns [] when nothing has ever been saved, never throwing, and normalizes every parsed entry via normalizeArcStrategyStage", () => {
  const fnBody = sliceFunctionBody(storageModule, "export async function loadArcStrategyStages(): Promise<ArcStrategyStage[]> {", 600);
  assert.ok(fnBody.includes("const raw = await AsyncStorage.getItem(ARC_STRATEGY_STAGES_KEY);"));
  assert.ok(fnBody.includes("if (!raw) return [];"));
  assert.ok(fnBody.includes("return Array.isArray(parsed) ? parsed.map(normalizeArcStrategyStage) : [];"));
});

// --- ARC Strategy task, Stage 6: ArcStrategyTodoItem + ArcStrategyTodoCompletion's own stores ---

test("ArcStrategyTodoItem has its own dedicated storage key, a load/save/upsert/delete set mirroring ArcStrategy's own template", () => {
  assert.match(storageModule, /const ARC_STRATEGY_TODO_ITEMS_KEY = "archi\.arcStrategyTodoItems\.v1";/);
  assert.match(storageModule, /export async function loadArcStrategyTodoItems\(\): Promise<ArcStrategyTodoItem\[\]>/);
  assert.match(storageModule, /export async function saveArcStrategyTodoItems\(items: ArcStrategyTodoItem\[\]\): Promise<void>/);
  assert.match(storageModule, /export async function upsertArcStrategyTodoItem\(item: ArcStrategyTodoItem\): Promise<void>/);
  assert.match(storageModule, /export async function deleteArcStrategyTodoItem\(id: string\): Promise<void>/);
});

test("loadArcStrategyTodoItems returns [] when nothing has ever been saved, never throwing, and normalizes every parsed entry via normalizeArcStrategyTodoItem", () => {
  const fnBody = sliceFunctionBody(storageModule, "export async function loadArcStrategyTodoItems(): Promise<ArcStrategyTodoItem[]> {", 600);
  assert.ok(fnBody.includes("const raw = await AsyncStorage.getItem(ARC_STRATEGY_TODO_ITEMS_KEY);"));
  assert.ok(fnBody.includes("if (!raw) return [];"));
  assert.ok(fnBody.includes("return Array.isArray(parsed) ? parsed.map(normalizeArcStrategyTodoItem) : [];"));
});

test("ArcStrategyTodoCompletion has its own dedicated, append-only storage key, mirroring loadTaskOccurrenceCompletions/appendTaskOccurrenceCompletion's exact shape", () => {
  assert.match(storageModule, /const ARC_STRATEGY_TODO_COMPLETIONS_KEY = "archi\.arcStrategyTodoCompletions\.v1";/);
  assert.match(storageModule, /export async function loadArcStrategyTodoCompletions\(\): Promise<ArcStrategyTodoCompletion\[\]>/);
  assert.match(storageModule, /export async function appendArcStrategyTodoCompletion\(entry: ArcStrategyTodoCompletion\): Promise<void>/);
});

test("appendArcStrategyTodoCompletion only ever pushes -- it reads the full existing list, pushes the new entry, and writes back, never removing or rewriting an earlier entry", () => {
  const fnBody = sliceFunctionBody(storageModule, "export async function appendArcStrategyTodoCompletion(entry: ArcStrategyTodoCompletion): Promise<void> {", 300);
  assert.ok(fnBody.includes("const existing = await loadArcStrategyTodoCompletions();"));
  assert.ok(fnBody.includes("existing.push(entry);"));
  assert.ok(fnBody.includes("await AsyncStorage.setItem(ARC_STRATEGY_TODO_COMPLETIONS_KEY, JSON.stringify(existing));"));
});

test("Presence/Encoding Upgrade task, Part B: ArcMantra has its own dedicated, UNSCOPED storage key -- shared by Need ARC and ARC Feel, mirroring loadArcBeliefs/upsertArcBelief's exact shape", () => {
  assert.match(storageModule, /const ARC_MANTRAS_KEY = "archi\.arcMantras\.v1";/);
  assert.match(storageModule, /export async function loadArcMantras\(\): Promise<ArcMantra\[\]>/);
  assert.match(storageModule, /export async function saveArcMantras\(mantras: ArcMantra\[\]\): Promise<void>/);
  assert.match(storageModule, /export async function upsertArcMantra\(mantra: ArcMantra\): Promise<void>/);
});

test("loadArcMantras defensively parses and normalizes, returning an empty list rather than crashing on corrupt storage", () => {
  const fnBody = sliceFunctionBody(storageModule, "export async function loadArcMantras(): Promise<ArcMantra[]> {", 500);
  assert.ok(fnBody.includes('const raw = await AsyncStorage.getItem(ARC_MANTRAS_KEY);'));
  assert.ok(fnBody.includes("if (!raw) return [];"));
  assert.ok(fnBody.includes("return Array.isArray(parsed) ? parsed.map(normalizeArcMantra) : [];"));
  assert.ok(fnBody.includes("return [];"));
});

test("upsertArcMantra loads, upserts by id via arc/arcMantra.ts's own upsertArcMantraInList, then saves -- never a destructive overwrite of a different mantra's own row", () => {
  const fnBody = sliceFunctionBody(storageModule, "export async function upsertArcMantra(mantra: ArcMantra): Promise<void> {", 300);
  assert.ok(fnBody.includes("const mantras = await loadArcMantras();"));
  assert.ok(fnBody.includes("await saveArcMantras(upsertArcMantraInList(mantras, mantra));"));
});

test("MethodUnify task, Stage 16: progressive habit-focus state has its own dedicated single-blob storage key, mirroring loadArcAppearanceSettings/saveArcAppearanceSettings's exact shape", () => {
  assert.match(storageModule, /const PROGRESSIVE_HABIT_FOCUS_STATE_KEY = "archi\.progressiveHabitFocusState\.v1";/);
  assert.match(storageModule, /export async function loadProgressiveHabitFocusState\(\): Promise<ProgressiveHabitFocusState>/);
  assert.match(storageModule, /export async function saveProgressiveHabitFocusState\(state: ProgressiveHabitFocusState\): Promise<void>/);
});

test("loadProgressiveHabitFocusState defensively backfills from createDefaultProgressiveHabitFocusState() on a missing or partial stored blob, never throwing", () => {
  const fnBody = sliceFunctionBody(storageModule, "export async function loadProgressiveHabitFocusState(): Promise<ProgressiveHabitFocusState> {", 500);
  assert.ok(fnBody.includes("const raw = await AsyncStorage.getItem(PROGRESSIVE_HABIT_FOCUS_STATE_KEY);"));
  assert.ok(fnBody.includes("...createDefaultProgressiveHabitFocusState()"));
  assert.ok(fnBody.includes(": createDefaultProgressiveHabitFocusState();"));
});

test("MethodUnify task, Stage 23: ArcGymRehearsalLogEntry has its own dedicated, append-only storage key, mirroring loadArcStrategyTodoCompletions/appendArcStrategyTodoCompletion's exact shape", () => {
  assert.match(storageModule, /const ARC_GYM_REHEARSAL_LOG_KEY = "archi\.arcGymRehearsalLog\.v1";/);
  assert.match(storageModule, /export async function loadArcGymRehearsalLog\(\): Promise<ArcGymRehearsalLogEntry\[\]>/);
  assert.match(storageModule, /export async function appendArcGymRehearsalLogEntry\(entry: ArcGymRehearsalLogEntry\): Promise<void>/);
});

test("appendArcGymRehearsalLogEntry only ever pushes -- it reads the full existing log, pushes the new entry, and writes back, never removing or rewriting an earlier entry", () => {
  const fnBody = sliceFunctionBody(storageModule, "export async function appendArcGymRehearsalLogEntry(entry: ArcGymRehearsalLogEntry): Promise<void> {", 300);
  assert.ok(fnBody.includes("const existing = await loadArcGymRehearsalLog();"));
  assert.ok(fnBody.includes("existing.push(entry);"));
  assert.ok(fnBody.includes("await AsyncStorage.setItem(ARC_GYM_REHEARSAL_LOG_KEY, JSON.stringify(existing));"));
});

test("loadArcGymRehearsalLog defensively parses and normalizes, returning an empty list rather than crashing on corrupt storage", () => {
  const fnBody = sliceFunctionBody(storageModule, "export async function loadArcGymRehearsalLog(): Promise<ArcGymRehearsalLogEntry[]> {", 500);
  assert.ok(fnBody.includes("const raw = await AsyncStorage.getItem(ARC_GYM_REHEARSAL_LOG_KEY);"));
  assert.ok(fnBody.includes("if (!raw) return [];"));
  assert.ok(fnBody.includes("return Array.isArray(parsed) ? parsed.map(normalizeArcGymRehearsalLogEntry) : [];"));
  assert.ok(fnBody.includes("return [];"));
});

test("EntryUpgrade task: PausedActNowSession has its own dedicated storage key and a read/write/upsert/clear quartet mirroring this file's other per-taskId lists", () => {
  assert.match(storageModule, /const PAUSED_ACT_NOW_SESSIONS_KEY = "archi\.pausedActNowSessions\.v1";/);
  assert.match(storageModule, /export async function loadPausedActNowSessions\(\): Promise<PausedActNowSession\[\]>/);
  assert.match(storageModule, /export async function savePausedActNowSessions\(all: PausedActNowSession\[\]\): Promise<void>/);
  assert.match(storageModule, /export async function savePausedActNowSession\(taskId: string, session: ActNowSessionState\): Promise<void>/);
  assert.match(storageModule, /export async function loadPausedActNowSession\(taskId: string\): Promise<ActNowSessionState \| null>/);
  assert.match(storageModule, /export async function clearPausedActNowSession\(taskId: string\): Promise<void>/);
});

test("loadPausedActNowSessions defensively parses, returning an empty list (never crashing) on a never-written or corrupt key", () => {
  const fnBody = sliceFunctionBody(storageModule, "export async function loadPausedActNowSessions(): Promise<PausedActNowSession[]> {", 400);
  assert.ok(fnBody.includes("const raw = await AsyncStorage.getItem(PAUSED_ACT_NOW_SESSIONS_KEY);"));
  assert.ok(fnBody.includes("if (!raw) return [];"));
  assert.ok(fnBody.includes("return Array.isArray(parsed) ? parsed : [];"));
});

test("savePausedActNowSession upserts via arc/pausedActNowSession.ts's own pure helper (never a hand-rolled splice), so a second crossover for the same task replaces the first rather than accumulating", () => {
  const fnBody = sliceFunctionBody(storageModule, "export async function savePausedActNowSession(taskId: string, session: ActNowSessionState): Promise<void> {", 300);
  assert.ok(fnBody.includes("const all = await loadPausedActNowSessions();"));
  assert.ok(fnBody.includes("upsertPausedActNowSession(all, { taskId, session, pausedAt: new Date().toISOString() })"));
  assert.ok(fnBody.includes("await savePausedActNowSessions("));
});

test("loadPausedActNowSession returns just this task's own session (or null), never the whole list", () => {
  const fnBody = sliceFunctionBody(storageModule, "export async function loadPausedActNowSession(taskId: string): Promise<ActNowSessionState | null> {", 250);
  assert.ok(fnBody.includes("all.find((entry) => entry.taskId === taskId)?.session ?? null"));
});

test("clearPausedActNowSession removes via removePausedActNowSession (never a filter re-implemented inline), so an untouched task's own paused session survives clearing another's", () => {
  const fnBody = sliceFunctionBody(storageModule, "export async function clearPausedActNowSession(taskId: string): Promise<void> {", 250);
  assert.ok(fnBody.includes("const all = await loadPausedActNowSessions();"));
  assert.ok(fnBody.includes("removePausedActNowSession(all, taskId)"));
});
