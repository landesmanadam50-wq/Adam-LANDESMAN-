import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * live/components/ArcStrategyMonthCalendar.test.ts
 *
 * ARC Strategy task, Stage 8: source-text regression guard for
 * live/components/ArcStrategyMonthCalendar.tsx -- no React Native
 * component test renderer exists in this codebase, same convention as
 * every other screen/component test.
 */
function readSource(relativePath: string): string {
  const path = fileURLToPath(new URL(`../../${relativePath}`, import.meta.url));
  return readFileSync(path, "utf8");
}

const component = readSource("live/components/ArcStrategyMonthCalendar.tsx");
const monthlyCalendar = readSource("live/components/MonthlyCalendar.tsx");

test("MonthlyCalendar.tsx stays completely untouched by this stage -- confirmed by its own unchanged doc comment calling it the ONE reusable single-date picker", () => {
  assert.ok(monthlyCalendar.includes('never a separately-authored grid per screen'));
  assert.ok(monthlyCalendar.includes("export interface MonthlyCalendarProps {"));
});

test("resolveArcStrategyStagesForDate is reused (never reimplemented) for the per-day color-bar renderer", () => {
  assert.match(component, /import \{ resolveArcStrategyStagesForDate \} from "\.\.\/\.\.\/arc\/arcStrategyTodo\.ts";/);
  assert.ok(component.includes("const stagesForDay = resolveArcStrategyStagesForDate(stages, cell);"));
});

test("up to MAX_VISIBLE_STAGE_BARS_PER_DAY color bars render per day, via a plain .slice -- never silently truncating the underlying data the detail sheet reads (onDayPress reports the bare date; the caller re-resolves the FULL list itself)", () => {
  assert.match(component, /const MAX_VISIBLE_STAGE_BARS_PER_DAY = 3;/);
  assert.ok(component.includes("stagesForDay.slice(0, MAX_VISIBLE_STAGE_BARS_PER_DAY)"));
});

test("two-tap range selection: the first tap while rangeSelectionActive sets pendingRangeStart; the second tap always orders [start,end] by date regardless of tap order, then clears pendingRangeStart and reports via onRangeSelected", () => {
  const fnIndex = component.indexOf("function handleDayPress(date: string) {");
  const fnBody = component.slice(fnIndex, component.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("if (pendingRangeStart === null) {"));
  assert.ok(fnBody.includes("setPendingRangeStart(date);"));
  assert.ok(fnBody.includes("const [start, end] = pendingRangeStart <= date ? [pendingRangeStart, date] : [date, pendingRangeStart];"));
  assert.ok(fnBody.includes("setPendingRangeStart(null);"));
  assert.ok(fnBody.includes("onRangeSelected(start, end);"));
});

test("a single tap outside range-selection mode reports onDayPress(date), never building a range", () => {
  const fnIndex = component.indexOf("function handleDayPress(date: string) {");
  const fnBody = component.slice(fnIndex, component.indexOf("\n  }\n", fnIndex));
  assert.ok(fnBody.includes("if (!rangeSelectionActive) {"));
  assert.ok(fnBody.includes("onDayPress?.(date);"));
});

test("turning rangeSelectionActive back off (cancel) clears any stale pendingRangeStart -- reset DURING RENDER in response to the prop change (React's own documented pattern, never inside a useEffect, which the react-hooks lint rule flags as an avoidable extra render), so the next time range-picking is turned on it never starts from a leftover first tap", () => {
  assert.ok(!component.includes("import { useEffect"), "this component must never import useEffect -- the render-time prop-change pattern is used instead");
  assert.ok(component.includes("if (rangeSelectionActive !== wasRangeSelectionActive) {"));
  assert.ok(component.includes("setWasRangeSelectionActive(rangeSelectionActive);"));
  assert.ok(component.includes("if (!rangeSelectionActive) setPendingRangeStart(null);"));
});

test("civil-date helpers (resolveWeekday/pad2/firstOfMonth/daysInMonth) are the same name/logic as MonthlyCalendar.tsx's own private copies, reusing the real daysBetweenCalendarDates/parseCalendarDate arithmetic rather than reimplementing civil-date math a second time", () => {
  assert.match(component, /import \{ daysBetweenCalendarDates, parseCalendarDate, todayLocalDateString \} from "\.\.\/\.\.\/program\/dateUtils\.ts";/);
  assert.ok(component.includes('function resolveWeekday(localDate: string): number {'));
  assert.ok(component.includes('daysBetweenCalendarDates("2024-01-07", localDate)'));
});

test("initialFocusDate seeds the initial viewYear/viewMonth, falling back to today for null or a malformed value", () => {
  assert.ok(component.includes("const base = parseCalendarDate(initialFocusDate && isLikelyValidDate(initialFocusDate) ? initialFocusDate : today);"));
});
