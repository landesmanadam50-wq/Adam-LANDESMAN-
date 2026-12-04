import { useCallback, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";

import type { Task } from "../arc/tasks.ts";
import { getTask, upsertPositiveMemoryEntry } from "../data/storage.ts";
import { saveNewTaskReflection } from "../data/taskReflection.ts";
// Positive Memory, Success Recall & Quick Capture task, sections
// 11-12 ("allow skipping documentation after task completion" /
// "save completed success reflections as memories"), reworked by the
// ARC Routine task, section 3/Stage 2: documenting is always optional
// and finalizes ONLY on explicit confirmation, never on its own. The
// ONE save action below saves whatever subset of moments/emotions/
// outcome the trainee actually filled in -- a true partial save, no
// up-front choice to pass through first.
import { createPositiveMemory, generatePositiveMemoryId, setPositiveMemoryFeelings, setPositiveMemoryMoments, updatePositiveMemory } from "../arc/positiveMemory.ts";
import type { PositiveMemoryFeelingEntry } from "../arc/positiveMemory.ts";
import { resolvePositiveFeelingOptions } from "../arc/positiveFeelingOptions.ts";
import PositiveFeelingMultiSelect from "./components/PositiveFeelingMultiSelect.tsx";

/**
 * live/SessionReflectionScreen.tsx (route /tasks/[id]/reflect)
 *
 * Productivity roadmap, Stage X (historical): "after a task session,
 * ask a minimal optional reflection... keep this short and skippable.
 * Do not turn every task session into a long questionnaire." Reached
 * once a task is marked completed (live/ActiveTaskScreen.tsx's
 * handleComplete/finishIdentityInsight) -- never forced to answer
 * anything, but no longer skippable as a NAVIGATION step: alarm-timer
 * integration task, requirement 6, "at completion, the appropriate
 * reflection appears, then automatic transition to the next task" --
 * both "שמירה" and "דלג" below advance to whatever's next, via
 * goToPostTaskReward below.
 *
 * Unified ARC & Productivity Update task, requirement 5 ("SIMPLIFY
 * POST-TASK REFLECTION"): this screen now asks exactly ONE optional
 * question -- "לאיזה חלק מהמשימה הכי התחברתי?" -- "to help users
 * remember the most meaningful or enjoyable part of the task without
 * adding cognitive load." The three previous questions ("חזרת למשימה
 * אחר כך?" / "מה עזר?" / "מה כדאי לחזור עליו בפעם הבאה?" -- the
 * `session_reflection` TaskJournalEntry's own
 * reflectionReturnedAfterArc/reflectionWhatHelped/reflectionWhatToReuse
 * fields) are gone from this screen entirely; appendTaskJournalEntry
 * is no longer called from here at all. Nothing is deleted or
 * migrated: TaskJournalEntry's own type/fields/storage
 * (data/taskJournal.ts) are completely untouched, and every
 * historical "session_reflection" entry a trainee already saved stays
 * exactly as it was, fully readable -- this screen simply never
 * writes a new one going forward.
 *
 * The one remaining question reuses the EXISTING single-field
 * TaskReflection model (data/taskReflection.ts) that the former "מה
 * למדת מהמשימה הזאת?" question already saved against -- "save the
 * response to the completed task occurrence" is exactly what
 * saveNewTaskReflection already does (one TaskReflection record per
 * save, taskId-scoped, fully historical/editable/deletable elsewhere
 * in the app), so only the question's own TEXT changes, never the
 * underlying field, its persistence, or its reader
 * (getLatestReflectionTextForTask, which still feeds the task's own
 * alarm notification exactly as before). Saving with the field left
 * blank is already a no-op there (saveNewTaskReflection trims and
 * returns null for empty text) -- "allow immediate completion without
 * answering" needs no extra guard here.
 *
 * ARC Routine task, section 3 / Stage 2: ABOVE that one remaining
 * question, this screen now also offers an always-visible, optional
 * "document a positive experience" block -- 3 independently-optional
 * fields (positive moments, positive emotions, the action's outcome)
 * saved as a single finalized PositiveMemory via one explicit "שמור
 * תיעוד" action, a true partial save (any subset, or none at all).
 * This REPLACES the older gated single-feeling "document a success"
 * sub-flow this screen used to have (its up-front undecided/
 * documenting/skipped choice, its single personalized-feeling
 * question seeded from the task's most recent encoding feeling, and
 * its "save as draft on exit" escape hatch are all gone) -- the new
 * design never requires passing through a choice screen first, and
 * reuses the same multi-select+custom-text chip pattern the Positive
 * Memory Wizard already established
 * (live/components/PositiveFeelingMultiSelect.tsx) rather than a
 * single personalized feeling field.
 */
export default function SessionReflectionScreen({
  taskId,
  continuousRoutineSummary = false,
  combinedSmiles = null,
}: {
  taskId: string;
  continuousRoutineSummary?: boolean;
  /** Unified ARC & Productivity Update task, requirement 9: only meaningful when continuousRoutineSummary is true -- the combined smile total earned across the WHOLE continuous routine (never just this last task), to display on the one shared reward screen instead of going straight home. */
  combinedSmiles?: number | null;
}) {
  const [task, setTask] = useState<Task | null>(null);
  const [favoritePartText, setFavoritePartText] = useState("");
  /**
   * Task Completion Navigation fix (follow-up hardening): a plain
   * `useState` guard wouldn't actually stop a rapid double-tap on
   * "שמירה" either, since its setter's new value is only visible
   * starting the NEXT render -- a second tap that fires before that
   * render lands would still read the old value. A ref is checked and
   * set synchronously, before anything else in finish() runs, so it
   * really is the first call that wins, never a second write.
   */
  const finishingRef = useRef(false);

  /**
   * ARC Routine task, section 3 / Stage 2: 3 always-visible,
   * independently-optional fields -- no up-front choice to pass
   * through first, and no single "undecided"/"skipped" gate. `moments`
   * supports several distinct highlights (plural, per the spec);
   * `feelings` is the multi-select + custom-text emotions list
   * (PositiveFeelingMultiSelect, reused verbatim from the Positive
   * Memory Wizard); `outcomeText` maps directly onto the existing
   * `PositiveMemory.successDescription` field -- never a second,
   * duplicate field for "what happened."
   */
  const [moments, setMoments] = useState<string[]>([]);
  const [momentDraft, setMomentDraft] = useState("");
  const [feelings, setFeelings] = useState<PositiveMemoryFeelingEntry[]>([]);
  const [outcomeText, setOutcomeText] = useState("");
  const [documentationSaved, setDocumentationSaved] = useState(false);
  const savingDocumentationRef = useRef(false);
  const feelingOptions = resolvePositiveFeelingOptions();

  useFocusEffect(
    useCallback(() => {
      getTask(taskId).then(setTask);
    }, [taskId])
  );

  /** Appends the typed moment text (trimmed, never a blank entry) and clears the input -- mirrors PositiveFeelingMultiSelect's own addCustom convention. */
  function addMoment() {
    const trimmed = momentDraft.trim();
    if (!trimmed) return;
    setMoments((prev) => [...prev, trimmed]);
    setMomentDraft("");
  }

  function removeMoment(index: number) {
    setMoments((prev) => prev.filter((_, i) => i !== index));
  }

  /**
   * ARC Routine task, section 3: "support partial saves" -- saves
   * whatever subset of the 3 fields actually has content; when all
   * three are empty, this is a deliberate no-op (never creates an
   * empty PositiveMemory record). Guarded against a double-tap/
   * re-entry the same way finish() below is guarded.
   */
  async function saveDocumentation() {
    if (savingDocumentationRef.current || documentationSaved) return;
    const trimmedOutcome = outcomeText.trim();
    if (moments.length === 0 && feelings.length === 0 && !trimmedOutcome) return;
    savingDocumentationRef.current = true;
    const now = new Date().toISOString();
    let memory = createPositiveMemory(generatePositiveMemoryId(), "success", task?.title || "הצלחה", now);
    memory = updatePositiveMemory(memory, { successDescription: trimmedOutcome || null, taskId }, now);
    memory = setPositiveMemoryFeelings(memory, feelings, now);
    memory = setPositiveMemoryMoments(memory, moments, now);
    await upsertPositiveMemoryEntry(memory);
    setDocumentationSaved(true);
  }

  // Unified ARC & Productivity Update task, requirement 9: "one
  // combined smile-reward experience at the end" -- a continuous
  // routine's own one summary reflection now also opens the SAME
  // shared post-task-reward screen every other completion path uses
  // (never a second, duplicated reward screen), passing the
  // routine's own combined smile total through combinedSmiles so it
  // displays the WHOLE routine's earnings, never just this last
  // task's own (possibly already-recorded-elsewhere, now idempotent)
  // share. source="today" there returns straight home once finished,
  // matching what this branch used to do unconditionally.
  function goToPostTaskReward() {
    if (continuousRoutineSummary) {
      router.replace({
        pathname: "/tasks/[id]/post-task-reward",
        params: { id: taskId, source: "today", combinedSmiles: combinedSmiles !== null ? String(combinedSmiles) : undefined },
      });
      return;
    }
    router.replace({ pathname: "/tasks/[id]/post-task-reward", params: { id: taskId } });
  }

  async function finish() {
    if (finishingRef.current) return;
    finishingRef.current = true;
    await saveNewTaskReflection(taskId, favoritePartText, new Date());
    goToPostTaskReward();
  }

  if (!task) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}>
          <Text style={styles.hint}>טוען...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{continuousRoutineSummary ? "רפלקציה מסכמת לשגרה (רשות)" : "רפלקציה קצרה (רשות)"}</Text>

        <View style={styles.successDocBlock}>
          <Text style={styles.sectionTitle}>תיעוד חוויה חיובית (רשות)</Text>

          <Text style={styles.question}>רגעים חיוביים</Text>
          <View style={styles.momentRow}>
            <TextInput style={[styles.textInput, styles.momentInput]} value={momentDraft} onChangeText={setMomentDraft} textAlign="right" placeholder="רגע חיובי..." />
            <Pressable style={styles.smallButton} onPress={addMoment}>
              <Text style={styles.smallButtonText}>הוסף</Text>
            </Pressable>
          </View>
          {moments.map((moment, index) => (
            <View key={`${index}-${moment}`} style={styles.momentListRow}>
              <Text style={styles.momentListText}>{moment}</Text>
              <Pressable onPress={() => removeMoment(index)}>
                <Text style={styles.removeMomentText}>✕</Text>
              </Pressable>
            </View>
          ))}

          <Text style={styles.question}>תחושות חיוביות</Text>
          <PositiveFeelingMultiSelect selectedFeelings={feelings} onChange={setFeelings} options={feelingOptions} />

          <Text style={styles.question}>תוצאות הפעולה</Text>
          <TextInput style={styles.textInput} value={outcomeText} onChangeText={setOutcomeText} textAlign="right" multiline />

          {documentationSaved ? (
            <Text style={styles.hint}>התיעוד נשמר בהצלחה.</Text>
          ) : (
            <Pressable style={styles.primaryButton} onPress={saveDocumentation}>
              <Text style={styles.primaryButtonText}>שמור תיעוד</Text>
            </Pressable>
          )}
        </View>

        <Text style={styles.question}>לאיזה חלק מהמשימה הכי התחברתי?</Text>
        <TextInput style={styles.textInput} value={favoritePartText} onChangeText={setFavoritePartText} textAlign="right" multiline />

        <Pressable style={styles.primaryButton} onPress={finish}>
          <Text style={styles.primaryButtonText}>שמירה</Text>
        </Pressable>
        <Pressable style={styles.skipLink} onPress={goToPostTaskReward}>
          <Text style={styles.skipLinkText}>דלג</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  content: { padding: 24 },
  hint: { fontSize: 14, textAlign: "right", color: "#666" },
  title: { fontSize: 20, fontWeight: "700", textAlign: "right", marginBottom: 16 },
  question: { fontSize: 15, fontWeight: "600", textAlign: "right", marginTop: 14, marginBottom: 8 },
  textInput: { borderWidth: 1, borderColor: "#ccc", borderRadius: 8, padding: 12, fontSize: 16, minHeight: 50 },
  primaryButton: { backgroundColor: "#0a7ea4", paddingVertical: 14, borderRadius: 10, alignItems: "center", marginTop: 20 },
  primaryButtonText: { color: "#fff", fontWeight: "600", fontSize: 16 },
  skipLink: { marginTop: 14, alignItems: "center" },
  skipLinkText: { color: "#666", fontSize: 14 },
  successDocBlock: { marginBottom: 20, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: "#eee" },
  sectionTitle: { fontSize: 17, fontWeight: "700", textAlign: "right" },
  momentRow: { flexDirection: "row-reverse", gap: 8, marginTop: 4 },
  momentInput: { flex: 1, minHeight: 44 },
  smallButton: { borderWidth: 1, borderColor: "#0a7ea4", borderRadius: 8, paddingHorizontal: 14, justifyContent: "center" },
  smallButtonText: { color: "#0a7ea4", fontSize: 14 },
  momentListRow: { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", paddingVertical: 6 },
  momentListText: { flex: 1, textAlign: "right", fontSize: 14, color: "#333" },
  removeMomentText: { color: "#999", fontSize: 16, paddingHorizontal: 8 },
});
