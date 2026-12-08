/**
 * arc/supportiveExperienceContext.ts
 *
 * Need ARC / ARC Focus / ARC Behaviour Expansion task, section 8: the
 * ONE shared mechanism for passing a chosen positive feeling + chosen
 * body-language component(s) + the resulting mantra/instruction text +
 * the current exercise's context between Need ARC
 * (live/ActNowFlowScreen.tsx), ARC Focus, and ARC Behaviour -- never a
 * separate, per-feature copy of this same data.
 *
 * Modeled directly on arc/actNowSaving.ts's own capture/apply pattern
 * (pure functions, no I/O, a generated-id + persisted-record shape) --
 * deliberately NOT built on arc/sharedLiveSessionFacts.ts or
 * arc/pendingSharedActionExecution.ts, both confirmed zero-live-caller
 * scaffolding from an unrelated, now-dormant ArcGoal/Personal-
 * Development unification effort.
 *
 * Two producers of this exact same shape (the crux of "one shared
 * mechanism, never leaking stale data from a previous exercise run"):
 *  - captureSupportiveExperienceContextFromActNowSession: a completed
 *    (or in-progress) Need ARC session really ran the full flow.
 *  - createSupportiveExperienceContextFromGreatPathChoice: the "מעולה"
 *    great-path picker chose a feeling + body-language directly,
 *    without ever running Need ARC at all.
 * Both must produce byte-identical derived fields for equivalent
 * inputs -- see this module's own test for that invariant.
 *
 * Persistence (single resumable slot, same convention as
 * data/storage.ts's own loadArcFocusSession/saveArcFocusSession/
 * clearArcFocusSession) lives in data/storage.ts, not here -- this
 * module stays pure, no React, no AsyncStorage.
 */

import type { BodyLanguageOptionId } from "./actNowFlow.ts";
import type { ActNowSessionState } from "./actNowFlow.ts";
import { resolveBodyLanguageInstructionLines } from "./bodyLanguageSecondPersonCopy.ts";
import { resolveSecondPersonFeelingStatement, resolveSupportiveFeelingMantra } from "./supportiveFeelingCatalog.ts";

export type SupportiveExperienceOrigin =
  | { kind: "need_arc"; taskId: string | null }
  | { kind: "arc_focus"; practiceId: string; taskId: string | null }
  | { kind: "arc_behaviour"; taskId: string };

export interface SupportiveExperienceContext {
  id: string;
  origin: SupportiveExperienceOrigin;
  selectedFeeling: string | null;
  customFeelingText: string | null;
  resolvedFeelingMantra: string;
  secondPersonFeelingStatement: string;
  selectedBodyLanguageOptionIds: BodyLanguageOptionId[];
  bodyLanguageInstructionLines: string[];
  createdAt: string;
  updatedAt: string;
}

export function generateSupportiveExperienceContextId(): string {
  return `supportive-context-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Projects a completed (or in-progress -- callers decide when) Need
 * ARC session into the shared shape. ARC Method Upgrade task, Part A:
 * reads the POSITIVE body-language field, never the regulation one --
 * this context feeds ARC Focus/ARC Behaviour's own "stay in this body
 * language" banner, which is about the desired state being reinforced
 * going forward, never the calming mechanism used mid-exercise to
 * regulate a negative feeling. Naturally empty on the one path that
 * can reach this without ever choosing one (ARC Feel/ARC Urge self-
 * acceptance's own early "ready for action" exit before ever
 * reinforcing a positive feeling) -- consistent with selectedFeeling
 * itself being empty on that same path.
 */
export function captureSupportiveExperienceContextFromActNowSession(
  session: ActNowSessionState,
  origin: SupportiveExperienceOrigin,
  id: string,
  now: string
): SupportiveExperienceContext {
  return {
    id,
    origin,
    selectedFeeling: session.selectedFeeling,
    customFeelingText: session.customFeelingText,
    resolvedFeelingMantra: session.resolvedFeelingMantra,
    secondPersonFeelingStatement: resolveSecondPersonFeelingStatement(session.selectedFeeling, session.customFeelingText),
    selectedBodyLanguageOptionIds: session.selectedPositiveBodyLanguageOptionIds,
    bodyLanguageInstructionLines: resolveBodyLanguageInstructionLines(session.selectedPositiveBodyLanguageOptionIds),
    createdAt: now,
    updatedAt: now,
  };
}

/** Builds the same shape directly from a "מעולה" great-path pick -- the other producer, which never runs Need ARC at all. */
export function createSupportiveExperienceContextFromGreatPathChoice(
  origin: SupportiveExperienceOrigin,
  selectedFeeling: string | null,
  customFeelingText: string | null,
  selectedBodyLanguageOptionIds: BodyLanguageOptionId[],
  id: string,
  now: string
): SupportiveExperienceContext {
  return {
    id,
    origin,
    selectedFeeling,
    customFeelingText,
    resolvedFeelingMantra: resolveSupportiveFeelingMantra(selectedFeeling, customFeelingText),
    secondPersonFeelingStatement: resolveSecondPersonFeelingStatement(selectedFeeling, customFeelingText),
    selectedBodyLanguageOptionIds,
    bodyLanguageInstructionLines: resolveBodyLanguageInstructionLines(selectedBodyLanguageOptionIds),
    createdAt: now,
    updatedAt: now,
  };
}

/** Re-tags an existing context's own origin (e.g. a great-path pick made generically, then attached to a specific ARC Behaviour task) -- updates nothing else. */
export function retagSupportiveExperienceContextOrigin(context: SupportiveExperienceContext, origin: SupportiveExperienceOrigin, now: string): SupportiveExperienceContext {
  return { ...context, origin, updatedAt: now };
}
