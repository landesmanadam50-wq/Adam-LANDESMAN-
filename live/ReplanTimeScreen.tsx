import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text } from "react-native";
import { router } from "expo-router";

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
 *    opening the new unified Act Now flow (/act-now, standalone) --
 *    since this screen pushes the route (never replaces), the flow's
 *    own "return" action (router.back()) naturally lands back here
 *    once the trainee finishes, no special navigation hint needed.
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
  // removed. A single plain button opens the new Act Now flow.
  function handleHardToAct() {
    router.push("/act-now");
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
