/**
 * Shared condition and effect shapes used by scenario authoring, compile, and TurnEngine.
 * All fields are optional for backward compatibility with existing scenarios.
 */

export type CounterCompare = {
  id: string;
  gte?: number;
  lte?: number;
  eq?: number;
};

/** Rich gate usable on exits, inspects, talk options, scene objects, NPCs, presences, events, endings. */
export type ConditionGate = {
  requiresFlag?: string;
  requiresAnyFlags?: string[];
  /** All listed flags must be set. */
  requiresAllFlags?: string[];
  hideIfFlag?: string;
  /** Fail if any of these flags are set. */
  hideIfFlags?: string[];
  requiresCounters?: CounterCompare[];
  requiresItemId?: string;
  /** Carrier must have held the item at least/at most this many rounds. */
  requiresItemHeldRounds?: { id: string; gte?: number; lte?: number; eq?: number };
  requiresCharacterId?: string;
  requiresPathwayId?: string;
  /** Sequence rank must be <= this (higher sequence = lower number in LoTM). */
  requiresSequenceMax?: number;
  requiresSequenceMin?: number;
  requiresState?: string;
  minRound?: number;
  maxRound?: number;
  atRound?: number;
  /**
   * Dynamic round from a counter (deadline). For endings: round >= counter.
   * For timeline/events: see atRoundFromCounter on the rule itself.
   */
  atRoundFromCounter?: string;
  allPlayersIn?: string;
  anyPlayerIn?: string;
  aliveAtMost?: number;
  aliveAtLeast?: number;
};

export type GrantClueSpec = {
  id: string;
  title: string;
  body: string;
  source: string;
  imageUrl?: string;
  /** Investigation line / tag for journal grouping. */
  tags?: string[];
};

export type GrantItemSpec = {
  id: string;
  title: string;
  body: string;
  imageUrl?: string;
  abilityId?: string;
  /** Extra inspection text when viewing in inventory. */
  inspectText?: string;
  /** Removed after a successful use-on action. */
  consumable?: boolean;
  /**
   * While carried, engine maintains counter `item_held:<id>` (= rounds held by current carrier).
   * Gates may also use requiresItemHeldRounds.
   */
  trackHeldRounds?: boolean;
  /**
   * Effects applied to the carrier when carriedRounds first reaches this value
   * (checked after each round close).
   */
  onHeldRounds?: {
    at: number;
    once?: boolean;
    setFlags?: string[];
    clearFlags?: string[];
    addCounters?: { id: string; by: number }[];
    setCounters?: { id: string; value: number }[];
    grantState?: GrantStateSpec;
    grantClue?: GrantClueSpec;
    takeItemId?: string;
    title?: string;
    body?: string;
  };
  /** Use this item on a scene object, NPC, or the current location. */
  useOn?: ItemUseOn[];
};

export type ItemUseOn = {
  id: string;
  label: string;
  /** inspect node id, npc id, or location id. Empty = any of targetKind. */
  targetId?: string;
  targetKind: "inspect" | "npc" | "location";
  outcomeTitle: string;
  outcomeBody: string;
  setFlags?: string[];
  clearFlags?: string[];
  addCounters?: { id: string; by: number }[];
  setCounters?: { id: string; value: number }[];
  grantClue?: GrantClueSpec;
  grantItem?: GrantItemSpec;
  grantState?: GrantStateSpec;
  clearStateId?: string;
  setNpcAttitude?: { npcId: string; attitude: string };
  moveNpcTo?: { npcId: string; locationId: string | null };
  unlockLocationId?: string;
  consume?: boolean;
  requiresFlag?: string;
  requiresAnyFlags?: string[];
  requiresAllFlags?: string[];
  hideIfFlag?: string;
  hideIfFlags?: string[];
};

export type GrantStateSpec = {
  id: string;
  title: string;
  body: string;
  imageUrl?: string;
  kind?: "mark" | "blessing" | "curse" | "restraint" | "wounded" | "unconscious" | "dead" | "insane";
  blocks?: ("move" | "talk" | "inspect" | "ability")[];
  /** Auto-applied blocks for dead/unconscious if blocks omitted. */
  untilRound?: number;
};

/** Side effects that content can apply (talk, events, endings, encounters, betrayal). */
export type ContentEffects = {
  setFlags?: string[];
  clearFlags?: string[];
  addCounters?: { id: string; by: number }[];
  setCounters?: { id: string; value: number }[];
  grantClue?: GrantClueSpec;
  grantItem?: GrantItemSpec;
  takeItemId?: string;
  grantState?: GrantStateSpec;
  clearStateId?: string;
  unlockLocationId?: string;
  lockLocationId?: string;
  /** Seal a specific exit until unlocked again via unlockExit. */
  lockExit?: { from: string; to: string };
  unlockExit?: { from: string; to: string };
  moveNpcTo?: { npcId: string; locationId: string | null };
  setNpcVisible?: { npcId: string; visible: boolean };
  setNpcDead?: { npcId: string; dead?: boolean };
  setNpcMissing?: { npcId: string; missing?: boolean };
  setNpcAttitude?: { npcId: string; attitude: string };
  setNpcState?: { npcId: string; key: string; value: string };
  movePlayerTo?: string;
  /** Broadcast a notice to other players in the same room (or all if scope all). */
  revealToOthers?: { title: string; body: string; scope?: "same_location" | "all" };
};

export type EndingWhen = ConditionGate & {
  /** Deduction ids that must have been presented (by anyone). */
  presentedDeductions?: string[];
  /** Deduction id that this character personally presented. */
  presentedDeductionBySelf?: string;
  /** True if this player presented any deduction on a board. */
  presentedAnyBySelf?: boolean;
  /** Specific character must have presented this deduction. */
  presentedDeductionBy?: { deductionId: string; characterId: string };
  /** Clue ids that must have been placed on any board (revealed). */
  revealedClueIds?: string[];
  /** Clue ids that must still be private (never placed). */
  withheldClueIds?: string[];
  /** Ending id already reached (for personal outcomes chained to a finale). */
  endingId?: string;
  heldItemId?: string;
  npcAttitude?: { npcId: string; attitude: string };
};

export type EndingPerPlayer = {
  id: string;
  characterId?: string;
  when?: EndingWhen;
  title: string;
  body: string;
};

/** Scenario-authored deduction / conclusion on a joint board. */
export type DeductionRule = ConditionGate &
  ContentEffects & {
    id: string;
    /** Question or conclusion title shown to players. */
    title: string;
    /** Result text after presenting — never labelled true/false in UI. */
    result: string;
    /** All of these clue ids must be on the board. */
    requiresClueIds?: string[];
    /**
     * "Any N of" list: need at least `requiresClueCount` (default 1) from this list
     * on the board. Alias field `requiresAnyOf` accepted at compile time via same shape.
     */
    requiresAnyClueIds?: string[];
    /** Minimum number of clues from requiresAnyClueIds (any-N-of). Default 1. */
    requiresClueCount?: number;
    /**
     * If any of these clues is on the board, the deduction is refuted:
     * blocked unless `refutationResult` is set (then presenting resolves the refutation path).
     */
    refutedByClueIds?: string[];
    /** Shown instead of `result` when presenting while refuted. Never labelled true/false. */
    refutationResult?: string;
    /** Effects applied instead of the main ContentEffects when refuted path is taken. */
    refutationEffects?: ContentEffects;
    /** Optional location lock: only proposable at this location's board. */
    locationId?: string;
    /**
     * Author-only truth marker for endings/validation. Never shown in UI.
     * true = correct, false = false lead, omit = unmarked.
     */
    truth?: boolean;
    unlockLocationId?: string;
    /**
     * Soft evidence hint while locked (no answer spoiler), e.g. «нужен документ из конторы».
     */
    progressHint?: string;
    /**
     * Short player-facing line after presenting: what changed in the world.
     * Shown in addition to `result`; never labelled true/false.
     */
    playerConsequence?: string;
  };

export type EndingRule = {
  id: string;
  title: string;
  body: string;
  /** Higher wins; first match among equal priority. Default 0. */
  priority?: number;
  when: EndingWhen;
  perPlayer?: EndingPerPlayer[];
  stopGame?: boolean;
  moveAllTo?: string;
  setFlags?: string[];
  clearFlags?: string[];
};

/** Progressive Case-tab hint: vague early, more concrete only after related progress. */
export type ProgressHintStage = {
  text: string;
  requiresAnyFlags?: string[];
  requiresAllFlags?: string[];
  /** Player must have visited at least one of these locations. */
  requiresVisitedAny?: string[];
  requiresItemId?: string;
  requiresClueId?: string;
  minRound?: number;
  /** Only after the finale window / chamber is in play. */
  requiresFinaleOpen?: boolean;
};

/** Secret personal objective on a character, evaluated at ending time. */
export type SecretObjective = {
  id: string;
  title: string;
  body: string;
  /**
   * Soft early hint (goal-level, in-world). Prefer `progressHints` stages when present:
   * the latest stage whose gates match is shown on the Case tab.
   */
  progressHint?: string;
  /** Ordered vague → concrete. Never name exact finale buttons until requiresFinaleOpen. */
  progressHints?: ProgressHintStage[];
  /** Shown only to that player when conditions match at finale. */
  successTitle?: string;
  successBody?: string;
  failTitle?: string;
  failBody?: string;
  when?: EndingWhen;
};

export type WorldEventRule = ConditionGate &
  ContentEffects & {
    id: string;
    title: string;
    body: string;
    /** Fire once when conditions first match. Default true. */
    once?: boolean;
    /** Optional round schedule; if set, only considered that round (legacy timeline). */
    atRound?: number;
    /**
     * Dynamic deadline: fire when current round equals (or, with whenReady, reaches)
     * the value of this counter. False deductions can move the counter with addCounters.
     */
    atRoundFromCounter?: string;
    /** If true, atRound is ignored and event fires whenever when/gates match. */
    whenReady?: boolean;
    scope: "actor" | "same_location" | "all";
    scopeLocationId?: string;
    requiresAbilityId?: string;
    requiresAbilityUsed?: string;
    unlockLocationId?: string;
    grantClue?: GrantClueSpec;
  };

export type EncounterChoice = ConditionGate &
  ContentEffects & {
    id: string;
    label: string;
    reply: string;
    requiresItemId?: string;
    requiresAbilityId?: string;
    consumeItem?: boolean;
    /**
     * Soft reason this choice is available (or why it appears locked).
     * Shown in UI, e.g. «доступно, потому что у вас вывод о хоре».
     */
    availabilityHint?: string;
  };

export type NpcAttitudeVariant = {
  attitude: string;
  intro?: string;
  portraitUrl?: string;
  poseUrl?: string;
  talkOptions?: unknown;
};

export type SceneFraming = {
  /** Multiplier on authored w/h. Default 1. */
  scale?: number;
  /** Vertical/horizontal alignment of the figure inside its box. */
  anchor?: "bottom" | "center" | "top" | "left" | "right";
  /** Hint for object-fit / crop. */
  crop?: "bust" | "half" | "full" | "closeup";
  zIndex?: number;
  flipX?: boolean;
};

export function mergeGateFields<T extends ConditionGate>(target: T, source: ConditionGate): T {
  return {
    ...target,
    requiresFlag: source.requiresFlag ?? target.requiresFlag,
    requiresAnyFlags: source.requiresAnyFlags ?? target.requiresAnyFlags,
    requiresAllFlags: source.requiresAllFlags ?? target.requiresAllFlags,
    hideIfFlag: source.hideIfFlag ?? target.hideIfFlag,
    hideIfFlags: source.hideIfFlags ?? target.hideIfFlags,
    requiresCounters: source.requiresCounters ?? target.requiresCounters,
    requiresItemId: source.requiresItemId ?? target.requiresItemId,
    requiresCharacterId: source.requiresCharacterId ?? target.requiresCharacterId,
    requiresPathwayId: source.requiresPathwayId ?? target.requiresPathwayId,
    requiresSequenceMax: source.requiresSequenceMax ?? target.requiresSequenceMax,
    requiresSequenceMin: source.requiresSequenceMin ?? target.requiresSequenceMin,
    requiresState: source.requiresState ?? target.requiresState,
    minRound: source.minRound ?? target.minRound,
    maxRound: source.maxRound ?? target.maxRound,
    atRound: source.atRound ?? target.atRound,
    allPlayersIn: source.allPlayersIn ?? target.allPlayersIn,
    anyPlayerIn: source.anyPlayerIn ?? target.anyPlayerIn,
    aliveAtMost: source.aliveAtMost ?? target.aliveAtMost,
    aliveAtLeast: source.aliveAtLeast ?? target.aliveAtLeast,
  };
}
