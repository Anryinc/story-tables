/**
 * LoTM knowledge gate for clear-air player-facing text.
 * Ordinary Backlund citizens do not know Beyonder jargon.
 * Insiders (Church, Nighthawks, Crane's circle, MI9) and Beyonder PC texts may.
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
  { id: "evernight", re: /вечн\p{L}*\s+ноч/iu, label: "Вечная Ночь (Church)" },
  { id: "machine_god", re: /бог\s+пара|машинн\p{L}*\s+разум/iu, label: "Бог Пара / Машинный разум" },
];

/** NPC keys allowed to speak supernatural jargon in replies/intros. */
export const SUPERNATURAL_NPC_WHITELIST = new Set([
  "npc_crane",
  "npc_holt",
  "npc_nighthawk",
  "npc_greave",
]);

/**
 * Clue ids that are insider documents / Beyonder observations (allowed terms).
 * Everything else must stay mundane.
 */
export const SUPERNATURAL_CLUE_WHITELIST = new Set([
  "clue_main_crane_gloves",
  "clue_main_crane_protocols",
  "clue_main_fourth_warning",
  "clue_main_choir_vision",
  "clue_side1_mi9_watch",
  "clue_side4_laundry_door",
  "clue_side3_press_risk",
  "clue_main_hypnosis_trace",
  "clue_side4_muller_past",
]);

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
