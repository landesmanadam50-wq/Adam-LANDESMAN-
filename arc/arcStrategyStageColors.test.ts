import test from "node:test";
import assert from "node:assert/strict";

import {
  ARC_STRATEGY_STAGE_COLOR_PRESETS,
  DEFAULT_ARC_STRATEGY_STAGE_COLOR,
  isValidArcStrategyStageColor,
  resolveArcStrategyStageColorHex,
} from "./arcStrategyStageColors.ts";

test("every preset word maps to a well-formed, distinct hex color", () => {
  const hexPattern = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
  const values = Object.values(ARC_STRATEGY_STAGE_COLOR_PRESETS);
  for (const hex of values) assert.match(hex, hexPattern);
  assert.equal(new Set(values).size, values.length, "no two presets should silently share the exact same hex");
});

test("isValidArcStrategyStageColor accepts every preset word", () => {
  for (const word of Object.keys(ARC_STRATEGY_STAGE_COLOR_PRESETS)) {
    assert.ok(isValidArcStrategyStageColor(word), `expected "${word}" to be a valid preset`);
  }
});

test("isValidArcStrategyStageColor accepts well-formed 3-digit and 6-digit custom hex strings", () => {
  assert.ok(isValidArcStrategyStageColor("#1976D2"));
  assert.ok(isValidArcStrategyStageColor("#fff"));
});

test("isValidArcStrategyStageColor rejects blank, whitespace-only, and malformed values", () => {
  assert.ok(!isValidArcStrategyStageColor(""));
  assert.ok(!isValidArcStrategyStageColor("   "));
  assert.ok(!isValidArcStrategyStageColor("not-a-color"));
  assert.ok(!isValidArcStrategyStageColor("#12"));
  assert.ok(!isValidArcStrategyStageColor("1976D2"), "a hex string without the leading # must be rejected, never silently coerced");
});

test("resolveArcStrategyStageColorHex resolves a preset word to its exact table value", () => {
  assert.equal(resolveArcStrategyStageColorHex("כחול"), ARC_STRATEGY_STAGE_COLOR_PRESETS["כחול"]);
  assert.equal(resolveArcStrategyStageColorHex("ירוק"), ARC_STRATEGY_STAGE_COLOR_PRESETS["ירוק"]);
});

test("resolveArcStrategyStageColorHex passes a custom hex through verbatim, uppercased", () => {
  assert.equal(resolveArcStrategyStageColorHex("#1976d2"), "#1976D2");
  assert.equal(resolveArcStrategyStageColorHex("#abc"), "#ABC");
});

test("resolveArcStrategyStageColorHex falls back to the fixed default for null, blank, or an unrecognized word -- never an invented guess", () => {
  assert.equal(resolveArcStrategyStageColorHex(null), DEFAULT_ARC_STRATEGY_STAGE_COLOR);
  assert.equal(resolveArcStrategyStageColorHex(""), DEFAULT_ARC_STRATEGY_STAGE_COLOR);
  assert.equal(resolveArcStrategyStageColorHex("צבע-לא-קיים"), DEFAULT_ARC_STRATEGY_STAGE_COLOR);
});

test("DEFAULT_ARC_STRATEGY_STAGE_COLOR is itself one of the real, validated presets", () => {
  assert.ok(Object.values(ARC_STRATEGY_STAGE_COLOR_PRESETS).includes(DEFAULT_ARC_STRATEGY_STAGE_COLOR));
});
