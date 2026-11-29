import test from "node:test";
import assert from "node:assert/strict";
import { normalizeStepPreferences, resolveStepPreference, setStepPreference } from "./stepPreferences.ts";

test("resolveStepPreference: null/undefined prefs always resolve to included", () => {
  assert.equal(resolveStepPreference(null, "thoughtAcceptance"), true);
  assert.equal(resolveStepPreference(undefined, "interpretationAcceptance"), true);
  assert.equal(resolveStepPreference({}, "outsideView"), true);
});

test("resolveStepPreference: a missing key within a present object also resolves to included", () => {
  assert.equal(resolveStepPreference({ thoughtAcceptance: false }, "outsideView"), true);
});

test("resolveStepPreference: an explicit false disables only that key", () => {
  const prefs = { thoughtAcceptance: false, outsideView: true };
  assert.equal(resolveStepPreference(prefs, "thoughtAcceptance"), false);
  assert.equal(resolveStepPreference(prefs, "interpretationAcceptance"), true);
  assert.equal(resolveStepPreference(prefs, "outsideView"), true);
});

test("normalizeStepPreferences: drops unknown keys and non-boolean values", () => {
  const raw = { thoughtAcceptance: false, outsideView: "yes", madeUpKey: true, interpretationAcceptance: true };
  assert.deepEqual(normalizeStepPreferences(raw), { thoughtAcceptance: false, interpretationAcceptance: true });
});

test("normalizeStepPreferences: non-object input becomes an empty (fully-included) preferences object", () => {
  assert.deepEqual(normalizeStepPreferences(null), {});
  assert.deepEqual(normalizeStepPreferences(undefined), {});
  assert.deepEqual(normalizeStepPreferences("not an object"), {});
});

test("setStepPreference: toggling one key leaves the others untouched", () => {
  const prefs = { thoughtAcceptance: false };
  const next = setStepPreference(prefs, "outsideView", true);
  assert.deepEqual(next, { thoughtAcceptance: false, outsideView: true });
  // original object is not mutated
  assert.deepEqual(prefs, { thoughtAcceptance: false });
});

test("setStepPreference: works starting from null/undefined", () => {
  assert.deepEqual(setStepPreference(null, "interpretationAcceptance", false), { interpretationAcceptance: false });
});
