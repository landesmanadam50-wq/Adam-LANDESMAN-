/**
 * build/components/CollapsibleSection.tsx
 *
 * ARC Emotion / ARC Motivation personal-track settings task,
 * requirement 3 ("reorganize the track-settings screen into collapsible
 * sections"): one small, generic title+chevron+toggle wrapper, reused by
 * both build/ArcEmotionTrackScreen.tsx and build/ArcMotivationTrackScreen.tsx
 * for their 7 sections (track details / positive emotion + supportive
 * sensations / interfering emotions + body sensations / custom mantras /
 * practice steps / ARC Behaviour / ARC Success) -- no existing
 * collapsible-section component was found anywhere else in the app, so
 * this is the one new component both screens share rather than each
 * rolling its own.
 *
 * Deliberately dumb: local open/closed state only, no persistence, no
 * knowledge of what it contains -- exactly like StepPreferencesEditor
 * and every other small presentational helper in these two screens.
 */

import type { ReactNode } from "react";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { arcAddictionStyles as styles } from "../../live/components/arcAddictionStyles.ts";

export interface CollapsibleSectionProps {
  title: string;
  /** Opens expanded on first render -- used for the one or two sections a trainee most likely needs first (e.g. track details). Every other section defaults closed, keeping the overall screen scannable. */
  defaultOpen?: boolean;
  children: ReactNode;
}

export default function CollapsibleSection({ title, defaultOpen = false, children }: CollapsibleSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <View style={{ marginBottom: 6, borderBottomWidth: 1, borderBottomColor: "#eee" }}>
      <Pressable
        style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", paddingVertical: 10 }}
        onPress={() => setOpen((current) => !current)}
        accessibilityRole="button"
        accessibilityLabel={title}
      >
        <Text style={[styles.sectionTitle, { marginTop: 0, marginBottom: 0 }]}>{title}</Text>
        <Text style={[styles.sectionTitle, { marginTop: 0, marginBottom: 0 }]}>{open ? "▲" : "▼"}</Text>
      </Pressable>
      {open && <View style={{ paddingBottom: 10 }}>{children}</View>}
    </View>
  );
}
