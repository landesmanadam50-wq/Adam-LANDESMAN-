import { Pressable, Text, TextInput, View, StyleSheet } from "react-native";

import type { ActNowSessionState, BodyLanguageOptionId } from "../../arc/actNowFlow.ts";
import {
  ACT_NOW_BODY_LANGUAGE_OPTIONS,
  resolveBodyLanguageArousalMode,
  resolveEncodingCapabilityImageryMantra,
  resolveEncodingImageryMantra,
} from "../../arc/actNowFlow.ts";
import type { ActNowStepCopy } from "../../arc/actNowCopy.ts";
import { ARC_ACCEPTANCE_ENCODING_IMAGERY_TEXT, CUT_THOUGHT_NO_THOUGHT_MESSAGE, CUT_THOUGHT_WRITE_THOUGHT_PLACEHOLDER } from "../../arc/actNowCopy.ts";
import type { FeelingCatalogKey } from "../../arc/feelingCatalog.ts";
import { resolveEncodingSpreadMantra, resolveFeelingLabel } from "../../arc/feelingCatalog.ts";
import { resolveBodyLanguageInstructionLines } from "../../arc/bodyLanguageSecondPersonCopy.ts";
import type { ArcMantra } from "../../arc/arcMantra.ts";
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
 *
 * Presence/Encoding Upgrade task, Part B: encoding gains a NEW first
 * phase, "mantra_selection" -- the SAME parent-owned pattern as
 * cut_thought above (this component only renders the current phase;
 * the parent screen owns the mantra list/draft/selection state AND the
 * actual resolveOrCreateArcMantra/upsertArcMantra writes, mirroring
 * how it already owns presenceThoughtPresent's writes). No auto-advance
 * timer here (unlike the EXISTING spreading -> imagery transition,
 * untouched below) -- only the explicit confirm button moves on, and
 * the circle's own onAdvance is neutered during this phase for the
 * exact same "a stray tap must never skip a not-yet-made choice"
 * reason as cut_thought's own "question" phase.
 */
export type EncodingPhase = "mantra_selection" | "spreading" | "imagery";
export type CutThoughtPhase = "question" | "no_message" | "write_thought";

export interface ActNowCircleStepRendererProps {
  session: ActNowSessionState;
  copy: ActNowStepCopy;
  encodingPhase: EncodingPhase;
  /**
   * ARC Feel task: "task" (the default) is Need ARC's/ARC Behaviour's
   * own existing encoding imagery (resolveEncodingImageryMantra,
   * action-focused) -- every existing caller omits this prop and is
   * completely unaffected. Every OTHER circle step
   * (cut_thought/widen_field/sound_awareness/acceptance/regulation) is
   * unaffected by this prop either way.
   *
   * Contextual Learning + ARC Urge task, Part C step 6: "arc_urge_capability"
   * swaps the "imagery" phase to resolveEncodingCapabilityImageryMantra
   * instead -- adapts to session.taskPhase (continuing/starting the
   * linked task, or performing the chosen need-answering action between
   * tasks), never session.desiredSuccessText/resolveEncodingImageryMantra's
   * own plain-task resolver. This track's own mandatory action-imagery
   * mechanism stays completely untouched by the ARC Method Upgrade
   * task below (confirmed with the user -- independently mandatory,
   * predates it).
   *
   * ARC Method Upgrade task, Part B: "feel"/"arc_urge_acceptance" no
   * longer have any "imagery" phase content at all (empty
   * belowCircleLines) -- per the user's own section-6 sequence, both
   * tracks end at the mantra. resolveEncodingFeelingImageryMantra,
   * which used to supply this, is deleted entirely as dead code.
   */
  mode?: "task" | "feel" | "arc_urge_capability" | "arc_urge_acceptance";
  /** Generic step-advance, used by every circle step EXCEPT encoding and cut_thought (widen_field/sound_awareness/acceptance/regulation/presence_dual_attention/presence_attention_transfer). */
  onAdvance: () => void;
  /** Encoding's own 2-phase advance -- see this file's own doc above for why the parent, not this component, owns it. */
  onEncodingAdvance: () => void;
  /** MethodUnify Stage 8: ability_encoding's own finish -- always terminal (resolveNextStepForSession's own case for it returns null), so a tap must call finishFlow directly, never the generic onAdvance (which would be a silent no-op for a terminal step). */
  onAbilityEncodingAdvance: () => void;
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
  /** Presence/Encoding Upgrade task, Part B: encoding's own "mantra_selection" phase -- the parent-loaded mantra list, already sorted by like count descending (arc/arcEnjoyPreferences.ts's own sortByPreferenceBoost), for the chip row below. */
  mantraOptions: ArcMantra[];
  mantraDraftText: string;
  selectedMantraId: string | null;
  onMantraDraftTextChange: (text: string) => void;
  onSelectExistingMantra: (mantra: ArcMantra) => void;
  /** Confirms the mantra (write-new or picked-from-history), persists it, and transitions the local phase to "spreading" -- all owned by the parent, same as every other confirm/advance in this component. */
  onConfirmMantra: () => void;
  /**
   * ARC Method Upgrade task, Part A: the regulation step's own
   * independent body-language like row -- shown only when
   * session.selectedBodyLanguageOptionIds is non-empty. The parent
   * owns the actual category/scope resolution, storage and dedup
   * (exactly like every other like signal on this screen); this
   * component only ever renders the current liked state and forwards
   * a tap.
   */
  isRegulationBodyLanguageLiked: (optionId: BodyLanguageOptionId) => boolean;
  onLikeRegulationBodyLanguage: (optionId: BodyLanguageOptionId) => void;
  /**
   * ARC Method Upgrade task, Part B: encoding's own two independent
   * in-context likes -- positive body language (one row per
   * session.selectedPositiveBodyLanguageOptionIds, naturally absent
   * when empty) and the personal mantra (always shown, regardless of
   * reinforcement). Same "parent owns scope/storage/dedup, this
   * component only renders + forwards taps" shape as the regulation
   * like above.
   */
  isPositiveBodyLanguageLiked: (optionId: BodyLanguageOptionId) => boolean;
  onLikePositiveBodyLanguage: (optionId: BodyLanguageOptionId) => void;
  isPersonalMantraLiked: boolean;
  onLikePersonalMantra: () => void;
  /**
   * MethodUnify Stage 9: ability_encoding's own two independent in-
   * context likes -- the ability body language (shown only for a real
   * catalog option, never a custom one) and the ability mantra (same
   * catalog-only restriction). Same "parent owns scope/storage/dedup,
   * this component only renders + forwards taps" shape as every other
   * like above.
   */
  isAbilityBodyLanguageLiked: (optionId: BodyLanguageOptionId) => boolean;
  onLikeAbilityBodyLanguage: (optionId: BodyLanguageOptionId) => void;
  isAbilityMantraLiked: boolean;
  onLikeAbilityMantra: () => void;
}

export default function ActNowCircleStepRenderer({
  session,
  copy,
  encodingPhase,
  mode = "task",
  onAdvance,
  onEncodingAdvance,
  onAbilityEncodingAdvance,
  onHeardSoundTextChange,
  cutThoughtPhase,
  onAnswerThoughtPresent,
  onCutThoughtAdvance,
  onThoughtTextChange,
  onSkipThoughtWrite,
  mantraOptions,
  mantraDraftText,
  selectedMantraId,
  onMantraDraftTextChange,
  onSelectExistingMantra,
  onConfirmMantra,
  isRegulationBodyLanguageLiked,
  onLikeRegulationBodyLanguage,
  isPositiveBodyLanguageLiked,
  onLikePositiveBodyLanguage,
  isPersonalMantraLiked,
  onLikePersonalMantra,
  isAbilityBodyLanguageLiked,
  onLikeAbilityBodyLanguage,
  isAbilityMantraLiked,
  onLikeAbilityMantra,
}: ActNowCircleStepRendererProps) {
  // Contextual Learning + ARC Urge task, Part C step 20 (end-to-end
  // regression): mode-aware, same split as the encoding imagery
  // ternary below -- a capability-track selectedFeeling key (e.g.
  // "self_efficacy") is never a member of SUPPORTIVE_FEELINGS, so
  // looking it up there would silently resolve to "" even when a real
  // catalog feeling was chosen, breaking resolveEncodingSpreadMantra's
  // own "normal spreading text" for this track.
  const feelingCatalogKey: FeelingCatalogKey =
    mode === "arc_urge_capability" ? "capability" : mode === "arc_urge_acceptance" ? "selfAcceptance" : "supportive";
  const feelingLabel = resolveFeelingLabel(feelingCatalogKey, session.selectedFeeling, session.customFeelingText);
  if (session.currentStep === "encoding") {
    // Presence/Encoding Upgrade task, Part B: the NEW first phase --
    // "איזו מנטרה אתה רוצה לחזק?" -- rendered on the SAME continuously-
    // mounted circle, never a separate screen. The circle's own
    // onAdvance is neutered here for the same reason as cut_thought's
    // own "question" phase: a stray tap must never silently skip an
    // not-yet-made choice.
    if (encodingPhase === "mantra_selection") {
      const canConfirmMantra = !!selectedMantraId || mantraDraftText.trim().length > 0;
      return (
        <View style={styles.circleWrap}>
          <ArcBodyMantraCircle
            stage="encoding"
            mantra=""
            presenceColor="#00B0FF"
            contractionRegions={[]}
            closureRegions={[]}
            // ARC Method Upgrade task, Part A: encoding's own circle
            // always reads the POSITIVE body-language fields now,
            // never the regulation ones -- see positiveOpeningRegions'
            // own doc comment in arc/actNowFlow.ts.
            openingRegions={session.positiveOpeningRegions}
            arousalMode={resolveBodyLanguageArousalMode(session.selectedPositiveBodyLanguageOptionIds)}
            // Stuck-flow fix: every encoding sub-screen shares stage
            // "encoding", so without its own stepId a tap here (even on
            // this neutered circle) used up ArcBodyMantraCircle's
            // one-advance-per-stage guard and the NEXT sub-screen
            // ("spreading") then ignored every tap -- the flow froze.
            stepId="encoding_mantra_selection"
            onAdvance={noop}
          />
          <Text style={styles.mantraQuestionText}>איזו מנטרה אתה רוצה לחזק?</Text>
          {mantraOptions.length > 0 && (
            <View style={styles.chipRow}>
              {mantraOptions.map((option) => {
                const selected = selectedMantraId === option.id;
                return (
                  <Pressable key={option.id} style={[styles.chip, selected && styles.chipSelected]} onPress={() => onSelectExistingMantra(option)}>
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{option.text}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}
          <TextInput
            style={styles.mantraDraftInput}
            placeholder="כתוב מנטרה חדשה"
            value={selectedMantraId ? "" : mantraDraftText}
            onChangeText={onMantraDraftTextChange}
            textAlign="right"
          />
          <Pressable style={[styles.cutThoughtButton, !canConfirmMantra && styles.mantraConfirmButtonDisabled]} disabled={!canConfirmMantra} onPress={onConfirmMantra}>
            <Text style={styles.cutThoughtButtonText}>אישור</Text>
          </Pressable>
        </View>
      );
    }
    // ARC Method Upgrade task, Part B: hasReinforcedFeeling is the one
    // flag both phases below key off -- true the moment a positive
    // feeling is known this session, false only on ARC Act's own
    // no-reinforcement path (the sole way to reach encoding without
    // one: every other mode always has one by this point).
    const hasReinforcedFeeling = !!(session.selectedFeeling || session.customFeelingText?.trim());
    // ARC Acceptance Redesign task: this track never picks a positive
    // feeling at all any more (hasReinforcedFeeling is always false for
    // it) -- its own compassion-spreading content is unconditional
    // instead, driven by the FIXED body-language already pre-filled
    // into the REGULATION slot (never the positive one, which this
    // mode's new step sequence never touches) by
    // createArcUrgeAcceptanceSession.
    const isSelfAcceptance = mode === "arc_urge_acceptance";
    // "spreading" now combines the chosen positive body language's own
    // second-person state lines with the feeling-spreading sentence --
    // together they ARE the combined, simplified encoding instruction
    // (e.g. "הגב שלך ישר. אתה שם לב לגוף ומאפשר לתחושת המסוגלות
    // להתפשט בתוכו."). Empty when no positive feeling was ever
    // reinforced -- nothing to describe.
    const spreadingLines = isSelfAcceptance
      ? [...resolveBodyLanguageInstructionLines(session.selectedBodyLanguageOptionIds), resolveEncodingSpreadMantra("חמלה")]
      : hasReinforcedFeeling
      ? [...resolveBodyLanguageInstructionLines(session.selectedPositiveBodyLanguageOptionIds), resolveEncodingSpreadMantra(feelingLabel)]
      : [];
    // "imagery" per mode: feel ends at the mantra with nothing further
    // (resolveEncodingFeelingImageryMantra, which used to supply this,
    // is deleted as dead code); capability stays byte-for-byte
    // unchanged (confirmed with the user -- independently mandatory,
    // predates this change). ARC Acceptance Redesign task:
    // arc_urge_acceptance's own imagery is the merged self-observation-
    // from-outside + compassion/acceptance line (the old standalone
    // "side_view_imagery" step's content, now folded in here per the
    // redesigned 7-stage spec's own closing stage). ARC Act Restructure
    // task: mode "task" has NO imagery content here at all any more --
    // action imagery moved into the new ability-rating tail (merged
    // into "ability_encoding"'s own "imagery" sub-phase, or the
    // standalone "action_imagery" step), reached after this step
    // finishes, never shown here or twice.
    const imageryText = isSelfAcceptance
      ? ARC_ACCEPTANCE_ENCODING_IMAGERY_TEXT
      : mode === "arc_urge_capability"
      ? resolveEncodingCapabilityImageryMantra(session.taskPhase, session.firstActionText, session.needAnsweringActionText)
      : "" /* mode "feel" ends at the mantra; mode "task" has its own action imagery moved to the new ability-rating tail below -- never shown here */;
    const belowCircleLines = encodingPhase === "spreading" ? spreadingLines : imageryText ? [imageryText] : [];
    // ARC Acceptance Redesign task: this track's own fixed body
    // language lives in the REGULATION slot (openingRegions/
    // selectedBodyLanguageOptionIds), never the positive one -- every
    // other mode keeps reading the positive slot here, unchanged.
    const encodingOpeningRegions = isSelfAcceptance ? session.openingRegions : session.positiveOpeningRegions;
    const encodingArousalOptionIds = isSelfAcceptance ? session.selectedBodyLanguageOptionIds : session.selectedPositiveBodyLanguageOptionIds;
    return (
      <View style={styles.circleWrap}>
        <ArcBodyMantraCircle
          stage="encoding"
          mantra={session.personalMantraText ?? ""}
          belowCircleLines={belowCircleLines}
          presenceColor="#00B0FF"
          contractionRegions={[]}
          closureRegions={[]}
          openingRegions={encodingOpeningRegions}
          arousalMode={resolveBodyLanguageArousalMode(encodingArousalOptionIds)}
          stepId={`encoding_${encodingPhase}`}
          onAdvance={onEncodingAdvance}
        />
        {/*
          ARC Method Upgrade task, Part B: the two independent in-
          context likes -- positive body language (one row per
          selected option, naturally absent when hasReinforcedFeeling
          is false) and the personal mantra (always shown). Shown
          across both "spreading" and "imagery" so liking stays
          possible for as long as the mantra/body-language choice is
          still on screen.
        */}
        {session.selectedPositiveBodyLanguageOptionIds.length > 0 && (
          <View style={styles.regulationLikeRow}>
            {session.selectedPositiveBodyLanguageOptionIds.map((optionId) => {
              const option = ACT_NOW_BODY_LANGUAGE_OPTIONS.find((entry) => entry.id === optionId);
              if (!option) return null;
              return (
                <Pressable key={optionId} style={styles.regulationLikeButton} onPress={() => onLikePositiveBodyLanguage(optionId)}>
                  <Text style={styles.regulationLikeButtonText}>
                    {isPositiveBodyLanguageLiked(optionId) ? "♥ " : "♡ "}
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
        {!!session.personalMantraId && (
          <View style={styles.regulationLikeRow}>
            <Pressable style={styles.regulationLikeButton} onPress={onLikePersonalMantra}>
              <Text style={styles.regulationLikeButtonText}>
                {isPersonalMantraLiked ? "♥ " : "♡ "}
                {session.personalMantraText}
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    );
  }

  /**
   * MethodUnify Stage 7, ARC Act Restructure task: the ability-
   * dimension encoding exercise -- reached only when a real ability
   * gap exists (arc/actNowFlow.ts's resolveAbilityGap > 0, decided at
   * the "ability_rating" step's own case in resolveNextStepForSession),
   * never otherwise. Reuses the EXACT SAME circle/mantra/body-scan
   * machinery as positive-feeling encoding's own "spreading" phase --
   * same ArcBodyMantraCircle, same resolveBodyLanguageInstructionLines,
   * same stage -- fed with the identity's pre-configured ability
   * profile instead of a freshly-chosen one. No mantra_selection
   * sub-phase (the ability mantra is pre-configured, never re-picked),
   * but NOW 2-phase like regular "encoding": "spreading" is this
   * step's own original content (body-language lines + the fixed
   * instruction sentence, unchanged); "imagery" is the ACTION imagery
   * merged in here (resolveEncodingImageryMantra, `hasReinforcedFeeling`
   * always true -- a configured ability mantra always exists on this
   * path) -- never shown a second time at regular "encoding," which
   * has no imagery content of its own for mode "task" any more.
   */
  if (session.currentStep === "ability_encoding") {
    const abilityBodyLanguageLines =
      session.selectedAbilityBodyLanguageOptionId && session.selectedAbilityBodyLanguageOptionId !== "custom"
        ? resolveBodyLanguageInstructionLines([session.selectedAbilityBodyLanguageOptionId])
        : session.customAbilityBodyLanguageText
        ? [session.customAbilityBodyLanguageText]
        : [];
    const abilityArousalOptionIds: BodyLanguageOptionId[] =
      session.selectedAbilityBodyLanguageOptionId && session.selectedAbilityBodyLanguageOptionId !== "custom" ? [session.selectedAbilityBodyLanguageOptionId] : [];
    const abilityImageryText = resolveEncodingImageryMantra(session.firstActionText, session.desiredSuccessText, true);
    const abilityBelowCircleLines = encodingPhase === "spreading" ? [...abilityBodyLanguageLines, copy.instruction] : abilityImageryText ? [abilityImageryText] : [];
    return (
      <View style={styles.circleWrap}>
        <ArcBodyMantraCircle
          stage="encoding"
          mantra={session.abilityMantraText ?? ""}
          belowCircleLines={abilityBelowCircleLines}
          presenceColor="#00B0FF"
          contractionRegions={[]}
          closureRegions={[]}
          openingRegions={session.abilityOpeningRegions}
          arousalMode={resolveBodyLanguageArousalMode(abilityArousalOptionIds)}
          stepId={`ability_encoding_${encodingPhase}`}
          onAdvance={onAbilityEncodingAdvance}
        />
        {/*
          MethodUnify Stage 9: the two independent in-context likes --
          shown only for a real catalog option/mantra (never a custom
          one, which has no catalog id to attach a like to). Mirrors
          the positive-body-language/personal-mantra like rows above,
          scoped by taskIdentityId instead.
        */}
        {session.selectedAbilityBodyLanguageOptionId && session.selectedAbilityBodyLanguageOptionId !== "custom" && (
          <View style={styles.regulationLikeRow}>
            {(() => {
              const option = ACT_NOW_BODY_LANGUAGE_OPTIONS.find((entry) => entry.id === session.selectedAbilityBodyLanguageOptionId);
              if (!option) return null;
              return (
                <Pressable style={styles.regulationLikeButton} onPress={() => onLikeAbilityBodyLanguage(option.id)}>
                  <Text style={styles.regulationLikeButtonText}>
                    {isAbilityBodyLanguageLiked(option.id) ? "♥ " : "♡ "}
                    {option.label}
                  </Text>
                </Pressable>
              );
            })()}
          </View>
        )}
        {!!session.abilityMantraId && session.abilityMantraId !== "custom" && (
          <View style={styles.regulationLikeRow}>
            <Pressable style={styles.regulationLikeButton} onPress={onLikeAbilityMantra}>
              <Text style={styles.regulationLikeButtonText}>
                {isAbilityMantraLiked ? "♥ " : "♡ "}
                {session.abilityMantraText}
              </Text>
            </Pressable>
          </View>
        )}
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
          // Bug fix: cut_thought's own 3 sub-phases all share this
          // SAME stage value for their entire duration (currentStep
          // itself never changes until a real advance happens) -- a
          // stray tap during "question" (where onAdvance is a noop)
          // would otherwise permanently consume the tap-advance guard,
          // silently swallowing the LATER real advance tap on
          // "no_message"/"write_thought". Keying on the sub-phase too
          // re-arms the guard on every phase change.
          stepId={`cut_thought_${cutThoughtPhase}`}
          // Bug fix: never session.resolvedFeelingMantra here -- cut_thought
          // is reached BEFORE the trainee has chosen (or reused) a positive
          // feeling this run (resolveNextStepForSession's own graph puts
          // goal_feeling/unpleasant_feeling_check well after it). For most
          // sessions resolvedFeelingMantra is still "" at this point anyway,
          // but a task with a preferred SavedArcExercise pre-fills it right
          // at session creation (applySavedArcExerciseToSession) for reuse
          // LATER -- showing it already here leaked tomorrow's mantra before
          // the trainee ever made (or was asked) today's choice.
          mantra=""
          // Need ARC Choice Algorithm/Presence task, Part C: the
          // free-breathing instruction is shown SIMULTANEOUSLY with the
          // thought-present question, on this same "question" phase --
          // never a separate step/screen, never a paced breathing timer.
          // "no_message"/"write_thought" keep their own distinct text,
          // completely unchanged.
          belowCircleLines={cutThoughtPhase === "question" ? (copy.instruction ? [copy.instruction] : []) : cutThoughtPhase === "no_message" ? [CUT_THOUGHT_NO_THOUGHT_MESSAGE] : []}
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

  const stageMap: Record<string, { stage: Parameters<typeof ArcBodyMantraCircle>[0]["stage"]; contraction: boolean; showMantra: boolean }> = {
    // Bug fix: widen_field/sound_awareness/presence_dual_attention/
    // presence_attention_transfer all come BEFORE the trainee chooses (or
    // reuses) a positive feeling this run (resolveNextStepForSession's own
    // graph reaches goal_feeling/unpleasant_feeling_check only afterwards)
    // -- same reasoning as cut_thought's own mantra="" fix above. acceptance/
    // regulation are reached only AFTER that choice (or a reused preferred
    // one) is already resolved, so they keep showing it, unchanged.
    widen_field: { stage: "visual_field", contraction: false, showMantra: false },
    sound_awareness: { stage: "sound_awareness", contraction: false, showMantra: false },
    acceptance: { stage: "acceptance_part_two", contraction: true, showMantra: true },
    regulation: { stage: "regulation", contraction: false, showMantra: true },
    presence_dual_attention: { stage: "center_attention", contraction: false, showMantra: false },
    presence_attention_transfer: { stage: "center_attention", contraction: false, showMantra: false },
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
        // Bug fix: presence_dual_attention and presence_attention_transfer
        // both map to the SAME stage ("center_attention") above -- without
        // this, the tap that advances from one into the other never
        // re-arms the guard (stage didn't change), so every further tap
        // on presence_attention_transfer was silently swallowed, a dead
        // end for the trainee. session.currentStep is always a finer
        // discriminator than `stage` across this whole stageMap.
        stepId={session.currentStep}
        mantra={mapping.showMantra ? session.resolvedFeelingMantra : ""}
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
      {/*
        ARC Method Upgrade task, Part A: the regulation step's own
        independent body-language like row -- shown only when there's
        something to like (selectedBodyLanguageOptionIds is non-empty,
        which it naturally isn't on any path that never visited
        choose_body_language at all). Separate from, and never mixed
        with, the picker's own generic per-chip like or encoding's own
        positive-body-language like.
      */}
      {session.currentStep === "regulation" && session.selectedBodyLanguageOptionIds.length > 0 && (
        <View style={styles.regulationLikeRow}>
          {session.selectedBodyLanguageOptionIds.map((optionId) => {
            const option = ACT_NOW_BODY_LANGUAGE_OPTIONS.find((entry) => entry.id === optionId);
            if (!option) return null;
            return (
              <Pressable key={optionId} style={styles.regulationLikeButton} onPress={() => onLikeRegulationBodyLanguage(optionId)}>
                <Text style={styles.regulationLikeButtonText}>
                  {isRegulationBodyLanguageLiked(optionId) ? "♥ " : "♡ "}
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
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
  mantraQuestionText: { fontSize: 17, fontWeight: "600", textAlign: "center" },
  chipRow: { width: "100%", flexDirection: "row-reverse", flexWrap: "wrap", gap: 8, justifyContent: "center" },
  chip: { borderWidth: 1, borderColor: "#00B0FF", borderRadius: 16, paddingVertical: 8, paddingHorizontal: 14 },
  chipSelected: { backgroundColor: "#00B0FF" },
  chipText: { color: "#00B0FF", fontSize: 14 },
  chipTextSelected: { color: "#fff" },
  mantraDraftInput: { width: "100%", borderWidth: 1, borderColor: "#ccc", borderRadius: 10, padding: 12, fontSize: 15 },
  mantraConfirmButtonDisabled: { opacity: 0.5 },
  regulationLikeRow: { width: "100%", flexDirection: "row-reverse", flexWrap: "wrap", gap: 8, justifyContent: "center" },
  regulationLikeButton: { borderWidth: 1, borderColor: "#00B0FF", borderRadius: 16, paddingVertical: 8, paddingHorizontal: 14 },
  regulationLikeButtonText: { color: "#00B0FF", fontSize: 14 },
});
