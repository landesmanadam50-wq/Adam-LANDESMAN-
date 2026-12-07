import { Pressable, Text, TextInput, View, StyleSheet } from "react-native";

import type { ActNowSessionState } from "../../arc/actNowFlow.ts";
import { resolveBodyLanguageArousalMode, resolveEncodingFeelingImageryMantra, resolveEncodingImageryMantra } from "../../arc/actNowFlow.ts";
import type { ActNowStepCopy } from "../../arc/actNowCopy.ts";
import { CUT_THOUGHT_NO_THOUGHT_MESSAGE, CUT_THOUGHT_WRITE_THOUGHT_PLACEHOLDER } from "../../arc/actNowCopy.ts";
import { resolveEncodingSpreadMantra, resolveSupportiveFeelingLabel } from "../../arc/supportiveFeelingCatalog.ts";
import ArcBodyMantraCircle from "./ArcBodyMantraCircle.tsx";

/** No-op onAdvance -- passed to ArcBodyMantraCircle whenever a tap on the circle must NOT advance (see this file's own cut_thought "question" phase doc below). */
function noop(): void {}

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
 *
 * Presence/Encoding Upgrade task, Part A: cut_thought is the SAME kind
 * of parent-owned multi-phase step as encoding -- its own
 * `cutThoughtPhase` (question -> no_message, or question -> write_thought)
 * and the actual session-field writes/advances live in the parent
 * (arc/actNowFlow.ts's answerPresenceThoughtCheck/setPresenceThoughtText/
 * advanceActNowSession), passed down as plain callbacks. The circle's
 * own `onAdvance` is a no-op during the "question" phase specifically
 * -- ArcBodyMantraCircle's entire touch surface is one Pressable whose
 * only built-in guard is against a DOUBLE tap on the same stage, never
 * against an unwanted SINGLE tap, so a stray tap on the still-visible,
 * still-animating circle must never silently skip the yes/no question.
 * The real transition happens only via the Yes/No buttons rendered as
 * JSX siblings below (same "sibling of the Pressable, never inside it"
 * pattern sound_awareness's own TextInput already uses).
 */
export type EncodingPhase = "spreading" | "imagery";
export type CutThoughtPhase = "question" | "no_message" | "write_thought";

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
  /** Generic step-advance, used by every circle step EXCEPT encoding and cut_thought (widen_field/sound_awareness/acceptance/regulation/presence_dual_attention/presence_attention_transfer). */
  onAdvance: () => void;
  /** Encoding's own 2-phase advance -- see this file's own doc above for why the parent, not this component, owns it. */
  onEncodingAdvance: () => void;
  onHeardSoundTextChange: (text: string) => void;
  /** Presence/Encoding Upgrade task, Part A: cut_thought's own local phase -- see this file's own doc above. */
  cutThoughtPhase: CutThoughtPhase;
  /** Answering the yes/no question -- only ever sets the field and moves cutThoughtPhase; the parent decides whether that lands on "no_message" or "write_thought". */
  onAnswerThoughtPresent: (thoughtPresent: boolean) => void;
  /** cut_thought's own 2-outcome advance (parallel to onEncodingAdvance) -- tapping the circle during "no_message" or "write_thought" (never "question", which is neutered). */
  onCutThoughtAdvance: () => void;
  onThoughtTextChange: (text: string) => void;
  /** The explicit "עבור" skip button -- clears any typed text AND advances in one action, distinct from merely tapping the circle with an empty field (which also works, via onCutThoughtAdvance). */
  onSkipThoughtWrite: () => void;
}

export default function ActNowCircleStepRenderer({
  session,
  copy,
  encodingPhase,
  mode = "task",
  onAdvance,
  onEncodingAdvance,
  onHeardSoundTextChange,
  cutThoughtPhase,
  onAnswerThoughtPresent,
  onCutThoughtAdvance,
  onThoughtTextChange,
  onSkipThoughtWrite,
}: ActNowCircleStepRendererProps) {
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

  // Presence/Encoding Upgrade task, Part A: cut_thought is now its own
  // parent-owned multi-phase branch (same shape as the "encoding" one
  // right above), never a plain stageMap entry -- see this file's own
  // doc comment on CutThoughtPhase.
  if (session.currentStep === "cut_thought") {
    return (
      <View style={styles.circleWrap}>
        <ArcBodyMantraCircle
          stage="center_attention"
          mantra={session.resolvedFeelingMantra}
          belowCircleLines={cutThoughtPhase === "no_message" ? [CUT_THOUGHT_NO_THOUGHT_MESSAGE] : []}
          presenceColor="#00B0FF"
          contractionRegions={[]}
          closureRegions={[]}
          openingRegions={session.openingRegions}
          arousalMode={resolveBodyLanguageArousalMode(session.selectedBodyLanguageOptionIds)}
          onAdvance={cutThoughtPhase === "question" ? noop : onCutThoughtAdvance}
        />
        {cutThoughtPhase === "question" && (
          <View style={styles.cutThoughtQuestionBlock}>
            <Text style={styles.cutThoughtQuestionText}>{copy.question}</Text>
            <View style={styles.cutThoughtButtonsRow}>
              <Pressable style={styles.cutThoughtButton} onPress={() => onAnswerThoughtPresent(false)}>
                <Text style={styles.cutThoughtButtonText}>לא</Text>
              </Pressable>
              <Pressable style={styles.cutThoughtButton} onPress={() => onAnswerThoughtPresent(true)}>
                <Text style={styles.cutThoughtButtonText}>כן</Text>
              </Pressable>
            </View>
          </View>
        )}
        {cutThoughtPhase === "write_thought" && (
          <View style={styles.cutThoughtWriteRow}>
            <TextInput
              style={styles.cutThoughtWriteInput}
              placeholder={CUT_THOUGHT_WRITE_THOUGHT_PLACEHOLDER}
              value={session.presenceThoughtText ?? ""}
              onChangeText={onThoughtTextChange}
              textAlign="right"
            />
            <Pressable style={styles.cutThoughtSkipButton} onPress={onSkipThoughtWrite}>
              <Text style={styles.cutThoughtSkipButtonText}>עבור</Text>
            </Pressable>
          </View>
        )}
      </View>
    );
  }

  const stageMap: Record<string, { stage: Parameters<typeof ArcBodyMantraCircle>[0]["stage"]; contraction: boolean }> = {
    widen_field: { stage: "visual_field", contraction: false },
    sound_awareness: { stage: "sound_awareness", contraction: false },
    acceptance: { stage: "acceptance_part_two", contraction: true },
    regulation: { stage: "regulation", contraction: false },
    presence_dual_attention: { stage: "center_attention", contraction: false },
    presence_attention_transfer: { stage: "center_attention", contraction: false },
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
  cutThoughtQuestionBlock: { width: "100%", alignItems: "center", gap: 10 },
  cutThoughtQuestionText: { fontSize: 17, fontWeight: "600", textAlign: "center" },
  cutThoughtButtonsRow: { flexDirection: "row-reverse", gap: 12 },
  cutThoughtButton: { backgroundColor: "#00B0FF", borderRadius: 10, paddingVertical: 10, paddingHorizontal: 28 },
  cutThoughtButtonText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  cutThoughtWriteRow: { width: "100%", flexDirection: "row-reverse", gap: 8, alignItems: "center" },
  cutThoughtWriteInput: { flex: 1, borderWidth: 1, borderColor: "#ccc", borderRadius: 10, padding: 12, fontSize: 15 },
  cutThoughtSkipButton: { borderWidth: 1, borderColor: "#00B0FF", borderRadius: 10, paddingVertical: 10, paddingHorizontal: 16 },
  cutThoughtSkipButtonText: { color: "#00B0FF", fontWeight: "600", fontSize: 14 },
});
