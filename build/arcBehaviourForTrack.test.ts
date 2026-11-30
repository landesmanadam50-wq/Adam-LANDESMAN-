import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * build/arcBehaviourForTrack.test.ts
 *
 * ARC Emotion / ARC Motivation Phase 2 task: source-text regression
 * guard for the screens/routes that let a personal track list, pick,
 * and create its own ARC Behaviour (ArcGymSituation) and ARC Success
 * (ArcResultExercise) practice without leaving the track -- same
 * convention as build/arcGymScreens.test.ts. The underlying pure logic
 * (setArcGymSituationOwnerTrack/listArcGymSituationsForTrack/
 * setArcResultExerciseOwnerTrack/listArcResultExercisesForTrack/
 * findEmptyBehaviorSlotIndex/setManifestBehavior) is covered,
 * independently and fully executed, by arc/arcGym.test.ts,
 * arc/arcResult.test.ts and arc/purposeManifest.test.ts.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const situationEditor = readSource("build/ArcGymSituationEditorScreen.tsx");
const resultEditor = readSource("build/ArcGymResultEditorScreen.tsx");
const forTrackScreen = readSource("build/ArcBehaviourForTrackScreen.tsx");
const emotionTrackScreen = readSource("build/ArcEmotionTrackScreen.tsx");
const motivationTrackScreen = readSource("build/ArcMotivationTrackScreen.tsx");
const layout = readSource("app/_layout.tsx");
const situationEditRoute = readSource("app/arc-gym/situation/[id]/edit.tsx");
const resultEditRoute = readSource("app/arc-gym/result/[id]/edit.tsx");
const forTrackRoute = readSource("app/arc-gym/for-track/[trackKind]/[trackId].tsx");

// --- ArcGymSituationEditorScreen: owner-track tagging on creation only ----

test("ArcGymSituationEditorScreen accepts optional ownerTrackKind/ownerTrackId props, defaulting to null -- every pre-existing call site (with neither prop) is byte-for-byte unaffected", () => {
  assert.ok(situationEditor.includes("ownerTrackKind = null,"));
  assert.ok(situationEditor.includes("ownerTrackId = null,"));
  assert.ok(situationEditor.includes('ownerTrackKind?: "emotion" | "motivation" | null;'));
});

test("ArcGymSituationEditorScreen tags a BRAND NEW situation via setArcGymSituationOwnerTrack only when both ownerTrackKind and ownerTrackId are given, and never tags an EDIT of an existing situation", () => {
  const saveIndex = situationEditor.indexOf("async function save()");
  const saveBody = situationEditor.slice(saveIndex, situationEditor.indexOf("\n  }", saveIndex));
  assert.ok(saveBody.includes("if (ownerTrackKind && ownerTrackId) saved = setArcGymSituationOwnerTrack(saved, ownerTrackKind, ownerTrackId, now);"));
  const newBranchIndex = saveBody.indexOf("} else {");
  const editBranchIndex = saveBody.indexOf("if (existing !== null) {");
  const ownerTagIndex = saveBody.indexOf("setArcGymSituationOwnerTrack(saved,");
  assert.ok(editBranchIndex !== -1 && newBranchIndex !== -1 && ownerTagIndex > newBranchIndex, "the owner-track tag must be applied only inside the NEW-situation branch, after the existing/new split");
});

// --- ArcGymResultEditorScreen: owner-track tagging on creation only -------

test("ArcGymResultEditorScreen accepts optional ownerTrackKind/ownerTrackId props, defaulting to null, and tags a BRAND NEW exercise the same way the situation editor does -- never an edit of an existing exercise", () => {
  assert.ok(resultEditor.includes('{ id, ownerTrackKind = null, ownerTrackId = null }'));
  const saveIndex = resultEditor.indexOf("async function save()");
  const saveBody = resultEditor.slice(saveIndex, resultEditor.indexOf("\n  }", saveIndex));
  assert.ok(saveBody.includes("if (ownerTrackKind && ownerTrackId) saved = setArcResultExerciseOwnerTrack(saved, ownerTrackKind, ownerTrackId, now);"));
});

// --- build/ArcBehaviourForTrackScreen.tsx: both entry points share ONE next step ---

test("ArcBehaviourForTrackScreen's 'pick existing behavior' path navigates into the EXISTING situation editor, tagged for this track -- never a second, duplicated creation screen", () => {
  assert.ok(forTrackScreen.includes('pathname: "/arc-gym/situation/[id]/edit"'));
  const pickFnIndex = forTrackScreen.indexOf("function pickExistingBehavior(");
  const pickFnBody = forTrackScreen.slice(pickFnIndex, forTrackScreen.indexOf("\n  }", pickFnIndex));
  assert.ok(pickFnBody.includes("behaviorId: option.behaviorId, manifestId: option.manifestId, ownerTrackKind: trackKind, ownerTrackId: trackId"));
});

test("ArcBehaviourForTrackScreen's 'define a new behavior' path writes into the Manifest via setManifestBehavior/findEmptyBehaviorSlotIndex -- the SAME mechanism ARC GYM's own Manifest already uses -- then lands on the identical next screen as the 'pick existing' path", () => {
  assert.ok(forTrackScreen.includes("findEmptyBehaviorSlotIndex(owned)"));
  assert.ok(forTrackScreen.includes("setManifestBehavior(manifest, index, description, reason, now)"));
  const createFnIndex = forTrackScreen.indexOf("async function createNewBehavior()");
  const createFnBody = forTrackScreen.slice(createFnIndex, forTrackScreen.indexOf("\n  }", createFnIndex));
  assert.ok(createFnBody.includes('pathname: "/arc-gym/situation/[id]/edit"'));
  assert.ok(createFnBody.includes("ownerTrackKind: trackKind, ownerTrackId: trackId"));
});

test("ArcBehaviourForTrackScreen never creates a behavior without the user's own explicit input -- createNewBehavior is a no-op when the description is blank", () => {
  const createFnIndex = forTrackScreen.indexOf("async function createNewBehavior()");
  const createFnBody = forTrackScreen.slice(createFnIndex, forTrackScreen.indexOf("\n  }", createFnIndex));
  assert.ok(createFnBody.includes("if (!newDescription.trim()) return;"));
});

test("ArcBehaviourForTrackScreen lists this track's own existing situations via listArcGymSituationsForTrack, each opening the EXISTING situation detail screen verbatim", () => {
  assert.ok(forTrackScreen.includes("listArcGymSituationsForTrack(allSituations, trackKind, trackId)"));
  assert.ok(forTrackScreen.includes('pathname: "/arc-gym/situation/[id]"'));
});

test("ArcBehaviourForTrackScreen's existing-behavior picker reuses resolveArcGymBehaviorOptions over EVERY manifest -- never a second, track-scoped behavior list, since any Manifest behavior is pickable from any track", () => {
  assert.ok(forTrackScreen.includes("resolveArcGymBehaviorOptions(manifests)"));
});

test("defineNewBehaviorForTrack persists the track's own ownedManifestId only when a NEW manifest was actually created, never on every save -- an existing owned manifest with a free slot is reused in place", () => {
  const fnIndex = forTrackScreen.indexOf("async function defineNewBehaviorForTrack(");
  const fnBody = forTrackScreen.slice(fnIndex, forTrackScreen.indexOf("\nexport default function", fnIndex));
  assert.ok(fnBody.includes("if (isNewManifest) await saveOwnedManifestId(trackKind, trackId, updatedManifest.id);"));
});

// --- app/_layout.tsx + route files -----------------------------------------

test("app/_layout.tsx registers the new /arc-gym/for-track/[trackKind]/[trackId] route", () => {
  assert.ok(layout.includes('name="arc-gym/for-track/[trackKind]/[trackId]"'));
});

test("the situation-edit and result-edit route files forward ownerTrackKind/ownerTrackId through to their screens, defaulting to null when absent (every pre-existing call with neither param is unaffected)", () => {
  assert.ok(situationEditRoute.includes("ownerTrackKind={ownerTrackKind ?? null}"));
  assert.ok(situationEditRoute.includes("ownerTrackId={ownerTrackId ?? null}"));
  assert.ok(resultEditRoute.includes("ownerTrackKind={ownerTrackKind ?? null}"));
  assert.ok(resultEditRoute.includes("ownerTrackId={ownerTrackId ?? null}"));
});

test("the for-track route file renders ArcBehaviourForTrackScreen", () => {
  assert.ok(forTrackRoute.includes("ArcBehaviourForTrackScreen"));
});

// --- ArcEmotionTrackScreen / ArcMotivationTrackScreen: the two new sections ---

for (const [label, screen, trackKind] of [
  ["ArcEmotionTrackScreen", emotionTrackScreen, "emotion"],
  ["ArcMotivationTrackScreen", motivationTrackScreen, "motivation"],
] as const) {
  test(`${label} loads and lists this track's own ARC Behaviour situations and ARC Success exercises via listArcGymSituationsForTrack/listArcResultExercisesForTrack, tagged "${trackKind}"`, () => {
    assert.ok(screen.includes(`listArcGymSituationsForTrack(situations, "${trackKind}", id)`));
    assert.ok(screen.includes(`listArcResultExercisesForTrack(exercises, "${trackKind}", id)`));
  });

  test(`${label} navigates to the shared /arc-gym/for-track picker (tagged "${trackKind}") only after the track itself is saved, never with an unsaved/placeholder track id`, () => {
    const fnIndex = screen.indexOf("async function openBehaviourForTrack()");
    const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
    assert.ok(fnBody.includes("const savedId = await ensureSaved();"));
    assert.ok(fnBody.includes("if (!savedId) return;"));
    assert.ok(fnBody.includes(`trackKind: "${trackKind}", trackId: savedId`));
  });

  test(`${label} creates a new ARC Success exercise via the EXISTING result editor, tagged "${trackKind}", only after the track itself is saved`, () => {
    const fnIndex = screen.indexOf("async function createSuccessExercise()");
    const fnBody = screen.slice(fnIndex, screen.indexOf("\n  }", fnIndex));
    assert.ok(fnBody.includes("const savedId = await ensureSaved();"));
    assert.ok(fnBody.includes('pathname: "/arc-gym/result/[id]/edit"'));
    assert.ok(fnBody.includes(`ownerTrackKind: "${trackKind}", ownerTrackId: savedId`));
  });
}
