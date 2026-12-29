import type {
  ConditionGate,
  ContentEffects,
  EncounterChoice,
  GrantClueSpec,
  GrantItemSpec,
  GrantStateSpec,
  SceneFraming,
} from "@/lib/scenario/effects";

export type FlagGate = ConditionGate;

export type GraphExit = FlagGate & { to: string; label?: string };

export type Clue = {
  id: string;
  title: string;
  body: string;
  source: string;
  imageUrl?: string;
  tags?: string[];
};

export type GraphInspectable = FlagGate & {
  id: string;
  label: string;
  result: string;
  /** Optional per-character / gated text variants. First matching wins. */
  resultVariants?: (FlagGate & { result: string })[];
  once?: boolean;
  /** each — каждый игрок сам; world — первый забирает у всех. */
  audience?: "each" | "world";
  setFlags?: string[];
  clearFlags?: string[];
  addCounters?: { id: string; by: number }[];
  setCounters?: { id: string; value: number }[];
  clue?: Clue;
  image?: string;
  item?: GrantItemSpec;
  grantState?: GrantStateSpec;
  clearStateId?: string;
  setNpcAttitude?: { npcId: string; attitude: string };
  requiresState?: string;
  /** Видно только тому, у кого эта способность пассивна или уже применена. */
  requiresAbilityId?: string;
};

export type GraphTalkOption = FlagGate &
  ContentEffects & {
    id: string;
    label: string;
    reply: string;
    once?: boolean;
    setFlags?: string[];
    clue?: Clue;
    usesAbilityId?: string;
    veracity?: "truth" | "lie";
  };

export type GraphPresence = FlagGate &
  ContentEffects & {
    id: string;
    title: string;
    body: string;
    trigger: "enter" | "round" | "choice";
    once?: boolean;
    requiresAbilityId?: string;
    setFlags?: string[];
    clue?: Clue;
    /** If set, player must pick a choice instead of auto-resolving. */
    choices?: EncounterChoice[];
    /** Entity can relocate; engine overrides location when set. */
    entityId?: string;
    movable?: boolean;
  };

export type GraphNpc = FlagGate & {
  id: string;
  name: string;
  intro?: string;
  portraitUrl?: string;
  options: GraphTalkOption[];
  requiresAbilityId?: string;
  pathwayLabel?: string;
  /** Stable key for movement / state across location placements. Defaults to id. */
  npcKey?: string;
  /** Home location from compile. Runtime location may differ. */
  homeLocationId?: string;
  /** Attitude → intro / portrait / options overrides. */
  attitudes?: Record<
    string,
    {
      intro?: string;
      portraitUrl?: string;
      options?: GraphTalkOption[];
    }
  >;
  /** Default attitude key. */
  defaultAttitude?: string;
};

export type GraphScenePin = FlagGate & {
  id: string;
  label?: string;
  url?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  linkNodeId?: string;
  interaction?: "none" | "inspect" | "talk";
  framing?: SceneFraming;
  /** Per-flag / per-state visual overrides. */
  variants?: (FlagGate & { url?: string; framing?: SceneFraming })[];
};

export type GraphBackground = {
  url: string;
  requiresFlag?: string;
  atRound?: number;
};

export type GraphLocation = {
  id: string;
  name: string;
  image?: string;
  backgrounds?: GraphBackground[];
  description?: string;
  /** Optional district/zone for map grouping. */
  district?: string;
  /** Optional map coordinates (0–100). */
  mapX?: number;
  mapY?: number;
  exits: GraphExit[];
  inspect: GraphInspectable[];
  npcs?: GraphNpc[];
  presences?: GraphPresence[];
  scene?: GraphScenePin[];
};

export type GraphDocument = {
  version: 1;
  startLocationId: string;
  locations: Record<string, GraphLocation>;
};

export function pickLocationImage(
  loc: GraphLocation | undefined,
  flags: Record<string, boolean>,
  round: number,
): string | null {
  if (!loc) return null;
  const list = loc.backgrounds ?? [];
  const match = list.slice(1).find((b) => {
    if (b.requiresFlag && !flags[b.requiresFlag]) return false;
    if (b.atRound != null && round < b.atRound) return false;
    return Boolean(b.requiresFlag || b.atRound != null);
  });
  return match?.url || list[0]?.url || loc.image || null;
}

export type GateContext = {
  flags: Record<string, boolean>;
  counters?: Record<string, number>;
  round?: number;
  itemIds?: Set<string>;
  /** itemId → rounds the current carrier has held it. */
  itemHeldRounds?: Record<string, number>;
  characterId?: string | null;
  pathwayId?: string | null;
  sequenceRank?: number | null;
  stateIds?: Set<string>;
  playerLocations?: string[];
  aliveCount?: number;
};

function counterOk(
  cmp: { id: string; gte?: number; lte?: number; eq?: number },
  counters: Record<string, number>,
): boolean {
  const v = counters[cmp.id] ?? 0;
  if (cmp.eq != null && v !== cmp.eq) return false;
  if (cmp.gte != null && v < cmp.gte) return false;
  if (cmp.lte != null && v > cmp.lte) return false;
  return true;
}

/** Backward-compatible gate check. Extra fields need GateContext. */
export function gateOpen(
  gate: FlagGate,
  flags: Record<string, boolean>,
  ctx?: Omit<GateContext, "flags">,
): boolean {
  if (gate.requiresFlag && !flags[gate.requiresFlag]) return false;
  if (gate.requiresAnyFlags?.length && !gate.requiresAnyFlags.some((f) => flags[f])) {
    return false;
  }
  if (gate.requiresAllFlags?.length && !gate.requiresAllFlags.every((f) => flags[f])) {
    return false;
  }
  if (gate.hideIfFlag && flags[gate.hideIfFlag]) return false;
  if (gate.hideIfFlags?.length && gate.hideIfFlags.some((f) => flags[f])) return false;

  if (gate.requiresCounters?.length) {
    const counters = ctx?.counters ?? {};
    if (!gate.requiresCounters.every((c) => counterOk(c, counters))) return false;
  }
  if (gate.requiresItemId && !ctx?.itemIds?.has(gate.requiresItemId)) return false;
  if (gate.requiresItemHeldRounds) {
    const held = ctx?.itemHeldRounds?.[gate.requiresItemHeldRounds.id] ?? 0;
    const cmp = gate.requiresItemHeldRounds;
    if (cmp.eq != null && held !== cmp.eq) return false;
    if (cmp.gte != null && held < cmp.gte) return false;
    if (cmp.lte != null && held > cmp.lte) return false;
  }
  if (gate.atRoundFromCounter) {
    const deadline = ctx?.counters?.[gate.atRoundFromCounter] ?? 0;
    if (ctx?.round == null || ctx.round < deadline) return false;
  }
  if (gate.requiresCharacterId && ctx?.characterId !== gate.requiresCharacterId) return false;
  if (gate.requiresPathwayId && ctx?.pathwayId !== gate.requiresPathwayId) return false;
  if (gate.requiresSequenceMax != null && (ctx?.sequenceRank == null || ctx.sequenceRank > gate.requiresSequenceMax))
    return false;
  if (gate.requiresSequenceMin != null && (ctx?.sequenceRank == null || ctx.sequenceRank < gate.requiresSequenceMin))
    return false;
  if (gate.requiresState && !ctx?.stateIds?.has(gate.requiresState)) return false;
  if (gate.minRound != null && (ctx?.round == null || ctx.round < gate.minRound)) return false;
  if (gate.maxRound != null && (ctx?.round == null || ctx.round > gate.maxRound)) return false;
  if (gate.atRound != null && ctx?.round !== gate.atRound) return false;
  if (gate.allPlayersIn && ctx?.playerLocations) {
    if (!ctx.playerLocations.length || !ctx.playerLocations.every((l) => l === gate.allPlayersIn))
      return false;
  }
  if (gate.anyPlayerIn && ctx?.playerLocations) {
    if (!ctx.playerLocations.some((l) => l === gate.anyPlayerIn)) return false;
  }
  if (gate.aliveAtMost != null && (ctx?.aliveCount == null || ctx.aliveCount > gate.aliveAtMost))
    return false;
  if (gate.aliveAtLeast != null && (ctx?.aliveCount == null || ctx.aliveCount < gate.aliveAtLeast))
    return false;
  return true;
}
