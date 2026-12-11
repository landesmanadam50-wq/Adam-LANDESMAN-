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
  // ARC Acceptance Redesign task: the self-acceptance track never
  // reaches this step at all any more (dwell_in_sensation routes it
  // straight to "acceptance" instead -- see resolveAcceptanceInstruction
  // below for that mode's own fixed-mantra/fixed-body-language copy).
  choose_body_language: { instruction: "דמיון ובחירת שפת הגוף", question: "איזה שינוי בשפת הגוף יכול לעזור לך להרגיש מאוזן יותר כרגע?" },
  acceptance: { instruction: "שים לב גם לאזורים המכווצים, אם ישנם, וגם לפתיחה" },
  // ARC Acceptance Redesign task: the self-acceptance track's own pair,
  // sitting between "acceptance" and "regulation" -- see
  // resolveAcceptanceInstruction/resolveRegulationInstruction below for
  // this mode's own mode-aware copy at those two steps. Never reached
  // by any other mode.
  dual_attention_sensations: {
    instruction: "שים לב בו-זמנית לתחושות נעימות ולתחושות פחות נעימות בגוף.",
    question: "סמן את האזורים שבהם אתה מרגיש כל סוג תחושה (רשות).",
  },
  accepting_unpleasant_sensations: {
    instruction: "אתה נותן מקום לתחושות הפחות נעימות, בלי להתנגד להן ובלי לנסות להעלים אותן בכוח, ובו-בזמן שומר על תשומת הלב לתחושות הנעימות.",
  },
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
  // ARC Act Restructure task: ARC Act's own INITIAL ability question --
  // reached at the end of the emotional-coping chain now, never at
  // session start (the screen's own momentum-definition phase
  // guarantees a requiredAbilityLevel exists by the time this is ever
  // shown, so it's no longer conditionally skipped the way it used to
  // be).
  ability_rating: { instruction: "", question: "עד כמה אתה מרגיש מסוגל לבצע את המשימה כרגע?" },
  // MethodUnify task, Phase 1/2: reached only when a real ability gap
  // exists. The actual combined sentence (body language + mantra +
  // spreading) is assembled by a dedicated resolver (a later stage,
  // mirroring resolveEncodingSpreadMantra) -- this entry's own
  // `instruction` is only the generic fallback frame for a configured
  // identity whose body language/mantra are both still unset. ARC Act
  // Restructure task: this is now this step's own "spreading" sub-
  // phase text only -- its "imagery" sub-phase shows the merged action
  // imagery instead (resolveEncodingImageryMantra, no copy entry of
  // its own needed, same resolver "action_imagery" below also uses).
  ability_encoding: { instruction: "אתה שם לב לגוף ומאפשר לתחושת המסוגלות להתפשט בתוכו." },
  // ARC Act Restructure task: the standalone action-imagery step --
  // reached only when NO ability gap exists (no instruction/question
  // of its own; the actual content is resolveEncodingImageryMantra's
  // own sentence, read directly by the renderer, same as "ability_encoding"'s
  // own merged "imagery" sub-phase).
  action_imagery: { instruction: "" },
  // ARC Act Restructure task: the FINAL ability question, asked after
  // ability-reinforcement/action-imagery, whichever ran -- same
  // question as the initial one, reworded to mark that the exercise is
  // ending.
  ability_rating_final: { instruction: "", question: "ועכשיו, לאחר התרגיל -- עד כמה אתה מרגיש מסוגל לבצע את המשימה?" },
  // ARC Act Restructure task: the exercise's own genuine final screen
  // -- a plain circle, advanced ONLY by an explicit tap (never a
  // timer).
  task_completion: { instruction: "לחץ על העיגול כדי לסיים ולהתחיל לבצע את המשימה." },
};

/**
 * ARC Act Restructure task: the momentum-definition phase's own
 * question -- shown exactly once per task identity, inline, the first
 * time ARC Act reaches the (now mandatory) ability-rating tail for a
 * task that has never had a required momentum level configured. The
 * trainee's answer is persisted back onto that identity's own
 * TaskArcBehaviourSettings record (the SAME field the manual "⚡
 * מומנטום" editor writes), so this only ever happens once per task --
 * every later ARC Act session for it finds a real value already set.
 */
export const MOMENTUM_DEFINITION_QUESTION = "איזו רמת מסוגלות (0-10) תרצה שתהיה נדרשת למשימה הזו?";

/**
 * ARC Act Restructure task: the shorten-or-keep-the-task choice --
 * shown only when the FINAL ability rating still falls short of the
 * required level (the ability-reinforcement "didn't work"). Modeled on
 * arc/taskAdaptation.ts's own "קיצור"/"השארה כפי שהיא" two-button
 * pattern (TaskAdaptationScreen.tsx), for a consistent choice across
 * the app -- this one acts on TODAY'S occurrence duration directly
 * (arc/taskOccurrenceOverride.ts), never forking a new child task the
 * way that other screen does.
 */
export const SHORTEN_TASK_QUESTION = "נראה שעדיין קשה לך לבצע את המשימה כמתוכנן. לקצר אותה להיום, או לבצע את המשימה כולה?";
export const SHORTEN_TASK_BUTTON_LABEL_PREFIX = "קיצור ל-";
export const SHORTEN_TASK_BUTTON_LABEL_SUFFIX = " דקות";
export const KEEP_TASK_AS_IS_BUTTON_LABEL = "השארה כפי שהיא";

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

/**
 * ARC Acceptance Redesign task: "acceptance"'s own mode-aware
 * instruction -- the self-acceptance track's fixed body-language
 * (placing a hand on the chest, over the heart) is already pre-filled
 * by createArcUrgeAcceptanceSession by the time this step is reached,
 * and the circle's own `mantra` prop already shows the fixed mantra in
 * big text, so this instruction only ever frames the gesture itself,
 * never repeats the mantra's own words. Every other mode keeps
 * ACT_NOW_STEP_COPY.acceptance's plain instruction, unchanged.
 */
export function resolveAcceptanceInstruction(mode: "task" | "feel" | "arc_urge_capability" | "arc_urge_acceptance"): string {
  if (mode === "arc_urge_acceptance") return "אתה מניח יד על החזה, מעל הלב, ומאפשר לעצמך לקבל ולהרגיש חמלה.";
  return ACT_NOW_STEP_COPY.acceptance.instruction;
}

/**
 * ARC Acceptance Redesign task: "regulation"'s own mode-aware
 * instruction -- for the self-acceptance track this step is reframed
 * as gradually transferring attention between the pleasant sensations
 * marked at dual_attention_sensations, in their different body
 * regions (never "deepen the opening," which has no body-language
 * selection behind it for this mode any more). Every other mode keeps
 * ACT_NOW_STEP_COPY.regulation's plain instruction, unchanged.
 */
export function resolveRegulationInstruction(mode: "task" | "feel" | "arc_urge_capability" | "arc_urge_acceptance"): string {
  if (mode === "arc_urge_acceptance") return "אתה מעביר בהדרגה את תשומת הלב בין התחושות הנעימות, באזורים השונים בגוף.";
  return ACT_NOW_STEP_COPY.regulation.instruction;
}

/**
 * ARC Acceptance Redesign task: encoding's own "imagery" sub-phase
 * content for `arc_urge_acceptance` only -- merges the old standalone
 * "side_view_imagery" step's self-observation-from-outside framing
 * (now deleted as its own step) into this track's compassion-spreading
 * finale, per the redesigned 7-stage spec's own closing stage. Every
 * other mode is unaffected -- see
 * live/components/ActNowCircleStepRenderer.tsx's own per-mode imagery
 * selection.
 */
export const ARC_ACCEPTANCE_ENCODING_IMAGERY_TEXT = "אתה מתבונן בעצמך ובמצב שבו פעלת לפי הדחף, מהצד, ומעניק לעצמך חמלה וקבלה.";
