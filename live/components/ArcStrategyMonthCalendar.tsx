import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { resolveArcStrategyStagesForDate } from "../../arc/arcStrategyTodo.ts";
import type { ArcStrategyStage } from "../../arc/arcStrategy.ts";
import { daysBetweenCalendarDates, parseCalendarDate, todayLocalDateString } from "../../program/dateUtils.ts";

/**
 * live/components/ArcStrategyMonthCalendar.tsx
 *
 * ARC Strategy task, Stage 8: the monthly calendar view -- one of the
 * two views (alongside the per-strategy diagram, Stage 9) over the
 * SAME ArcStrategyStage[] data, never a separate store per screen. A
 * deliberate SIBLING to live/components/MonthlyCalendar.tsx (that
 * component stays completely untouched, still used everywhere else as
 * a single-date picker) -- this one adds two-tap date-RANGE selection
 * and per-day stage-color indicator bars, neither of which belongs on
 * the shared single-date picker's own prop contract.
 *
 * The small month-grid-math helpers below (resolveWeekday/pad2/
 * firstOfMonth/daysInMonth) intentionally mirror
 * MonthlyCalendar.tsx's own private helpers by name and logic, same
 * as that file's own "never needs its own copy of
 * daysFromCivil/civilFromDays" -- only the small, month-grid-specific
 * derivations are duplicated; the real civil-date arithmetic
 * (program/dateUtils.ts's daysBetweenCalendarDates/parseCalendarDate)
 * is reused, never reimplemented.
 */

const WEEKDAY_LABELS = ["א", "ב", "ג", "ד", "ה", "ו", "ש"];
const MONTH_LABELS = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
/** Up to this many stage color bars render per day cell -- a tap always opens the full, un-truncated list via onDayPress, so capping the visual hint never hides data, only avoids clutter on a small cell. */
const MAX_VISIBLE_STAGE_BARS_PER_DAY = 3;

function resolveWeekday(localDate: string): number {
  const diff = daysBetweenCalendarDates("2024-01-07", localDate);
  return ((diff % 7) + 7) % 7;
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function firstOfMonth(year: number, month: number): string {
  return `${year}-${pad2(month)}-01`;
}

function daysInMonth(year: number, month: number): number {
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  return daysBetweenCalendarDates(firstOfMonth(year, month), firstOfMonth(nextYear, nextMonth));
}

export interface ArcStrategyMonthCalendarProps {
  /** Every stage to render color bars for -- the caller filters by strategy before passing this in, if a strategy filter is active; this component itself never filters. */
  stages: ArcStrategyStage[];
  /** Which month/year to open showing, e.g. a stage's own startDate when jumping here from the diagram (Stage 9). Defaults to today. */
  initialFocusDate?: string | null;
  /** True while the caller is in "pick a date range for a new/edited stage" mode -- taps build a two-tap range instead of reporting a single day press. */
  rangeSelectionActive: boolean;
  /** Fired once BOTH taps of a range land -- start/end are always ordered (start <= end), regardless of tap order. */
  onRangeSelected: (start: string, end: string) => void;
  /** Fired on a single tap while rangeSelectionActive is false -- the screen's own detail sheet/list reads resolveArcStrategyStagesForDate(stages, date) itself, the SAME function this component's own bar renderer uses, so the two can never disagree. */
  onDayPress?: (date: string) => void;
}

export default function ArcStrategyMonthCalendar({ stages, initialFocusDate, rangeSelectionActive, onRangeSelected, onDayPress }: ArcStrategyMonthCalendarProps) {
  const today = todayLocalDateString();
  const base = parseCalendarDate(initialFocusDate && isLikelyValidDate(initialFocusDate) ? initialFocusDate : today);
  const [viewYear, setViewYear] = useState(base.year);
  const [viewMonth, setViewMonth] = useState(base.month);
  const [pendingRangeStart, setPendingRangeStart] = useState<string | null>(null);
  // Resetting state in response to a PROP change belongs during render,
  // never inside a useEffect (which would cause an extra, avoidable
  // render pass) -- this is React's own documented pattern for exactly
  // this case. A range-pick that gets cancelled (the caller flips
  // rangeSelectionActive back off without completing it) must never
  // leave a stale pending start behind for the NEXT time range-picking
  // is turned back on.
  const [wasRangeSelectionActive, setWasRangeSelectionActive] = useState(rangeSelectionActive);
  if (rangeSelectionActive !== wasRangeSelectionActive) {
    setWasRangeSelectionActive(rangeSelectionActive);
    if (!rangeSelectionActive) setPendingRangeStart(null);
  }

  function goPrevMonth() {
    if (viewMonth === 1) {
      setViewYear((year) => year - 1);
      setViewMonth(12);
    } else {
      setViewMonth((month) => month - 1);
    }
  }

  function goNextMonth() {
    if (viewMonth === 12) {
      setViewYear((year) => year + 1);
      setViewMonth(1);
    } else {
      setViewMonth((month) => month + 1);
    }
  }

  function handleDayPress(date: string) {
    if (!rangeSelectionActive) {
      onDayPress?.(date);
      return;
    }
    if (pendingRangeStart === null) {
      setPendingRangeStart(date);
      return;
    }
    const [start, end] = pendingRangeStart <= date ? [pendingRangeStart, date] : [date, pendingRangeStart];
    setPendingRangeStart(null);
    onRangeSelected(start, end);
  }

  const leadingBlanks = resolveWeekday(firstOfMonth(viewYear, viewMonth));
  const totalDays = daysInMonth(viewYear, viewMonth);
  const cells: (string | null)[] = [...Array.from({ length: leadingBlanks }, () => null), ...Array.from({ length: totalDays }, (_, index) => `${viewYear}-${pad2(viewMonth)}-${pad2(index + 1)}`)];

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Pressable style={styles.navArrow} onPress={goPrevMonth}>
          <Text style={styles.navArrowText}>‹</Text>
        </Pressable>
        <Text style={styles.monthLabel}>
          {MONTH_LABELS[viewMonth - 1]} {viewYear}
        </Text>
        <Pressable style={styles.navArrow} onPress={goNextMonth}>
          <Text style={styles.navArrowText}>›</Text>
        </Pressable>
      </View>
      {rangeSelectionActive && <Text style={styles.rangeHint}>{pendingRangeStart === null ? "בחר תאריך התחלה לשלב" : "בחר תאריך סיום לשלב"}</Text>}
      <View style={styles.weekdayRow}>
        {WEEKDAY_LABELS.map((label) => (
          <Text key={label} style={styles.weekdayLabel}>
            {label}
          </Text>
        ))}
      </View>
      <View style={styles.grid}>
        {cells.map((cell, index) => {
          if (!cell) return <View key={`blank-${index}`} style={styles.cell} />;
          const stagesForDay = resolveArcStrategyStagesForDate(stages, cell);
          const isPendingStart = cell === pendingRangeStart;
          return (
            <View key={cell} style={styles.cell}>
              <Pressable style={[styles.dayButton, cell === today && styles.todayButton, isPendingStart && styles.pendingStartButton]} onPress={() => handleDayPress(cell)}>
                <Text style={[styles.dayText, cell === today && styles.todayText, isPendingStart && styles.pendingStartText]}>{Number(cell.slice(-2))}</Text>
                <View style={styles.stageBarRow}>
                  {stagesForDay.slice(0, MAX_VISIBLE_STAGE_BARS_PER_DAY).map((stage) => (
                    <View key={stage.id} style={[styles.stageBar, { backgroundColor: stage.color }]} />
                  ))}
                </View>
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function isLikelyValidDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

const styles = StyleSheet.create({
  container: { backgroundColor: "#fff", borderRadius: 12, padding: 14 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  navArrow: { padding: 8 },
  navArrowText: { fontSize: 20, color: "#0a7ea4", fontWeight: "700" },
  monthLabel: { fontSize: 17, fontWeight: "700", color: "#222" },
  rangeHint: { fontSize: 13, color: "#0a7ea4", textAlign: "center", marginBottom: 8, fontWeight: "600" },
  weekdayRow: { flexDirection: "row" },
  weekdayLabel: { flex: 1, textAlign: "center", fontSize: 12, color: "#888", marginBottom: 6 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  cell: { width: "14.2857%", aspectRatio: 1, alignItems: "center", justifyContent: "center" },
  dayButton: { width: 38, height: 38, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  todayButton: { borderWidth: 1.5, borderColor: "#0a7ea4" },
  pendingStartButton: { backgroundColor: "#0a7ea4" },
  dayText: { fontSize: 13, color: "#222" },
  todayText: { color: "#0a7ea4", fontWeight: "700" },
  pendingStartText: { color: "#fff", fontWeight: "700" },
  stageBarRow: { flexDirection: "row", gap: 1, marginTop: 2, height: 4 },
  stageBar: { width: 6, height: 4, borderRadius: 2 },
});
