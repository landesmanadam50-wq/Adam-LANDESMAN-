import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";

import { loadTasks } from "../data/storage.ts";
import { filterTaskIdentityLibrary, resolveTaskIdentityLibrary } from "../arc/taskIdentityLibrary.ts";
import type { TaskIdentityLibraryEntry } from "../arc/taskIdentityLibrary.ts";

/**
 * live/TaskLibraryScreen.tsx (route /task-library)
 *
 * MethodUnify task, Stage 19: the "task library" Home link -- one
 * de-duplicated entry per real-world task identity (arc/
 * taskIdentityLibrary.ts's own resolveTaskIdentityLibrary, the SAME
 * pure projection build/TaskEditorScreen.tsx's own new-task picker
 * already uses, never a second scheduling/grouping computation). Tapping
 * an entry opens its representative task's own Task LIVE screen
 * (/tasks/[id]), which already carries every per-task destination this
 * stage's own ARC Behaviour/ARC Play links need -- its own ARC Act
 * button drives that task's ARC Behaviour practice, and /tasks/[id]/arc-play
 * is reachable from there once that task has an ARC Play game
 * configured. Neither ARC Behaviour nor ARC Play has a sensible
 * standalone, task-less destination of its own (the old standalone ARC
 * Behaviour route now redirects to /act-now; ARC Play is inherently
 * task-scoped) -- this screen is how Home reaches both without
 * inventing one.
 */
export default function TaskLibraryScreen() {
  const [entries, setEntries] = useState<TaskIdentityLibraryEntry[]>([]);
  const [query, setQuery] = useState("");

  const reload = useCallback(() => {
    let cancelled = false;
    loadTasks().then((tasks) => {
      if (!cancelled) setEntries(resolveTaskIdentityLibrary(tasks));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useFocusEffect(reload);

  const visibleEntries = filterTaskIdentityLibrary(entries, query);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.searchBlock}>
        <TextInput style={styles.searchInput} value={query} onChangeText={setQuery} placeholder="חיפוש משימה" placeholderTextColor="#888" />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {visibleEntries.length === 0 ? (
          <Text style={styles.emptyText}>אין משימות בספרייה</Text>
        ) : (
          visibleEntries.map((entry) => (
            <Pressable
              key={entry.taskIdentityId}
              style={styles.row}
              onPress={() => router.push({ pathname: "/tasks/[id]", params: { id: entry.representative.id } })}
            >
              <Text style={styles.rowTitle}>{entry.representative.title}</Text>
              <Text style={styles.rowSubtitle}>{`${entry.occurrenceCount} מופעים`}</Text>
            </Pressable>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  searchBlock: { paddingHorizontal: 16, paddingTop: 12 },
  searchInput: { borderWidth: 1, borderColor: "#ddd", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, textAlign: "right", fontSize: 14 },
  content: { padding: 16, gap: 10 },
  emptyText: { textAlign: "center", color: "#888", marginTop: 40 },
  row: { backgroundColor: "#F5FAFD", borderRadius: 12, padding: 14, borderWidth: 1, borderColor: "#dbe8ef" },
  rowTitle: { fontSize: 16, fontWeight: "700", color: "#222", textAlign: "right" },
  rowSubtitle: { fontSize: 12, color: "#666", textAlign: "right", marginTop: 2 },
});
