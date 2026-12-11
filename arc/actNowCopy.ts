/**
 * arc/actNowCopy.ts
 *
 * Need ARC's own flat, per-step instruction/question copy table --
 * deliberately small (the mantra shown alongside each step comes from
 * a DIFFERENT source: arc/supportiveFeelingCatalog.ts's resolved
 * mantra, or arc/actNowFlow.ts's resolveEncodingImageryMantra for the
 * closing step) -- this file only ever holds the step's own fixed
 * instruction/question frame, never a mantra.
 */

import type { ActNowStepId } from "./actNowFlow.ts";

export interface ActNowStepCopy {
  instruction: string;
  question?: string;
}

export const ACT_NOW_STEP_COPY: Record<ActNowStepId, ActNowStepCopy> = {
  competing_urge_check: { instruction: "", question: "האם יש משהו אחר שאתה רוצה לעשות כרגע במקום הפעולה המתוכננת?" },
  // ARC Urge Choice Algorithm task, Part A: reached only after "yes"
  // above -- 0-5 continues to competing_urge_stop unchanged; 6-10 hands
  // this session off to the ARC Urge capability track.
  competing_urge_intensity: { instruction: "", question: "מה עוצמת הדחף?" },
  competing_urge_stop: { instruction: "עצור לרגע, מבלי לנסות להעלים את הרצון או לפעול לפיו באופן אוטומטי.", question: "" },
  competing_urge_awareness: { instruction: "שים לב לרצון לבצע את הפעולה האחרת. הכר בקיומו מבלי לשפוט אותו ומבלי לנסות לשנות אותו.", question: "" },
  competing_urge_outside_view: {
    instruction: "דמיין את עצמך מנקודת מבט חיצונית, כאילו אתה מתבונן בעצמך מהצד בזמן שאתה מבצע את הפעולה שאתה רוצה לעשות כרגע.",
    question: "",
  },
  presence_rating: { instruction: "", question: "עד כמה אתה מרגיש נוכח ברגע הזה?" },
  // Presence/Encoding Upgrade task, Part A: cut_thought is now a
  // multi-phase step (see live/components/ActNowCircleStepRenderer.tsx's
  // own CutThoughtPhase) -- `question` is shown on its own first
  // ("question") phase; CUT_THOUGHT_NO_THOUGHT_MESSAGE below is a
  // DIFFERENT, deliberately-distinct string shown only on the "no"
  // sub-phase, never this `instruction`.
  //
  // Need ARC Choice Algorithm/Presence task, Part C: `instruction` is
  // now shown SIMULTANEOUSLY with `question`, on that same "question"
  // sub-phase only -- free, unpaced breathing alongside thought
  // identification, never a separate step/screen/timer.
  cut_thought: { instruction: "אתה מאפשר לעצמך לנשום באופן חופשי וטבעי", question: "האם יש מחשבה שנוכחת כרגע?" },
  presence_dual_attention: { instruction: "אתה שם לב לנקודה ובו־זמנית שם לב למחשבה שלך." },
  presence_attention_transfer: { instruction: "אתה מעביר את תשומת הלב לנקודה." },
  widen_field: { instruction: "הרחבת שדה הראייה" },
  sound_awareness: { instruction: "תשומת לב לצלילים", question: "איזה צליל אתה שומע עכשיו?" },
  unpleasant_feeling_check: { instruction: "", question: "האם אתה חווה רגש לא נעים כרגע?" },
  unpleasant_feeling_name: { instruction: "זה שלב רשות -- אפשר להמשיך בלי לבחור", question: "איזה רגש זה? (רשות)" },
  dwell_in_sensation: { instruction: "שהייה בתחושה" },
  // ARC Method Upgrade task, Part A: now reachable ONLY via the
  // dwell_in_sensation path (regulation-only), never via goal_feeling's
  // own redirect any more -- copy reframed accordingly, no mode
  // branching needed (same question for every mode that reaches it).
  choose_body_language: { instruction: "דמיון ובחירת שפת הגוף", question: "איזה שינוי בשפת הגוף יכול לעזור לך להרגיש מאוזן יותר כרגע?" },
  acceptance: { instruction: "שים לב גם לאזורים המכווצים, אם ישנם, וגם לפתיחה" },
  acceptance_choice: { instruction: "", question: "מה עכשיו?" },
  // ARC Method Upgrade task, Part A: the question itself is now
  // mode-aware -- see resolveGoalFeelingQuestion below, which
  // live/ActNowFlowScreen.tsx's renderGoalFeeling() calls instead of
  // reading this entry's own `question` directly. This entry's
  // `question` stays as the "task" mode default/fallback only.
  goal_feeling: { instruction: "בחר רגש שתרצה לחזק", question: "איזה רגש תרצה לחזק כדי שיתרום לביצוע הפעולה?" },
  // ARC Method Upgrade task, Part A: the independent "positive"
  // body-language step, reached only once a positive feeling to
  // reinforce is already known (right after goal_feeling) -- never the
  // same question as choose_body_language above, and never re-asked if
  // a regulation body language already exists (that's a SEPARATE
  // selection now, offered via its own explicit "reuse" button instead).
  choose_positive_body_language: { instruction: "דמיון ובחירת שפת הגוף", question: "איזו שפת גוף יכולה לעזור לך לחזק את הרגש שבחרת?" },
  regulation: { instruction: "המשך להעמיק בעדינות את הפתיחה" },
  encoding: { instruction: "פתח את התנועה עד הסוף, בטווח שנוח לך" },
  // Contextual Learning + ARC Urge task, Part C steps 2/3: ARC Urge
  // capability-track-only steps.
  urge_body_mark: { instruction: "", question: "סמן בסימולציית הגוף את האזור שבו אתה מרגיש את הרצון לפעול על פי הדחף." },
  need_selection: { instruction: "", question: "על איזה צורך הדחף שלך מנסה לענות?" },
  need_answering_action_choice: { instruction: "", question: "איזו פעולה אחרת יכולה לענות על הצורך שלך?" },
  // Contextual Learning + ARC Urge task, Part D step 1: the ARC Urge
  // self-acceptance track's own pre-presence step. Instruction only
  // (no question) -- renderSideViewImagery (a later stage) reuses
  // renderCompetingUrgeStep's exact "fixed instruction text passed as
  // the mantra prop" pattern, never ActNowCircleStepRenderer's own
  // resolvedFeelingMantra (still blank at this point in the flow).
  side_view_imagery: { instruction: "אתה מתבונן בעצמך ובמצב שבו פעלת לפי הדחף, מהצד." },
  // MethodUnify task, Phase 1/2: ARC Act's own first question -- only
  // ever reached when the task identity has a configured
  // requiredAbilityLevel (the screen layer skips straight to
  // competing_urge_check otherwise, never asking this).
  ability_rating: { instruction: "", question: "עד כמה אתה מרגיש מסוגל לבצע את המשימה כרגע?" },
  // MethodUnify task, Phase 1/2: reached only when a real ability gap
  // exists. The actual combined sentence (body language + mantra +
  // spreading) is assembled by a dedicated resolver (a later stage,
  // mirroring resolveEncodingSpreadMantra) -- this entry's own
  // `instruction` is only the generic fallback frame for a configured
  // identity whose body language/mantra are both still unset.
  ability_encoding: { instruction: "אתה שם לב לגוף ומאפשר לתחושת המסוגלות להתפשט בתוכו." },
};

/**
 * Presence/Encoding Upgrade task, Part A: cut_thought's own "no"
 * sub-phase message -- deliberately DIFFERENT wording from the
 * existing "תשומת לב לנקודה" instruction this step used to show
 * unconditionally (per the user's own exact spec text), never the
 * same string reused. Not part of ACT_NOW_STEP_COPY since it belongs
 * to one sub-phase of a step, not a whole step.
 */
export const CUT_THOUGHT_NO_THOUGHT_MESSAGE = "אתה שם לב לנקודה";

/** cut_thought's own "yes" sub-phase -- the TextInput's placeholder, shown beside the still-visible circle (same pattern as sound_awareness's own heardSoundText field). */
export const CUT_THOUGHT_WRITE_THOUGHT_PLACEHOLDER = "כתוב את המחשבה שלך (רשות)";

/**
 * ARC Method Upgrade task, Part A: goal_feeling's own question, made
 * mode-aware -- replaces a direct read of ACT_NOW_STEP_COPY.goal_feeling.question
 * at that one call site (live/ActNowFlowScreen.tsx's renderGoalFeeling()).
 * Both ARC Urge tracks share the same wording (the spec names one
 * question for "ARC Urge," not one per track).
 */
/** Unified feeling question task: the heading right above the positive feelings on the combined negative+positive feelings screen -- the same in every ARC track. */
export const POSITIVE_FEELING_TO_STRENGTHEN_QUESTION = "איזה רגש חיובי לחזק?";

/**
 * Unified feeling question task: the one body-language question asked
 * right after dwelling -- which body language strengthens the positive
 * feeling the trainee chose (acceptance, regulation and encoding all
 * follow it). Falls back to the old balance question when no positive
 * feeling was chosen.
 */
export function resolveChooseBodyLanguageQuestion(positiveFeelingLabel: string | null): string {
  const label = positiveFeelingLabel?.trim();
  return label ? `איזו שפת גוף מחזקת את הרגש החיובי – ${label}?` : "איזה שינוי בשפת הגוף יכול לעזור לך להרגיש מאוזן יותר כרגע?";
}

export function resolveGoalFeelingQuestion(mode: "task" | "feel" | "arc_urge_capability" | "arc_urge_acceptance"): string {
  if (mode === "feel") return "איזה רגש תרצה לחזק כרגע?";
  if (mode === "arc_urge_capability" || mode === "arc_urge_acceptance") return "איזה רגש תרצה לחזק כדי להתמודד עם הדחף?";
  return "איזה רגש תרצה לחזק כדי שיתרום לביצוע הפעולה?";
}
