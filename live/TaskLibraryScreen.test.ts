import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/TaskLibraryScreen.test.ts
 *
 * MethodUnify task, Stage 19: source-text regression guard for
 * live/TaskLibraryScreen.tsx and app/task-library.tsx -- no React
 * Native component test renderer exists in this codebase, same
 * convention as every other screen test.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const screen = readSource("live/TaskLibraryScreen.tsx");
const route = readSource("app/task-library.tsx");
const layout = readSource("app/_layout.tsx");

test("the route is registered in app/_layout.tsx and renders TaskLibraryScreen with no params", () => {
  assert.ok(layout.includes('<Stack.Screen name="task-library"'));
  assert.ok(route.includes("<TaskLibraryScreen />"));
});

test("lists task identities via the SAME pure resolveTaskIdentityLibrary projection build/TaskEditorScreen.tsx's own new-task picker already uses, never a second scheduling/grouping computation", () => {
  assert.match(screen, /import \{ filterTaskIdentityLibrary, resolveTaskIdentityLibrary \} from "\.\.\/arc\/taskIdentityLibrary\.ts";/);
  assert.ok(screen.includes("resolveTaskIdentityLibrary(tasks)"));
  assert.ok(screen.includes("filterTaskIdentityLibrary(entries, query)"));
});

test("each row opens the representative task's own Task LIVE screen (/tasks/[id]) -- never a new, parallel per-task-identity screen", () => {
  assert.ok(screen.includes('router.push({ pathname: "/tasks/[id]", params: { id: entry.representative.id } })'));
});

test("the search box filters the SAME way the existing picker does, via filterTaskIdentityLibrary, never a second ad-hoc filter", () => {
  const fnIndex = screen.indexOf("export default function TaskLibraryScreen()");
  const fnBody = screen.slice(fnIndex, screen.indexOf("const styles = StyleSheet.create("));
  assert.ok(fnBody.includes("const visibleEntries = filterTaskIdentityLibrary(entries, query);"));
  assert.ok(fnBody.includes("<TextInput"));
});

test("reloads on every focus (useFocusEffect), same convention as every other hub screen in this codebase", () => {
  assert.match(screen, /import \{ router, useFocusEffect \} from "expo-router";/);
  assert.ok(screen.includes("useFocusEffect(reload);"));
});
