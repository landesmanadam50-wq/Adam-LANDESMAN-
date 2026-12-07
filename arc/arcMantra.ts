/**
 * arc/arcMantra.ts
 *
 * Presence/Encoding Upgrade task, Part B: a personal, user-chosen
 * mantra the trainee reinforces during the `encoding` step of the
 * shared Need ARC / ARC Feel flow (arc/actNowFlow.ts). Deliberately a
 * single, UNSCOPED collection -- never per-task or per-feeling-key --
 * since the spec explicitly requires "ההיסטוריה תהיה משותפת ל-Need ARC
 * ול-ARC Feel" (the history is shared between Need ARC and ARC Feel).
 *
 * Carries NO likeCount of its own: liking a mantra is recorded in the
 * existing generic arc/arcEnjoyPreferences.ts engine under its own new
 * "mantra" category, keyed by this record's own id -- "use the
 * existing like system as much as possible, never build a parallel
 * one," per the spec. Ranking a list of mantras by their own like
 * count is therefore always done by the CALLER via that module's own
 * sortByPreferenceBoost, never here.
 *
 * Pure types + pure constructors only, no storage, no React -- same
 * split as every other arc/*.ts module (CRUD lives in data/storage.ts).
 */

export interface ArcMantra {
  id: string;
  /** The trainee's own words, verbatim (trimmed once at creation, never re-trimmed or edited afterward -- a mantra is frozen once confirmed, same "captured once" discipline as arc/arcInsightBelief.ts's ArcInsight.text). */
  text: string;
  createdAt: string;
  updatedAt: string;
}

/** Same stable-id-string pattern as arc/tasks.ts's generateTaskId -- not cryptographically unique; collision odds are astronomically low at this single-device, trainee-authored scale. */
export function generateArcMantraId(): string {
  return `arc-mantra-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createArcMantra(id: string, text: string, now: string): ArcMantra {
  return { id, text: text.trim(), createdAt: now, updatedAt: now };
}

/** Backfills fields for a round-tripped record that may predate a field addition -- same forward-compatible-normalize convention as every other arc/*.ts record type in this codebase. Currently a no-op (every field has existed since this module's own introduction), kept for the same reason every other collection in this codebase keeps one even when it's momentarily trivial: the FIRST field ever added later only needs a one-line edit here, never a new call site threaded through data/storage.ts. */
export function normalizeArcMantra(mantra: ArcMantra): ArcMantra {
  return { ...mantra };
}

/** Replaces a mantra with the same id, or appends a new one -- never drops an existing row, never merges two different ids into one. */
export function upsertArcMantraInList(mantras: ArcMantra[], mantra: ArcMantra): ArcMantra[] {
  const index = mantras.findIndex((existing) => existing.id === mantra.id);
  if (index === -1) return [...mantras, mantra];
  const next = [...mantras];
  next[index] = mantra;
  return next;
}

/**
 * "כל מנטרה חדשה שאושרה תישמר אוטומטית בהיסטוריית המנטרות, ללא
 * כפילויות" -- the ONE entry point that ever creates a new ArcMantra.
 * Finds an existing mantra whose own trimmed text exactly matches the
 * given text and returns it (and the list) UNCHANGED if found, so
 * confirming the same wording twice (today or next week) never
 * creates a true duplicate, and always resolves to the same stable id --
 * the id every like/history/encoding-display call site then keys off
 * of. Comparison is a plain exact match on `.trim()`ed text (no fuzzy
 * normalization) -- simplest rule that satisfies "no duplicates"
 * without silently merging two genuinely different mantras a trainee
 * considers distinct.
 */
export function resolveOrCreateArcMantra(mantras: ArcMantra[], text: string, now: string): { mantras: ArcMantra[]; mantra: ArcMantra } {
  const trimmed = text.trim();
  const existing = mantras.find((candidate) => candidate.text === trimmed);
  if (existing) return { mantras, mantra: existing };
  const created = createArcMantra(generateArcMantraId(), trimmed, now);
  return { mantras: [...mantras, created], mantra: created };
}
