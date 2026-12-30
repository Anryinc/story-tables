/**
 * LoTM knowledge gate for clear-air player-facing text.
 * Ordinary Backlund citizens do not know Beyonder jargon.
 * Insiders (Church, Nighthawks, Crane's circle, MI9) and Beyonder PC texts may.
 *
 * Shared surfaces (clues, deductions, map titles, exits, events, items) must stay
 * mundane unless gated to a Beyonder role / pathway, a found-document whitelist,
 * or a party "learned_*" flag.
 */

/** Cyrillic-safe boundary: JS \\b does not treat Cyrillic letters as word chars. */
const B = "(?<![\\p{L}])";
const E = "(?![\\p{L}])";

/** Terms ordinary people must not use as factual insider knowledge. */
export const SUPERNATURAL_TERMS: { id: string; re: RegExp; label: string }[] = [
  { id: "beyonders", re: new RegExp(`${B}потусторонн`, "iu"), label: "Потусторонний" },
  { id: "sequence", re: new RegExp(`${B}последовательн`, "iu"), label: "Последовательность" },
  {
    id: "pathway",
    re: new RegExp(`${B}пут(ь|и|ей|ями)\\s+(зрител|ночн|чёрн|тёмн|отшельник|императ|парагон|юстиц|жрец)`, "iu"),
    label: "Путь (pathway)",
  },
  { id: "pathways_plural", re: /путей\s+потусторон/iu, label: "Пути Потусторонних" },
  { id: "potion", re: new RegExp(`${B}зель(е|я|ю|ем)${E}`, "iu"), label: "зелье" },
  { id: "sealed_artifact", re: /запечатанн\p{L}*\s+артефакт/iu, label: "Запечатанный артефакт" },
  { id: "artifact", re: new RegExp(`${B}артефакт`, "iu"), label: "артефакт" },
  { id: "choir_proper", re: /стеклянн\p{L}*\s+хор|«стеклянный хор»/iu, label: "Стеклянный хор" },
  { id: "spectator", re: new RegExp(`${B}зрител`, "iu"), label: "Зритель (pathway)" },
  { id: "nighthawks_force", re: /ночн\p{L}*\s+ястреб/iu, label: "Ночные ястребы" },
  { id: "fourth_epoch", re: /четвёрт\p{L}*\s+эпох/iu, label: "Четвёртая эпоха" },
  { id: "angel", re: new RegExp(`${B}ангел`, "iu"), label: "ангел" },
  { id: "sealed_gallery", re: /запечатанн\p{L}*\s+галере/iu, label: "Запечатанная галерея" },
  { id: "alchemists", re: /психологическ\p{L}*\s+алхим/iu, label: "Психологические алхимики" },
  // Public Backlund churches (Evernight / Steam) are ordinary knowledge — not gated here.
  {
    id: "hypnosis_seq",
    re: /гипноз\p{L}*\s+(зрител|шест|6)/iu,
    label: "Гипноз (sequence jargon)",
  },
];

/** NPC keys allowed to speak supernatural jargon in replies/intros. */
export const SUPERNATURAL_NPC_WHITELIST = new Set([
  "npc_crane",
  "npc_holt",
  "npc_nighthawk",
  "npc_greave",
]);

/**
 * Found insider documents whose bodies may quote jargon (the paper itself).
 * Interpretation-style clues must NOT be listed here — keep those mundane.
 */
export const SUPERNATURAL_CLUE_WHITELIST = new Set([
  "clue_main_crane_protocols",
  "clue_main_fourth_warning",
  "clue_side3_press_risk",
  "clue_side4_muller_past",
]);

/** Item ids whose titles/bodies may name sealed tools after the party has them. */
export const SUPERNATURAL_ITEM_WHITELIST = new Set<string>([
  // empty by default — rewrite item copy mundane; seal-action labels gated in useOn
]);

/**
 * Party flags that mean the table has learned a proper name in-world.
 * Text matching the corresponding term is allowed when the surface requires that flag.
 */
export const LEARNED_FLAG_FOR_TERM: Record<string, string[]> = {
  choir_proper: ["learned_choir_name"],
  fourth_epoch: ["learned_fourth_epoch"],
  sealed_gallery: ["learned_fourth_epoch"],
  nighthawks_force: ["learned_nighthawks", "met_nighthawk"],
  alchemists: ["learned_alchemists"],
  spectator: ["learned_spectator_path"],
  angel: ["learned_choir_name", "learned_fourth_epoch"],
};

export type GateLike = {
  requiresCharacterId?: string;
  requiresPathwayId?: string;
  requiresFlag?: string;
  requiresAnyFlags?: string[];
  requiresAllFlags?: string[];
};

export function findSupernaturalTerm(text: string): { id: string; label: string; match: string } | null {
  for (const t of SUPERNATURAL_TERMS) {
    const m = text.match(t.re);
    if (m) return { id: t.id, label: t.label, match: m[0]! };
  }
  return null;
}

export function isWhitelistedNpc(npcKeyOrId: string | undefined): boolean {
  if (!npcKeyOrId) return false;
  const k = npcKeyOrId.replace(/^npc_/, "");
  return (
    SUPERNATURAL_NPC_WHITELIST.has(npcKeyOrId) ||
    SUPERNATURAL_NPC_WHITELIST.has(`npc_${k}`)
  );
}

/** True when the surface is private to a Beyonder PC / pathway. */
export function isBeyonderGated(gate: GateLike | undefined): boolean {
  if (!gate) return false;
  return Boolean(gate.requiresCharacterId || gate.requiresPathwayId);
}

/** True when the surface is only shown after the party learned the matching term. */
export function isLearnedGated(gate: GateLike | undefined, termId: string): boolean {
  if (!gate) return false;
  const allowed = LEARNED_FLAG_FOR_TERM[termId] ?? [];
  if (allowed.length === 0) return false;
  const flags = new Set<string>();
  if (gate.requiresFlag) flags.add(gate.requiresFlag);
  for (const f of gate.requiresAnyFlags ?? []) flags.add(f);
  for (const f of gate.requiresAllFlags ?? []) flags.add(f);
  return allowed.some((f) => flags.has(f));
}

export function supernaturalAllowed(
  text: string,
  opts: {
    gate?: GateLike;
    clueId?: string;
    itemId?: string;
    npcKey?: string;
    /** PC briefing / secret / case-hint — Beyonder private. */
    privatePc?: boolean;
  } = {},
): { ok: true } | { ok: false; hit: { id: string; label: string; match: string } } {
  const hit = findSupernaturalTerm(text);
  if (!hit) return { ok: true };
  if (opts.privatePc) return { ok: true };
  if (opts.npcKey && isWhitelistedNpc(opts.npcKey)) return { ok: true };
  if (opts.clueId && SUPERNATURAL_CLUE_WHITELIST.has(opts.clueId)) return { ok: true };
  if (opts.itemId && SUPERNATURAL_ITEM_WHITELIST.has(opts.itemId)) return { ok: true };
  if (isBeyonderGated(opts.gate)) return { ok: true };
  if (isLearnedGated(opts.gate, hit.id)) return { ok: true };
  return { ok: false, hit };
}
