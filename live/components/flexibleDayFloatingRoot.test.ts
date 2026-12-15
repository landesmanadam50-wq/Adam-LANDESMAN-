import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/components/FlexibleDayFloatingRoot.tsx imports "react-native" at
 * its top level (same reason every other screen/component test in this
 * codebase reads its own source as text rather than importing it
 * directly under plain `node --test`) -- source-text assertions, same
 * convention as e.g. data/storage.test.ts's own sliceFunctionBody.
 */
const source = readFileSync(fileURLToPath(new URL("./FlexibleDayFloatingRoot.tsx", import.meta.url)), "utf8");

function sliceFunctionBody(fnSignature: string, maxLength = 900): string {
  const index = source.indexOf(fnSignature);
  assert.ok(index !== -1, `expected to find "${fnSignature}" in the module source`);
  return source.slice(index, index + maxLength);
}

test("FlexibleDayFloatingRoot (safety rollback #2: this root now hosts inside a real Activity, FlexibleDayFloatingActivity, instead of being embedded inside OverlayService's own window) wires onCollapse to closeFlexibleDayFloatingActivity and onRequestAppScreen to Linking.openURL via buildArchiDeepLink", () => {
  assert.match(source, /import \{ closeFlexibleDayFloatingActivity \} from "\.\.\/\.\.\/data\/floatingTimerOverlay\.ts";/);
  assert.match(source, /function handleCollapse\(\) \{\s*void closeFlexibleDayFloatingActivity\(\);\s*\}/);
  assert.ok(!source.includes("collapseFlexibleDayOverlay"), "must no longer reference the old embedded-surface collapse bridge");
  assert.match(source, /Linking\.openURL\(buildArchiDeepLink\(path, params\)\)/);
  assert.match(source, /<FlexibleDayFloatingView onCollapse=\{handleCollapse\} onRequestAppScreen=\{handleRequestAppScreen\} \/>/);
});

test("handleRequestAppScreen also collapses the surface after opening the deep link, so the overlay never stays expanded over the app screen it just opened", () => {
  const body = sliceFunctionBody("function handleRequestAppScreen");
  assert.ok(body.includes("Linking.openURL(buildArchiDeepLink(path, params))"));
  assert.ok(body.includes("handleCollapse();"), "must call handleCollapse() after requesting the app screen");
});

test("buildArchiDeepLink substitutes each [name] dynamic path segment with its own param and consumes it (never also repeats it in the query string)", () => {
  const body = sliceFunctionBody("export function buildArchiDeepLink", 1100);
  assert.ok(body.includes('.replace(/^\\/+/, "")'));
  assert.ok(body.includes("delete remaining[paramName];"), "a substituted param must be removed from `remaining` before the query string is built");
  assert.ok(body.includes("return `archi://${resolvedPath}${query ? `?${query}` : \"\"}`;"));
});
