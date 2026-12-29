/**
 * Player-facing labels for clue tags. Internal ids (main, sideN, falseN) must never
 * appear in UI — they spoil false leads and read as author jargon.
 */

const PLAYER_TAG_LABELS: Record<string, string> = {
  main: "Основное дело",
  side1: "Рабочие и союз",
  side2: "Лечебница",
  side3: "Порт и трубы",
  side4: "Верхи города",
  false1: "Слухи с улицы",
  false2: "Версия с завода",
  false3: "Светская версия",
};

/** True when a tag looks like an author id rather than a player phrase. */
export function isIdLikeClueTag(tag: string): boolean {
  const t = tag.trim();
  if (!t) return false;
  if (/^(main|side\d+|false\d+)$/i.test(t)) return true;
  if (/^[a-z][a-z0-9_]*$/i.test(t) && !/\s/.test(t) && t.length <= 24) {
    // short snake/camel tokens without spaces — treat as id-like unless mapped
    if (!(t.toLowerCase() in PLAYER_TAG_LABELS) && /[_0-9]/.test(t)) return true;
  }
  return /^(main|side|false)/i.test(t) && !/\s/.test(t);
}

/** Map an internal tag to a neutral player-facing label (or null to hide). */
export function playerFacingClueTag(tag: string): string | null {
  const key = tag.trim();
  if (!key) return null;
  const mapped = PLAYER_TAG_LABELS[key] ?? PLAYER_TAG_LABELS[key.toLowerCase()];
  if (mapped) return mapped;
  if (isIdLikeClueTag(key)) return null;
  return key;
}

/** Unique player-facing tags for a clue list (filters out unmapped id-like tags). */
export function playerFacingClueTags(tags: string[] | undefined): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const t of tags ?? []) {
    const label = playerFacingClueTag(t);
    if (!label || seen.has(label)) continue;
    seen.add(label);
    out.push(label);
  }
  return out;
}

/** Soft category hint for deduction progress (no answer spoiler). */
export function softEvidenceHint(tags: string[] | undefined): string | null {
  const labels = playerFacingClueTags(tags);
  if (!labels.length) return null;
  return labels[0] ?? null;
}
