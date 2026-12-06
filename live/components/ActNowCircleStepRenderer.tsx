import { Text, TextInput, View, StyleSheet } from "react-native";

import type { ActNowSessionState } from "../../arc/actNowFlow.ts";
import { resolveBodyLanguageArousalMode, resolveEncodingFeelingImageryMantra, resolveEncodingImageryMantra } from "../../arc/actNowFlow.ts";
import type { ActNowStepCopy } from "../../arc/actNowCopy.ts";
import { resolveEncodingSpreadMantra, resolveSupportiveFeelingLabel } from "../../arc/supportiveFeelingCatalog.ts";
import ArcBodyMantraCircle from "./ArcBodyMantraCircle.tsx";

/**
 * live/components/ActNowCircleStepRenderer.tsx
 *
 * ARC Behaviour / Need ARC Shared Exercise Templates task, Stage 3: a
 * pure extraction of live/ActNowFlowScreen.tsx's own former
 * renderCircleStep() -- byte-for-byte the same JSX/logic, just taking
 * everything it used to read off the screen's own closure as explicit
 * props instead. Exists so a later stage's ARC Behaviour builder/
 * playback screen can render the EXACT same 6-step circle UI Need ARC
 * already has (cut_thought/widen_field/sound_awareness/acceptance/
 * regulation/encoding), without navigating into /act-now or
 * duplicating any of this logic.
 *
 * The encoding step's own 2-phase (spreading -> imagery -> finish)
 * advance is NOT owned here -- it needs the parent screen's own
 * encodingTimeoutRef and finishFlowAndStartTimer, so the parent passes
 * a single `onEncodingAdvance` callback instead; this component only
 * ever decides WHICH mantra to show for the current encodingPhase.
 */
export type EncodingPhase = "spreading" | "imagery";

export interface ActNowCircleStepRendererProps {
  session: ActNowSessionState;
  copy: ActNowStepCopy;
  encodingPhase: EncodingPhase;
  /**
   * ARC Feel task: "task" (the default) is Need ARC's/ARC Behaviour's
   * own existing encoding imagery (resolveEncodingImageryMantra,
   * action-focused) -- every existing caller omits this prop and is
   * completely unaffected. "feel" swaps the encoding step's own
   * "imagery" phase to resolveEncodingFeelingImageryMantra instead
   * (feeling-focused, never an action) -- every OTHER circle step
   * (cut_thought/widen_field/sound_awareness/acceptance/regulation) is
   * unaffected by this prop either way.
   */
  mode?: "task" | "feel";
  /** Generic step-advance, used by every circle step EXCEPT encoding (cut_thought/widen_field/sound_awareness/acceptance/regulation). */
  onAdvance: () => void;
  /** Encoding's own 2-phase advance -- see this file's own doc above for why the parent, not this component, owns it. */
  onEncodingAdvance: () => void;
  onHeardSoundTextChange: (text: string) => void;
}

export default function ActNowCircleStepRenderer({ session, copy, encodingPhase, mode = "task", onAdvance, onEncodingAdvance, onHeardSoundTextChange }: ActNowCircleStepRendererProps) {
  const feelingLabel = resolveSupportiveFeelingLabel(session.selectedFeeling, session.customFeelingText);
  if (session.currentStep === "encoding") {
    const mantra =
      encodingPhase === "spreading"
        ? resolveEncodingSpreadMantra(feelingLabel)
        : mode === "feel"
        ? resolveEncodingFeelingImageryMantra(feelingLabel)
        : resolveEncodingImageryMantra(session.firstActionText, session.desiredSuccessText);
    return (
      <View style={styles.circleWrap}>
        <ArcBodyMantraCircle
          stage="encoding"
          mantra={mantra}
          presenceColor="#00B0FF"
          contractionRegions={[]}
          closureRegions={[]}
          openingRegions={session.openingRegions}
          arousalMode={resolveBodyLanguageArousalMode(session.selectedBodyLanguageOptionIds)}
          onAdvance={onEncodingAdvance}
        />
      </View>
    );
  }

  const stageMap: Record<string, { stage: Parameters<typeof ArcBodyMantraCircle>[0]["stage"]; contraction: boolean }> = {
    cut_thought: { stage: "center_attention", contraction: false },
    widen_field: { stage: "visual_field", contraction: false },
    sound_awareness: { stage: "sound_awareness", contraction: false },
    acceptance: { stage: "acceptance_part_two", contraction: true },
    regulation: { stage: "regulation", contraction: false },
  };
  const mapping = stageMap[session.currentStep];
  if (!mapping) return null;
  const showArrows = session.currentStep === "widen_field" || session.currentStep === "sound_awareness";

  return (
    <View style={styles.circleWrap}>
      {showArrows && (
        <View style={styles.arrowsLayer} pointerEvents="none">
          <Text style={[styles.arrow, styles.arrowUp]}>↑</Text>
          <Text style={[styles.arrow, styles.arrowDown]}>↓</Text>
          <Text style={[styles.arrow, styles.arrowLeft]}>←</Text>
          <Text style={[styles.arrow, styles.arrowRight]}>→</Text>
        </View>
      )}
      <ArcBodyMantraCircle
        stage={mapping.stage}
        mantra={session.resolvedFeelingMantra}
        belowCircleLines={copy.instruction ? [copy.instruction] : []}
        presenceColor="#00B0FF"
        contractionRegions={mapping.contraction ? session.contractionRegions : []}
        closureRegions={[]}
        openingRegions={session.openingRegions}
        arousalMode={resolveBodyLanguageArousalMode(session.selectedBodyLanguageOptionIds)}
        onAdvance={onAdvance}
      />
      {session.currentStep === "sound_awareness" && (
        <TextInput style={styles.textInput} placeholder={copy.question} value={session.heardSoundText ?? ""} onChangeText={onHeardSoundTextChange} textAlign="right" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  circleWrap: { width: "100%", alignItems: "center", gap: 10 },
  arrowsLayer: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
  arrow: { position: "absolute", fontSize: 28, color: "#00B0FF", opacity: 0.6 },
  arrowUp: { top: "6%" },
  arrowDown: { bottom: "6%" },
  arrowLeft: { left: "6%" },
  arrowRight: { right: "6%" },
  textInput: { width: "100%", borderWidth: 1, borderColor: "#ccc", borderRadius: 10, padding: 12, fontSize: 15 },
});
