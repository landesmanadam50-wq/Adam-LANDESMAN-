/**
 * live/components/AddictionProfilePicker.tsx
 *
 * EntryUpgrade task: a lightweight, name-only picker over the
 * trainee's own saved urge tracks (arc/arcAddiction.ts's
 * `AddictionProfile`, already a multi-entry list with its own
 * create/edit/list screens under build/ArcAddiction*Screen.tsx) --
 * reused, unmodified, as "מסלולי ARC Urge אישיים" in the new spec's
 * own wording. Deliberately NOT a reuse of build/ArcAddictionHomeScreen.tsx
 * (which carries home-screen chrome -- principles card, progress/edit
 * links, disclaimer -- inappropriate for a quick mid-interruption
 * pick), and never a create/edit affordance of its own: creating a new
 * track stays exclusively in build/ArcAddictionProfileEditorScreen.tsx,
 * linked to here only as a fallback when the trainee has none yet.
 *
 * Owns the FULL "pick -> start -> handle conflict -> navigate" flow
 * itself (mirroring build/ArcAddictionHomeScreen.tsx's own `start`
 * function and conflict modal byte-for-byte in substance, just scoped
 * to one profile pick instead of a whole home screen), so both of its
 * two call sites -- live/TaskPreActionChoiceScreen.tsx's own "יש לי
 * דחף חזק" branch, and live/ActNowFlowScreen.tsx's own mid-ARC-Act
 * "הדחף עדיין חזק" red-button branch -- stay trivially simple.
 */

import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";

import { loadAddictionProfiles } from "../../data/arcAddictionStorage.ts";
import { ARC_ADDICTION_SESSION_ROUTE, startAddictionSession } from "../../data/arcAddictionSession.ts";
import type { AddictionProfile } from "../../arc/arcAddiction.ts";
import type { AddictionSession } from "../../arc/arcAddictionFlow.ts";

interface AddictionProfilePickerProps {
  /** "בחר את המסלול הרלוונטי לדחף שאתה חווה כרגע" -- the spec's own framing; the caller may override for a slightly different context (e.g. the chooser screen's own first-person question). */
  prompt?: string;
  returnToTaskId: string | null;
  /** EntryUpgrade task: true only for the mid-ARC-Act red-button call site -- see arc/arcAddictionFlow.ts's own AddictionSession.skipCompetingUrgeGate doc comment. */
  skipCompetingUrgeGate?: boolean;
}

export default function AddictionProfilePicker({ prompt = "בחר את הדחף שאתה חווה כרגע:", returnToTaskId, skipCompetingUrgeGate = false }: AddictionProfilePickerProps) {
  const [profiles, setProfiles] = useState<AddictionProfile[] | null>(null);
  const [starting, setStarting] = useState(false);
  const [conflict, setConflict] = useState<{ profileId: string; existing: AddictionSession } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadAddictionProfiles().then((loaded) => {
      if (!cancelled) setProfiles(loaded.filter((profile) => !profile.archived));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function start(profileId: string, replaceExisting = false) {
    if (starting) return;
    setStarting(true);
    try {
      const result = await startAddictionSession(profileId, returnToTaskId, { replaceExisting, skipCompetingUrgeGate });
      if (result.status === "conflict") {
        setConflict({ profileId, existing: result.session });
        return;
      }
      if (result.status === "started") {
        setConflict(null);
        router.push(ARC_ADDICTION_SESSION_ROUTE);
      }
    } finally {
      setStarting(false);
    }
  }

  if (profiles === null) return null;

  return (
    <View style={styles.wrap}>
      <Text style={styles.prompt}>{prompt}</Text>
      {profiles.length === 0 ? (
        <>
          <Text style={styles.empty}>עדיין לא הגדרת אף דחף אישי.</Text>
          <Pressable style={styles.secondaryButton} onPress={() => router.push({ pathname: "/arc-addiction/profile/[id]", params: { id: "new" } })}>
            <Text style={styles.secondaryButtonText}>+ הגדרת דחף חדש</Text>
          </Pressable>
        </>
      ) : (
        profiles.map((profile) => (
          <Pressable key={profile.id} style={[styles.row, starting && styles.disabled]} disabled={starting} onPress={() => void start(profile.id)}>
            <Text style={styles.rowText}>{profile.name}</Text>
          </Pressable>
        ))
      )}

      <Modal visible={conflict !== null} transparent animationType="fade" onRequestClose={() => setConflict(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{`יש כבר תרגול פעיל · ${conflict?.existing.profileName ?? ""}`}</Text>
            <Text style={styles.empty}>אפשר להמשיך אותו, או לסיים אותו (כל מה שתועד נשמר) ולהתחיל חדש.</Text>
            <Pressable
              style={styles.secondaryButton}
              onPress={() => {
                setConflict(null);
                router.push(ARC_ADDICTION_SESSION_ROUTE);
              }}
            >
              <Text style={styles.secondaryButtonText}>המשך התרגול הפעיל</Text>
            </Pressable>
            <Pressable style={styles.row} onPress={() => conflict && void start(conflict.profileId, true)}>
              <Text style={styles.rowText}>סיום והתחלת תרגול חדש</Text>
            </Pressable>
            <Pressable onPress={() => setConflict(null)}>
              <Text style={styles.linkText}>ביטול</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: "100%", alignItems: "center", gap: 10 },
  prompt: { fontSize: 15, fontWeight: "600", textAlign: "center", color: "#222" },
  empty: { fontSize: 14, color: "#666", textAlign: "center" },
  row: { width: "100%", borderWidth: 1, borderColor: "#ccc", borderRadius: 14, paddingVertical: 14, paddingHorizontal: 18, alignItems: "center" },
  rowText: { fontSize: 15, fontWeight: "600", color: "#333" },
  disabled: { opacity: 0.4 },
  secondaryButton: { width: "100%", borderWidth: 1, borderColor: "#00B0FF", borderRadius: 14, paddingVertical: 12, paddingHorizontal: 24, alignItems: "center" },
  secondaryButtonText: { color: "#00698C", fontWeight: "700", fontSize: 14 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "center", padding: 24 },
  modalCard: { backgroundColor: "#fff", borderRadius: 12, padding: 20, gap: 12, alignItems: "center" },
  modalTitle: { fontSize: 16, fontWeight: "700", textAlign: "center", color: "#222" },
  linkText: { color: "#00698C", fontWeight: "600", fontSize: 14 },
});
