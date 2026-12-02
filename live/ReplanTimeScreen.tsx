import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text } from "react-native";

import { handleEmotionalCheckInChoice } from "../data/emotionalCheckInRouting.ts";
import FlexibleDailyScreen from "../build/FlexibleDailyScreen.tsx";

/**
 * live/ReplanTimeScreen.tsx
 *
 * ARCHI -- Replan Time task ("תכנון זמן מחדש"): the screen the new
 * replan-time notification opens (data/replanTimeNotification.ts),
 * reached when the trainee's day stops matching the original plan --
 * a task's full allocated window elapsed with nothing ever started.
 * Combines emotional support with a practical way to fix the rest of
 * the day, per spec sections 1-3, by mounting exactly two existing
 * pieces, never a new data source or a second editing mechanism:
 *
 * 1. Unified ARC Simplification: a single plain "קשה לפעול" button
 *    through the SAME handleEmotionalCheckInChoice dispatcher every
 *    other remaining check-in surface in this app already uses --
 *    `returnToReplan: true` is the one extra option, so
 *    live/NewArcLiveScreen.tsx's own returnToTask() comes straight
 *    back here once the exercise finishes, instead of Home or the
 *    task.
 * 2. build/FlexibleDailyScreen.tsx with NO `date` prop (so
 *    `isTodayMode` stays true -- every existing sync behavior in its
 *    own reload() keeps firing verbatim) and `hideHomeOnlyCards` --
 *    the exact same woven To-Do+fixed day, every edit capability
 *    (move/reorder To-Do, retime/resize/shorten fixed tasks, add/
 *    remove, urgency/importance rating, resort-by-rating) spec section
 *    3 asks for, with zero new editing UI. Editing here never requires
 *    performing an ARC exercise first -- it's unconditionally rendered
 *    below the check-in, exactly as on Home.
 */
export default function ReplanTimeScreen() {
  // Unified ARC Simplification: the 3-smiley emotional check-in is
  // removed. A single plain button opens Full ARC, carrying
  // returnToReplan so the trainee lands back on this exact screen once
  // the exercise finishes -- same navigation contract as before.
  function handleHardToAct() {
    void handleEmotionalCheckInChoice("full_arc", null, { returnToReplan: true });
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>תכנון זמן מחדש</Text>
        <Pressable style={styles.hardToActButton} onPress={handleHardToAct}>
          <Text style={styles.hardToActButtonText}>קשה לפעול</Text>
        </Pressable>
      </ScrollView>
      <FlexibleDailyScreen hideHomeOnlyCards />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  content: { padding: 16, paddingBottom: 0 },
  title: { fontSize: 20, fontWeight: "700", color: "#222", textAlign: "right" },
  hardToActButton: { borderWidth: 1, borderColor: "#0a7ea4", borderRadius: 12, paddingVertical: 14, alignItems: "center", marginTop: 12 },
  hardToActButtonText: { color: "#0a7ea4", fontWeight: "700", fontSize: 15 },
});
