import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";

import { getTask, loadArcPlayGames, loadArcPlayLevelCompletions } from "../data/storage.ts";
import {
  arcPlayLevelCompletionsForGame,
  isArcPlayPartUnlocked,
  isAtFinalLevel,
  resolveArcPlayGameForTaskIdentity,
  resolveLevelBreakdown,
  resolveTotalLevelCount,
} from "../arc/arcPlayGame.ts";
import type { ArcPlayGame, ArcPlayGamePart, ArcPlayLevelCompletion } from "../arc/arcPlayGame.ts";

const DECISION_LABELS: Record<ArcPlayLevelCompletion["decision"], string> = { advance: "עלייה", stay: "נשארתי", back: "חזרה" };

/**
 * live/ArcPlayGameScreen.tsx (route /tasks/[id]/arc-play)
 *
 * ARCPlay Stage 6: the dedicated game screen -- game name, current
 * level, every currently-defined part's own card (locked while not
 * yet unlocked, active-growing at this level, or frozen at its own
 * target), an overall progress bar, the completion history, and a
 * prominent "התחל את הרמה הנוכחית" button. Mirrors the existing
 * /tasks/[id]/arc-behaviour route convention exactly (plain
 * `{ taskId }` prop, same screen-shell layout).
 *
 * "התחל את הרמה הנוכחית" deep-links back into Task LIVE
 * (/tasks/[id]?startArcPlayLevel=1) rather than starting anything
 * itself -- ARCPlay Stage 7 is what actually teaches
 * live/ActiveTaskScreen.tsx to notice that param and build the
 * level's own override stages; this screen never touches
 * TaskTimerRun/TaskStageProgress directly.
 */
export default function ArcPlayGameScreen({ taskId }: { taskId: string }) {
  const [taskTitle, setTaskTitle] = useState("");
  const [game, setGame] = useState<ArcPlayGame | null>(null);
  const [completions, setCompletions] = useState<ArcPlayLevelCompletion[]>([]);
  const [loaded, setLoaded] = useState(false);

  useFocusEffect(
    useCallback(() => {
      Promise.all([getTask(taskId), loadArcPlayGames(), loadArcPlayLevelCompletions()]).then(([task, games, allCompletions]) => {
        setTaskTitle(task?.title ?? "");
        const resolvedTaskIdentityId = task?.taskIdentityId ?? taskId;
        const resolvedGame = resolveArcPlayGameForTaskIdentity(games, resolvedTaskIdentityId);
        setGame(resolvedGame);
        setCompletions(resolvedGame ? arcPlayLevelCompletionsForGame(allCompletions, resolvedGame.id) : []);
        setLoaded(true);
      });
    }, [taskId])
  );

  function startCurrentLevel() {
    router.push({ pathname: "/tasks/[id]", params: { id: taskId, startArcPlayLevel: "1" } });
  }

  if (!loaded) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.hint}>טוען...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!game) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.title}>🎮 ARC Play</Text>
          <Text style={styles.hint}>אין עדיין משחק למשימה הזו -- אפשר להפוך אותה למשחק מתוך מסך הרפלקציה בסיום המשימה.</Text>
          <Pressable style={styles.secondaryButton} onPress={() => router.back()}>
            <Text style={styles.secondaryButtonText}>חזרה</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const breakdown = resolveLevelBreakdown(game, game.currentLevel);
  const totalCurrentMinutes = breakdown.totalMinutes;
  const totalTargetMinutes = game.parts.reduce((sum, part) => sum + part.targetMinutes, 0);
  const overallProgress = totalTargetMinutes > 0 ? Math.min(1, totalCurrentMinutes / totalTargetMinutes) : 0;
  const totalLevelCount = resolveTotalLevelCount(game);
  const atFinalLevel = isAtFinalLevel(game);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>🎮 {game.name || taskTitle}</Text>
        <Text style={styles.levelText}>{`שלב ${game.currentLevel} מתוך ${totalLevelCount}`}</Text>
        {game.highestLevelReached > game.currentLevel && <Text style={styles.hint}>{`השלב הגבוה ביותר שהושג: ${game.highestLevelReached}`}</Text>}

        <View style={styles.progressBarTrack}>
          <View style={[styles.progressBarFill, { width: `${Math.round(overallProgress * 100)}%` }]} />
        </View>
        <Text style={styles.hint}>{`${totalCurrentMinutes} מתוך ${totalTargetMinutes} דקות`}</Text>

        {game.parts.map((part) => (
          <ArcPlayPartCard key={part.id} game={game} part={part} />
        ))}

        {atFinalLevel && (
          <Text style={styles.hint}>הגעת לשלב האחרון שהוגדר -- ניתן להוסיף חלק חדש במסך הרפלקציה בסיום המשימה, או להמשיך במצב שימור.</Text>
        )}

        <Pressable style={styles.primaryButton} onPress={startCurrentLevel}>
          <Text style={styles.primaryButtonText}>התחל את הרמה הנוכחית</Text>
        </Pressable>

        {completions.length > 0 && (
          <View style={styles.historyBlock}>
            <Text style={styles.sectionTitle}>היסטוריה</Text>
            {[...completions].reverse().map((completion) => (
              <Text key={completion.id} style={styles.historyRow}>
                {`שלב ${completion.level} -- ${DECISION_LABELS[completion.decision]} -- ${new Date(completion.completedAt).toLocaleDateString("he-IL")}`}
              </Text>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function ArcPlayPartCard({ game, part }: { game: ArcPlayGame; part: ArcPlayGamePart }) {
  const unlocked = isArcPlayPartUnlocked(game, part.id);
  if (!unlocked) {
    return (
      <View style={styles.partCard}>
        <Text style={styles.partLabel}>{`🔒 ${part.label}`}</Text>
        <Text style={styles.hint}>{`נפתח בעוד שלב -- יעד: ${part.targetMinutes} דק'`}</Text>
      </View>
    );
  }
  const breakdown = resolveLevelBreakdown(game, game.currentLevel);
  const entry = breakdown.entries.find((candidate) => candidate.part.id === part.id);
  const minutesAtThisLevel = entry?.minutesAtThisLevel ?? part.targetMinutes;
  const matured = entry?.matured ?? true;
  const progress = part.targetMinutes > 0 ? Math.min(1, minutesAtThisLevel / part.targetMinutes) : 0;
  return (
    <View style={styles.partCard}>
      <Text style={styles.partLabel}>{`${matured ? "✓" : "▶"} ${part.label}${part.isEssential ? " (חובה)" : ""}`}</Text>
      <View style={styles.progressBarTrack}>
        <View style={[styles.progressBarFill, { width: `${Math.round(progress * 100)}%` }]} />
      </View>
      <Text style={styles.hint}>{`${minutesAtThisLevel} מתוך ${part.targetMinutes} דק'${matured ? " -- הושג היעד" : ""}`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  content: { flexGrow: 1, padding: 24, gap: 10 },
  centered: { flex: 1, padding: 24, alignItems: "center", justifyContent: "center", gap: 16 },
  title: { fontSize: 22, fontWeight: "700", textAlign: "right" },
  levelText: { fontSize: 17, fontWeight: "600", textAlign: "right", color: "#0a7ea4" },
  hint: { fontSize: 13, color: "#666", textAlign: "right" },
  sectionTitle: { fontSize: 16, fontWeight: "700", textAlign: "right", marginTop: 8 },
  progressBarTrack: { height: 10, borderRadius: 6, backgroundColor: "#eee", overflow: "hidden" },
  progressBarFill: { height: "100%", backgroundColor: "#0a7ea4" },
  partCard: { borderWidth: 1, borderColor: "#eee", borderRadius: 10, padding: 12, gap: 6, marginTop: 4 },
  partLabel: { fontSize: 15, fontWeight: "600", textAlign: "right", color: "#222" },
  primaryButton: { backgroundColor: "#0a7ea4", paddingVertical: 14, borderRadius: 10, alignItems: "center", marginTop: 16 },
  primaryButtonText: { color: "#fff", fontWeight: "600", fontSize: 16 },
  secondaryButton: { borderWidth: 1, borderColor: "#0a7ea4", borderRadius: 10, paddingVertical: 12, paddingHorizontal: 24, alignItems: "center" },
  secondaryButtonText: { color: "#0a7ea4", fontWeight: "600", fontSize: 15 },
  historyBlock: { marginTop: 16, borderTopWidth: 1, borderTopColor: "#eee", paddingTop: 10 },
  historyRow: { fontSize: 13, color: "#444", textAlign: "right", paddingVertical: 4 },
});
