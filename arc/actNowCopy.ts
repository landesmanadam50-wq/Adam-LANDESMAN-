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
  cut_thought: { instruction: "תשומת לב לנקודה" },
  widen_field: { instruction: "הרחבת שדה הראייה" },
  sound_awareness: { instruction: "תשומת לב לצלילים", question: "איזה צליל אתה שומע עכשיו?" },
  unpleasant_feeling_check: { instruction: "", question: "האם אתה חווה רגש לא נעים כרגע?" },
  unpleasant_feeling_name: { instruction: "זה שלב רשות -- אפשר להמשיך בלי לבחור", question: "איזה רגש זה? (רשות)" },
  dwell_in_sensation: { instruction: "שהייה בתחושה" },
  choose_body_language: { instruction: "דמיון ובחירת שפת הגוף", question: "איך אתה נראה כשאתה מבצע את הפעולה?" },
  acceptance: { instruction: "שים לב גם לאזורים המכווצים, אם ישנם, וגם לפתיחה" },
  acceptance_choice: { instruction: "", question: "מה עכשיו?" },
  goal_feeling: { instruction: "בחר רגש שתרצה לחזק", question: "איזה רגש אתה רוצה לחזק כדי לפעול?" },
  regulation: { instruction: "המשך להעמיק בעדינות את הפתיחה" },
  encoding: { instruction: "פתח את התנועה עד הסוף, בטווח שנוח לך" },
};
