/**
 * build/arcTrackSettingsScreens.test.ts
 *
 * ARC Emotion / ARC Motivation personal-track settings task: source-text
 * regression guard for the track-settings screens' own UI wiring --
 * the collapsible-section reorganization (requirement 3), the real
 * body-region pickers (requirement 1), and the ARC Feel/ARC Act
 * progressive-training editor (Part B) -- same convention as
 * build/arcBehaviourForTrack.test.ts/build/arcGymScreens.test.ts. The
 * underlying pure logic is covered, independently and fully executed,
 * by arc/emotionTrack.test.ts, arc/motivationTrack.test.ts,
 * arc/bodyScanSelection.test.ts and arc/progressiveTrainingProgression.test.ts.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

function readSource(relativePath: string): string {
  return readFileSync(fileURLToPath(new URL(`../${relativePath}`, import.meta.url)), "utf8");
}

const emotionTrackScreen = readSource("build/ArcEmotionTrackScreen.tsx");
const motivationTrackScreen = readSource("build/ArcMotivationTrackScreen.tsx");
const collapsibleSection = readSource("build/components/CollapsibleSection.tsx");
const bodyRegionPicker = readSource("build/components/TrackBodyRegionPicker.tsx");
const progressionEditor = readSource("build/components/TrainingProgressionEditor.tsx");

// --- requirement 3: collapsible sections -----------------------------------

test("both track screens wrap their sections in the shared CollapsibleSection component, never a plain always-expanded Text/sectionTitle for a whole section", () => {
  for (const [name, source] of [
    ["ArcEmotionTrackScreen", emotionTrackScreen],
    ["ArcMotivationTrackScreen", motivationTrackScreen],
  ] as const) {
    assert.ok(source.includes('import CollapsibleSection from "./components/CollapsibleSection.tsx"'), `${name} must import the shared component`);
    const sectionCount = [...source.matchAll(/<CollapsibleSection title="/g)].length;
    assert.ok(sectionCount >= 7, `${name} must have at least 7 collapsible sections, found ${sectionCount}`);
  }
});

test("CollapsibleSection defaults closed and only renders its children once opened -- a trainee's first look at the screen is scannable, not a wall of expanded content", () => {
  assert.ok(collapsibleSection.includes("defaultOpen = false"));
  assert.ok(collapsibleSection.includes("{open && <View"));
});

// --- requirement 1: real body-region pickers, reusing BodyMapMagnifier ---

test("both track screens wire InterfererBodyRegionPicker into each interferer/difficulty's own card, and SupportiveOpeningRegionPicker at the track level", () => {
  assert.ok(emotionTrackScreen.includes("<InterfererBodyRegionPicker"));
  assert.ok(emotionTrackScreen.includes("<SupportiveOpeningRegionPicker"));
  assert.ok(motivationTrackScreen.includes("<InterfererBodyRegionPicker"));
  assert.ok(motivationTrackScreen.includes("<SupportiveOpeningRegionPicker"));
});

test("TrackBodyRegionPicker reuses BodyMapMagnifier (never a second body-map implementation) and arc/bodyScanSelection.ts's own pure toggle functions for every picker", () => {
  assert.ok(bodyRegionPicker.includes('import BodyMapMagnifier from "../../live/components/BodyMapMagnifier.tsx"'));
  assert.ok(bodyRegionPicker.includes("toggleBodyScanContraction("));
  assert.ok(bodyRegionPicker.includes("toggleBodyScanHeaviness("));
  assert.ok(bodyRegionPicker.includes("toggleBodyScanClosedness("));
  assert.ok(bodyRegionPicker.includes("cycleSupportiveOnlyOpening("));
});

test("SupportiveOpeningRegionPicker (no preceding contraction step) always passes an empty contractionSelections array into cycleSupportiveOnlyOpening -- the exact precedent Shortened ARC's own standalone picker already uses", () => {
  const fnIndex = bodyRegionPicker.indexOf("export function SupportiveOpeningRegionPicker(");
  const fnBody = bodyRegionPicker.slice(fnIndex, fnIndex + 700);
  assert.ok(fnBody.includes("cycleSupportiveOnlyOpening([], openingRegions, region, side)"));
});

test("each interferer/difficulty's updateInterferer/updateDifficulty call writes contractionRegions/heavinessRegions onto that ONE entry only, never the whole track's array", () => {
  assert.ok(emotionTrackScreen.includes("onContractionChange={(next) => updateInterferer(interferer.id, { contractionRegions: next })}"));
  assert.ok(emotionTrackScreen.includes("onHeavinessChange={(next) => updateInterferer(interferer.id, { heavinessRegions: next })}"));
  assert.ok(motivationTrackScreen.includes("onContractionChange={(next) => updateDifficulty(difficulty.id, { contractionRegions: next })}"));
  assert.ok(motivationTrackScreen.includes("onHeavinessChange={(next) => updateDifficulty(difficulty.id, { heavinessRegions: next })}"));
});

// --- Part B: ARC Feel / ARC Act progressive-training editor ---------------

test("ArcEmotionTrackScreen's own 'אימון הדרגתי -- ARC Feel' section edits feelHoldCurrentDurationSeconds/feelHoldProgression via the shared TrainingProgressionEditor, and feelSupportiveActionText/Duration via a plain text input + stepper", () => {
  assert.ok(emotionTrackScreen.includes('<CollapsibleSection title="אימון הדרגתי -- ARC Feel">'));
  assert.ok(emotionTrackScreen.includes("currentSeconds={track.feelHoldCurrentDurationSeconds}"));
  assert.ok(emotionTrackScreen.includes("progression={track.feelHoldProgression}"));
  assert.ok(emotionTrackScreen.includes("onCurrentChange={(seconds) => patch({ feelHoldCurrentDurationSeconds: seconds })}"));
  assert.ok(emotionTrackScreen.includes("onProgressionChange={(next) => patch({ feelHoldProgression: next })}"));
  assert.ok(emotionTrackScreen.includes("value={track.feelSupportiveActionText ?? \"\"}"));
});

test("ArcMotivationTrackScreen's own 'אימון הדרגתי -- ARC Act' section edits actActionText (free text) and actCurrentDurationSeconds/actProgression via the shared TrainingProgressionEditor", () => {
  assert.ok(motivationTrackScreen.includes('<CollapsibleSection title="אימון הדרגתי -- ARC Act">'));
  assert.ok(motivationTrackScreen.includes("value={track.actActionText}"));
  assert.ok(motivationTrackScreen.includes("onChangeText={(text) => patch({ actActionText: text })}"));
  assert.ok(motivationTrackScreen.includes("currentSeconds={track.actCurrentDurationSeconds}"));
  assert.ok(motivationTrackScreen.includes("progression={track.actProgression}"));
});

test("TrainingProgressionEditor only shows the step-size stepper in 'increase' mode, and exposes the SAME 2 mode options (increase/hold) ARC Addiction's own ModeChips precedent uses", () => {
  assert.ok(progressionEditor.includes('{ value: "increase", label: "התקדמות הדרגתית" }'));
  assert.ok(progressionEditor.includes('{ value: "hold", label: "להישאר באותו יעד" }'));
  assert.ok(progressionEditor.includes('progression.mode === "increase" && ('));
});

test("TrainingProgressionEditor's own duration/step edits always go through clampTrainingDurationSeconds/clampTrainingStepSeconds -- never an unclamped raw number", () => {
  assert.ok(progressionEditor.includes("clampTrainingDurationSeconds(value + byAmount)"));
  assert.ok(progressionEditor.includes("clampTrainingDurationSeconds(value - byAmount)"));
  assert.ok(progressionEditor.includes("clampTrainingStepSeconds(seconds)"));
});
