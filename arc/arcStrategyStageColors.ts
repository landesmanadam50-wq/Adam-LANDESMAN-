/**
 * arc/arcStrategyStageColors.ts
 *
 * ARC Strategy task: the color picker for an ArcStrategyStage's own
 * `color` field -- the hue shown for every day in that stage's date
 * range on the monthly calendar and for its own box in the strategy
 * diagram. A small preset-word -> hex table plus custom-hex validation,
 * structurally mirroring arc/focusColorPalette.ts's own
 * FOCUS_COLOR_HEX/resolveFocusColorHex shape (and
 * arc/arcAppearanceSettings.ts's isValidArcAppearanceColor validation
 * rule) -- but deliberately under its OWN name/constants. Three
 * unrelated, pre-existing "color" systems already exist in this
 * codebase for ARC exercise-visual styling only
 * (arc/focusColorPalette.ts, arc/purposeManifest.ts's
 * FOCUS_POINT_COLORS, arc/arcAppearanceSettings.ts itself) -- naming
 * this one distinctly avoids a reader confusing a stage's own planning
 * color with any of those completely unrelated session-visual colors
 * during search.
 *
 * Pure data/validation only -- no React, no storage I/O.
 */

export const ARC_STRATEGY_STAGE_COLOR_PRESETS: Record<string, string> = {
  כחול: "#1976D2",
  ירוק: "#388E3C",
  צהוב: "#FBC02D",
  סגול: "#7B1FA2",
  כתום: "#F57C00",
  אדום: "#D32F2F",
  טורקיז: "#00897B",
  // "לבן" (white) is deliberately mapped to a light gray, never pure
  // white -- a white stage color on a white calendar day cell would be
  // invisible, same documented approximation
  // arc/focusColorPalette.ts's own FOCUS_COLOR_HEX table makes.
  לבן: "#D0D0D0",
};

/** A new strategy's first stage, and the fallback for any unresolved selection -- never a guess, always this one fixed, pre-tested color. */
export const DEFAULT_ARC_STRATEGY_STAGE_COLOR = ARC_STRATEGY_STAGE_COLOR_PRESETS["כחול"];

/** Same "#RGB"/"#RRGGBB" shape every other hex validator in this codebase already agrees on. */
const ARC_STRATEGY_STAGE_HEX_PATTERN = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/** True only for a real preset word or a well-formed hex string -- a malformed free-typed custom color is simply rejected by the stage-edit screen (never saved), never silently guessed at. */
export function isValidArcStrategyStageColor(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  return trimmed in ARC_STRATEGY_STAGE_COLOR_PRESETS || ARC_STRATEGY_STAGE_HEX_PATTERN.test(trimmed);
}

/** Resolves a preset word or a validated custom hex string to its actual renderable hex -- a custom hex passes through verbatim, uppercased for a consistent return shape; anything unrecognized falls back to the one fixed default, never an invented guess. */
export function resolveArcStrategyStageColorHex(selectedColor: string | null): string {
  if (!selectedColor) return DEFAULT_ARC_STRATEGY_STAGE_COLOR;
  const trimmed = selectedColor.trim();
  if (ARC_STRATEGY_STAGE_HEX_PATTERN.test(trimmed)) return trimmed.toUpperCase();
  return ARC_STRATEGY_STAGE_COLOR_PRESETS[trimmed] ?? DEFAULT_ARC_STRATEGY_STAGE_COLOR;
}
