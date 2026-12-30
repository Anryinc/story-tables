import {
  availableExits,
  availableInspect,
  availableNpcs,
  availableTalkOptions,
  locationName,
  resolveInspectResult,
  resolveNpcView,
  type RuntimeNpcState,
} from "./graph/runtime";
import type { Clue, GateContext, GraphDocument } from "./graph/types";
import { formatRouteHint, shortestPath } from "./graph/pathfind";
import { gateOpen, pickLocationImage } from "./graph/types";
import { newId } from "./ids";
import { findAbility, getLoreBase } from "./lore/registry";
import { abilityIdsForSequence, findSequence } from "./lore/types";
import type { TimelineRule } from "./scenario/compile";
import type {
  ContentEffects,
  DeductionRule,
  EncounterChoice,
  EndingRule,
  EndingWhen,
  ProgressHintStage,
  SecretObjective,
  WorldEventRule,
} from "./scenario/effects";
import type { ScenarioCharacter } from "./scenario/types";
import {
  restoreNpcRuntime,
  seedNpcRuntime,
  serializeNpcRuntime,
} from "./engine/npc-runtime";
import { MAX_PARTY } from "@/projects/roster";
import { clearAirCaseHints } from "@/projects/clear-air/case-hints";
import type {
  ActionIntent,
  ActionOption,
  ActorState,
  CharacterOption,
  DeductionBoardView,
  EndingView,
  EncounterView,
  FinaleProposalView,
  HostBoardView,
  InventoryItem,
  JournalEntry,
  MapLocationView,
  Memory,
  PartySeatView,
  PopupNotice,
  SceneHotspot,
  Seat,
  SharePayload,
  StatusKind,
  TurnSnapshot,
} from "./turn-types";

function roundsWord(n: number): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return "ход";
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return "хода";
  return "ходов";
}

const WOUND_CURE_HINT =
  "Лечение: действие «Перевязать раны», шкафчик в заводском лазарете, перевязка у Бёрка в аптеке, либо 2 раунда покоя.";

const FINALE_VOTE_ROUNDS = 2;

const ITEM_LABELS_RU: Record<string, string> = {
  item_lead_casket: "свинцовый саркофаг",
  item_raw_meat_salt: "мясо и соль",
  item_sewer_keys: "ключи Хозяина",
  item_weiss_ruler: "латунная линейка Вайса",
  item_mi9_warrant: "мандат MI9",
  item_crane_journal: "дневник Крейн",
  item_glass_shard: "осколок хора",
};

type FinaleProposal = {
  presenceId: string;
  choiceId: string;
  proposedBy: string;
  locationId: string;
  label: string;
  consequence: string;
  votes: Map<string, "aye" | "nay" | "betray">;
  openedRound: number;
  deadlineRound: number;
  source: "encounter" | "item";
  itemId?: string;
  useOnId?: string;
};

function intentKey(i: ActionIntent): string {
  switch (i.type) {
    case "wait":
      return "wait";
    case "move":
      return `move:${i.toLocationId}`;
    case "inspect":
      return `inspect:${i.targetId}`;
    case "talk":
      return `talk:${i.npcId}:${i.optionId}`;
    case "share":
      return `share:${i.clueId}`;
    case "ability":
      return `ability:${i.abilityId}`;
    case "give":
      return `give:${i.itemId}:${i.toClientId}`;
    case "use_item":
      return `use_item:${i.itemId}:${i.useOnId}:${i.targetId ?? ""}`;
    case "encounter":
      return `encounter:${i.presenceId}:${i.choiceId}`;
    case "board_open":
      return "board_open";
    case "board_join":
      return "board_join";
    case "board_place":
      return `board_place:${i.clueId}`;
    case "board_conclude":
      return `board_conclude:${i.deductionId}`;
  }
}

type BoardPlacedClue = {
  clueId: string;
  title: string;
  body: string;
  source: string;
  tags?: string[];
  placedByClientId: string;
  placedByName: string;
  round: number;
};

type BoardSession = {
  locationId: string;
  active: boolean;
  participantIds: Set<string>;
  clues: BoardPlacedClue[];
  log: { id: string; round: number; text: string }[];
};

type PresentedDeduction = {
  deductionId: string;
  byClientId: string;
  byCharacterId: string | null;
  locationId: string;
  round: number;
  title: string;
  byName: string;
};

function defaultBlocks(kind?: StatusKind): ActorState["blocks"] | undefined {
  if (kind === "dead" || kind === "unconscious") return ["move", "talk", "inspect", "ability"];
  if (kind === "insane") return ["talk", "ability"];
  if (kind === "wounded") return ["move"];
  return undefined;
}

export class TurnEngine {
  readonly code: string;
  readonly hostClientId: string;
  readonly projectId: string;
  readonly projectTitle: string;
  private graph: GraphDocument;
  private timeline: TimelineRule[];
  private characters: ScenarioCharacter[];
  private loreBaseId?: string;
  private maxParty: number;
  private round = 0;
  private seats: Seat[] = [];
  private flags: Record<string, boolean> = {};
  private locationOf = new Map<string, string>();
  private cluesOf = new Map<string, Clue[]>();
  private journalOf = new Map<string, JournalEntry[]>();
  private inspected = new Map<string, Set<string>>();
  private talkUsed = new Map<string, Set<string>>();
  private intents = new Map<string, ActionIntent>();
  private lastResultOf = new Map<string, string>();
  private shareBoard: SharePayload[] = [];
  private popupsOf = new Map<string, PopupNotice[]>();
  private abilityCooldown = new Map<string, Map<string, number>>();
  private usedAbilities = new Map<string, Set<string>>();
  private lastPublicEvent: string | null = null;
  private listeners = new Set<() => void>();
  private firedTimelineRounds = new Set<number>();
  private initialFlags: string[];
  private memoriesOf = new Map<string, Memory[]>();
  private itemsOf = new Map<string, InventoryItem[]>();
  private statesOf = new Map<string, ActorState[]>();
  private worldClaimed = new Set<string>();
  private lastAbilityInLoc = new Map<string, string>();
  private borrowed = new Map<string, { id: string; until: number }[]>();
  private oathedNpcs = new Set<string>();
  private sealedExits = new Map<string, number>();
  private hiddenSight = new Map<string, number>();
  private backgroundShift = new Map<string, number>();
  private minParty = 1;
  private endings: EndingRule[] = [];
  private worldEvents: WorldEventRule[] = [];
  private deductions: DeductionRule[] = [];
  private prologue = "";
  private counters: Record<string, number> = {};
  private initialCounters: Record<string, number> = {};
  private npcRuntime = new Map<string, RuntimeNpcState>();
  private lockedExits = new Set<string>();
  private lockedLocations = new Set<string>();
  private firedWorldEventIds = new Set<string>();
  private endingIds: string[] = [];
  private endingByClient = new Map<string, EndingView>();
  private pendingEncounter = new Map<string, EncounterView>();
  private finaleProposal: FinaleProposal | null = null;
  private visitedOf = new Map<string, Set<string>>();
  private disconnected = new Set<string>();
  private skipped = new Set<string>();
  private gameEnded = false;
  /** Last group sabotage — revealed on the ending screen. */
  private lastBetrayal: {
    clientId: string;
    name: string;
    role: string;
    summary: string;
  } | null = null;
  private boards = new Map<string, BoardSession>();
  private presentedDeductions: PresentedDeduction[] = [];
  private revealedClueIds = new Set<string>();
  private phase: "lobby" | "planning" | "ended" = "lobby";

  constructor(
    code: string,
    hostClientId: string,
    projectId: string,
    projectTitle: string,
    graph: GraphDocument,
    timeline: TimelineRule[] = [],
    characters: ScenarioCharacter[] = [],
    loreBaseId?: string,
    playersMax = MAX_PARTY,
    initialFlags: string[] = [],
    extras?: {
      playersMin?: number;
      endings?: EndingRule[];
      worldEvents?: WorldEventRule[];
      initialCounters?: Record<string, number>;
      deductions?: DeductionRule[];
      /** Host-only shared prologue at start. */
      prologue?: string;
    },
  ) {
    this.code = code.toUpperCase();
    this.hostClientId = hostClientId;
    this.projectId = projectId;
    this.projectTitle = projectTitle;
    this.graph = graph;
    this.timeline = timeline;
    this.characters = characters;
    this.loreBaseId = loreBaseId;
    this.maxParty = playersMax;
    this.initialFlags = initialFlags;
    this.minParty = extras?.playersMin ?? 1;
    this.endings = extras?.endings ?? [];
    this.worldEvents = extras?.worldEvents ?? [];
    this.deductions = extras?.deductions ?? [];
    this.prologue = extras?.prologue?.trim() || "";
    this.initialCounters = { ...(extras?.initialCounters ?? {}) };
    this.counters = { ...this.initialCounters };
    this.npcRuntime = seedNpcRuntime(graph);
    this.seats.push({
      clientId: hostClientId,
      displayName: "Хост",
      characterId: null,
    });
  }

  private charById(id: string) {
    return this.characters.find((c) => c.id === id);
  }

  private characterOptions(): CharacterOption[] {
    return this.characters.map((c) => {
      const base = getLoreBase(c.lore?.baseId || this.loreBaseId);
      const seq =
        base && c.lore
          ? findSequence(base, c.lore.pathwayId, c.lore.sequenceRank)
          : null;
      const path = base?.pathways.find((p) => p.id === c.lore?.pathwayId);
      const ids = c.lore
        ? (c.lore.enabledAbilityIds ??
          (base
            ? abilityIdsForSequence(base, c.lore.pathwayId, c.lore.sequenceRank)
            : []))
        : [];
      const abilities = ids.flatMap((id) => {
        const ability = base ? findAbility(base, id) : null;
        return ability
          ? [{ name: ability.nameRu, description: ability.descriptionRu, kind: ability.kind ?? "active" }]
          : [];
      });
      return {
        id: c.id,
        name: c.name,
        givenName: c.givenName,
        blurb: c.blurb,
        briefing: c.briefing || c.blurb,
        personalGoal: c.secretObjective
          ? {
              title: c.secretObjective.title,
              body: c.secretObjective.body,
              // Progressive hint resolved per viewing client in characterOptionsFor.
              progressHint: c.secretObjective.progressHint,
            }
          : undefined,
        pathway:
          path && seq ? `${path.nameRu} · C${seq.rank} · ${seq.nameRu}` : undefined,
        abilities,
        portraitUrl: c.portraitUrl,
        gender: c.gender,
      };
    });
  }

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    for (const fn of this.listeners) fn();
  }

  private players() {
    return this.seats.filter((s) => s.characterId);
  }

  ensureSeat(clientId: string, displayName = "Игрок") {
    if (this.seats.some((s) => s.clientId === clientId)) return { ok: true as const };
    if (this.seats.length >= this.maxParty + 1)
      return { ok: false as const, error: "Стол полон" };
    this.seats.push({ clientId, displayName, characterId: null });
    this.emit();
    return { ok: true as const };
  }

  claim(clientId: string, characterId: string | null) {
    this.ensureSeat(clientId);
    const seat = this.seats.find((s) => s.clientId === clientId);
    if (!seat) return { ok: false as const, error: "Нет места" };
    if (characterId) {
      const ch = this.charById(characterId);
      if (!ch) return { ok: false as const, error: "Нет роли" };
      if (
        this.seats.some(
          (s) => s.characterId === characterId && s.clientId !== clientId,
        )
      )
        return { ok: false as const, error: "Занято" };
      if (!seat.characterId && this.players().length >= this.maxParty)
        return { ok: false as const, error: "Максимум игроков" };
      seat.characterId = characterId;
      seat.displayName = ch.name;
    } else {
      seat.characterId = null;
      seat.displayName = clientId === this.hostClientId ? "Хост" : "Игрок";
    }
    this.emit();
    return { ok: true as const };
  }

  start(clientId: string) {
    if (clientId !== this.hostClientId)
      return { ok: false as const, error: "Только хост" };
    const players = this.players();
    if (!players.length) return { ok: false as const, error: "Нужна роль" };
    if (players.length < this.minParty)
      return { ok: false as const, error: `Нужно минимум ${this.minParty} игроков` };
    if (!this.characters.length)
      return {
        ok: false as const,
        error: "В сценарии нет персонажей — вкладка Персонажи",
      };
    const start = this.graph.startLocationId;
    if (!this.graph.locations[start]) {
      return { ok: false as const, error: "В графе нет стартовой локации" };
    }
    for (const s of players) {
      const ch = s.characterId ? this.charById(s.characterId) : null;
      const startFor = ch?.startLocationId && this.graph.locations[ch.startLocationId]
        ? ch.startLocationId
        : start;
      this.locationOf.set(s.clientId, startFor);
      this.cluesOf.set(s.clientId, []);
      this.journalOf.set(s.clientId, []);
      this.inspected.set(s.clientId, new Set());
      this.talkUsed.set(s.clientId, new Set());
      this.memoriesOf.set(s.clientId, []);
      this.itemsOf.set(s.clientId, []);
      this.statesOf.set(s.clientId, []);
      this.popupsOf.set(s.clientId, []);
      this.abilityCooldown.set(s.clientId, new Map());
      this.usedAbilities.set(s.clientId, new Set());
      this.visitedOf.set(s.clientId, new Set([startFor]));
    }
    this.flags = {};
    this.worldClaimed.clear();
    for (const f of this.initialFlags) this.flags[f] = true;
    this.counters = { ...this.initialCounters };
    this.npcRuntime = seedNpcRuntime(this.graph);
    this.lockedExits.clear();
    this.lockedLocations.clear();
    this.firedWorldEventIds.clear();
    this.endingIds = [];
    this.endingByClient.clear();
    this.pendingEncounter.clear();
    this.finaleProposal = null;
    this.lastBetrayal = null;
    this.disconnected.clear();
    this.skipped.clear();
    this.gameEnded = false;
    this.boards.clear();
    this.presentedDeductions = [];
    this.revealedClueIds.clear();
    this.firedTimelineRounds.clear();
    this.round = 1;
    for (const s of players) {
      const ch = s.characterId ? this.charById(s.characterId) : null;
      for (const mem of ch?.memories ?? []) {
        this.addMemory(s.clientId, {
          id: mem.id,
          title: mem.title,
          body: mem.body,
          source: mem.source ?? "Своё",
        });
      }
      const back = (ch?.briefing ?? ch?.blurb)?.trim();
      if (back) {
        this.addMemory(s.clientId, {
          id: `backstory:${ch?.id ?? s.clientId}`,
          title: "Ваша история",
          body: back,
          source: "Своё",
        });
        this.pushPopup(s.clientId, "Ваша история", back, 1, ch?.portraitUrl);
      }
    }
    this.phase = "planning";
    this.intents.clear();
    this.lastPublicEvent = "Дело открыто.";
    if (this.prologue) {
      this.pushPopup(this.hostClientId, "Пролог", this.prologue, 1);
      this.addMemory(this.hostClientId, {
        id: "prologue:shared",
        title: "Пролог",
        body: this.prologue,
        source: "Город",
      });
    }
    this.fireTimelineForRound(1);
    for (const s of players) {
      const loc = this.locationOf.get(s.clientId);
      if (loc) this.firePresences(s.clientId, loc, "enter");
      this.firePassives(s.clientId);
    }
    this.afterStateChange();
    this.emit();
    return { ok: true as const };
  }

  submitIntent(clientId: string, intent: ActionIntent) {
    if (this.phase === "ended" || this.gameEnded) return { ok: false as const, error: "Дело закрыто" };
    if (this.phase !== "planning") return { ok: false as const, error: "Нельзя" };
    const seat = this.seats.find((s) => s.clientId === clientId);
    if (!seat?.characterId) return { ok: false as const, error: "Нужна роль" };
    if (this.isEliminated(clientId)) {
      this.intents.set(clientId, { type: "wait" });
      this.emit();
      if (this.activePlayers().every((s) => this.intents.has(s.clientId))) this.resolveRound();
      return { ok: true as const };
    }
    // Free / immediate actions (do not consume the round slot)
    if (
      intent.type === "board_open" ||
      intent.type === "board_join" ||
      intent.type === "board_place" ||
      intent.type === "board_conclude" ||
      intent.type === "use_item" ||
      intent.type === "encounter" ||
      intent.type === "finale_vote" ||
      intent.type === "bandage" ||
      intent.type === "give"
    ) {
      const r = this.resolveFreeAction(clientId, intent);
      if (!r.ok) return r;
      this.afterStateChange();
      this.emit();
      return { ok: true as const };
    }
    if (intent.type === "share") {
      const clue = (this.cluesOf.get(clientId) ?? []).find((c) => c.id === intent.clueId);
      if (!clue) return { ok: false as const, error: "Действие недоступно: нет такой улики" };
      const loc = this.locationOf.get(clientId);
      if (!loc) return { ok: false as const, error: "Действие недоступно: вы нигде" };
      const others = this.players().filter(
        (s) => s.clientId !== clientId && this.locationOf.get(s.clientId) === loc,
      );
      if (!others.length)
        return {
          ok: false as const,
          error: "Действие недоступно: рядом никого — покажите улику, когда кто-то будет в этой локации",
        };
      this.intents.set(clientId, intent);
      this.emit();
      if (this.activePlayers().every((s) => this.intents.has(s.clientId))) this.resolveRound();
      return { ok: true as const };
    }
    const ok = this.actionsFor(clientId).some(
      (a) => intentKey(a.intent) === intentKey(intent),
    );
    if (!ok) {
      if (this.pendingEncounter.get(clientId))
        return { ok: false as const, error: "Действие недоступно: сначала завершите встречу" };
      if (intent.type === "move")
        return { ok: false as const, error: "Действие недоступно: этот путь закрыт или недоступен" };
      if (intent.type === "inspect")
        return {
          ok: false as const,
          error: "Действие недоступно: осмотр уже сделан или точку забрал другой игрок — ход не потрачен",
        };
      if (intent.type === "ability")
        return { ok: false as const, error: "Действие недоступно: сила на перезарядке или условия не выполнены" };
      return { ok: false as const, error: "Действие недоступно: сейчас нельзя" };
    }
    if (intent.type === "ability") {
      const until = this.abilityCooldown.get(clientId)?.get(intent.abilityId);
      if (until != null && until >= this.round) {
        return { ok: false as const, error: "Сила ещё остывает" };
      }
    }
    this.intents.set(clientId, intent);
    this.emit();
    if (this.activePlayers().every((s) => this.intents.has(s.clientId)))
      this.resolveRound();
    return { ok: true as const };
  }

  markDisconnected(clientId: string, disconnected = true) {
    if (disconnected) this.disconnected.add(clientId);
    else this.disconnected.delete(clientId);
    this.emit();
  }

  forcePass(hostId: string, targetId: string) {
    if (hostId !== this.hostClientId) return { ok: false as const, error: "Только хост" };
    if (this.phase !== "planning") return { ok: false as const, error: "Нельзя" };
    if (!this.players().some((s) => s.clientId === targetId))
      return { ok: false as const, error: "Нет игрока" };
    this.intents.set(targetId, { type: "wait" });
    this.skipped.add(targetId);
    this.emit();
    if (this.activePlayers().every((s) => this.intents.has(s.clientId))) this.resolveRound();
    return { ok: true as const };
  }

  /** Host closes the round by waiting for every seat that has not submitted. */
  forcePassWaiting(hostId: string) {
    if (hostId !== this.hostClientId) return { ok: false as const, error: "Только хост" };
    if (this.phase !== "planning") return { ok: false as const, error: "Нельзя" };
    for (const s of this.activePlayers()) {
      if (this.intents.has(s.clientId)) continue;
      this.intents.set(s.clientId, { type: "wait" });
      this.skipped.add(s.clientId);
    }
    this.emit();
    if (this.activePlayers().every((s) => this.intents.has(s.clientId))) this.resolveRound();
    return { ok: true as const };
  }

  skipPlayer(hostId: string, targetId: string) {
    return this.forcePass(hostId, targetId);
  }

  private itemUseNudged = new Set<string>();

  /** Soft toast when a held item can be used here or on an NPC in scene. */
  private nudgeItemUses(clientId: string) {
    if (this.phase !== "planning" || this.gameEnded) return;
    const loc = this.locationOf.get(clientId);
    if (!loc) return;
    const items = this.itemsOf.get(clientId) ?? [];
    const ctx = this.gateCtx(clientId);
    const hereNpcs = new Set((this.graph.locations[loc]?.npcs ?? []).map((n) => n.id));
    for (const item of items) {
      for (const use of item.useOn ?? []) {
        if (!gateOpen(use, this.flags, ctx)) continue;
        let ready = false;
        let detail = "";
        if (use.targetKind === "location" && use.targetId === loc) {
          ready = true;
          detail = `Здесь можно: «${use.label}».`;
        } else if (use.targetKind === "npc" && use.targetId && hereNpcs.has(use.targetId)) {
          ready = true;
          detail = `Рядом тот, на кого действует «${use.label}».`;
        } else if (use.targetKind === "location" && use.targetId) {
          const exits = availableExits(this.graph, loc, this.flags, ctx);
          if (exits.some((e) => e.to === use.targetId && !this.isLocationLocked(e.to))) {
            const key = `adj:${clientId}:${item.id}:${use.id}:${use.targetId}`;
            if (this.itemUseNudged.has(key)) continue;
            this.itemUseNudged.add(key);
            this.pushPopup(
              clientId,
              item.title,
              `Рядом место для «${use.label}»: ${locationName(this.graph, use.targetId)}.`,
              this.round,
              item.imageUrl,
            );
          }
          continue;
        }
        if (!ready) continue;
        const key = `here:${clientId}:${item.id}:${use.id}:${loc}`;
        if (this.itemUseNudged.has(key)) continue;
        this.itemUseNudged.add(key);
        this.pushPopup(clientId, item.title, detail, this.round, item.imageUrl);
      }
    }
  }

  clearIntent(clientId: string) {
    if (this.phase !== "planning") return;
    this.intents.delete(clientId);
    this.emit();
  }

  explore(
    clientId: string,
    intent: Extract<ActionIntent, { type: "inspect" }> | Extract<ActionIntent, { type: "talk" }>,
  ) {
    if (this.phase !== "planning") return { ok: false as const, error: "Нельзя" };
    const seat = this.seats.find((s) => s.clientId === clientId);
    if (!seat?.characterId) return { ok: false as const, error: "Нужна роль" };
    if (intent.type === "inspect") this.resolveInspect(clientId, intent.targetId);
    else this.resolveTalk(clientId, intent.npcId, intent.optionId);
    this.afterStateChange();
    this.emit();
    return { ok: true as const };
  }

  /** Re-open a choice encounter that is still gated open at the player's location. */
  openEncounter(clientId: string, presenceId: string) {
    if (this.phase !== "planning") return { ok: false as const, error: "Нельзя" };
    const seat = this.seats.find((s) => s.clientId === clientId);
    if (!seat?.characterId) return { ok: false as const, error: "Нужна роль" };
    if (this.pendingEncounter.get(clientId)?.presenceId === presenceId)
      return { ok: true as const };
    const loc = this.locationOf.get(clientId);
    if (!loc) return { ok: false as const, error: "Вы нигде" };
    const presence = (this.graph.locations[loc]?.presences ?? []).find((p) => p.id === presenceId);
    if (!presence) return { ok: false as const, error: "Нет встречи здесь" };
    const ctx = this.gateCtx(clientId);
    if (!gateOpen(presence, this.flags, ctx))
      return { ok: false as const, error: "Встреча сейчас недоступна" };
    this.setPendingEncounterFromPresence(clientId, presence);
    const view = this.pendingEncounter.get(clientId)!;
    this.pushPopup(clientId, presence.title, view.body, this.round, undefined, "encounter");
    this.afterStateChange();
    this.emit();
    return { ok: true as const };
  }

  shareMemory(clientId: string, memoryId: string, to: string) {
    if (this.phase !== "planning") return { ok: false as const, error: "Нельзя" };
    const memory = (this.memoriesOf.get(clientId) ?? []).find((m) => m.id === memoryId);
    if (!memory) return { ok: false as const, error: "Нет такого воспоминания" };
    const loc = this.locationOf.get(clientId);
    if (!loc) return { ok: false as const, error: "Вы нигде" };
    const fromName =
      this.seats.find((s) => s.clientId === clientId)?.displayName ?? "Игрок";
    const company = this.players().filter(
      (s) => s.clientId !== clientId && this.locationOf.get(s.clientId) === loc,
    );
    const targets =
      to === "location"
        ? company
        : company.filter((s) => s.clientId === to);
    if (!targets.length) return { ok: false as const, error: "Рядом никого" };
    for (const s of targets) {
      this.addMemory(s.clientId, { ...memory, source: fromName });
      this.pushPopup(
        s.clientId,
        "Вам передали",
        `${fromName}: ${memory.title}`,
        this.round,
        memory.imageUrl,
      );
    }
    this.lastResultOf.set(
      clientId,
      to === "location"
        ? `Рассказали всем здесь: ${memory.title}`
        : `Рассказали: ${memory.title}`,
    );
    this.afterStateChange();
    this.emit();
    return { ok: true as const };
  }

  dismissPopup(clientId: string, popupId: string) {
    const list = this.popupsOf.get(clientId) ?? [];
    this.popupsOf.set(
      clientId,
      list.filter((p) => p.id !== popupId),
    );
    this.emit();
    return { ok: true as const };
  }

  dismissAllPopups(clientId: string) {
    this.popupsOf.set(clientId, []);
    this.emit();
    return { ok: true as const };
  }

  private setFlags(list?: string[]) {
    if (!list) return;
    for (const f of list) this.flags[f] = true;
  }

  private addClue(clientId: string, clue: Clue) {
    const bag = this.cluesOf.get(clientId) ?? [];
    if (bag.some((c) => c.id === clue.id)) return;
    this.cluesOf.set(clientId, [...bag, clue]);
  }

  private addMemory(
    clientId: string,
    memory: { id: string; title: string; body: string; imageUrl?: string; source?: string },
  ) {
    const bag = this.memoriesOf.get(clientId) ?? [];
    if (bag.some((m) => m.id === memory.id)) return;
    this.memoriesOf.set(clientId, [
      { ...memory, round: this.round },
      ...bag,
    ].slice(0, 200));
  }

  private resolveGive(clientId: string, itemId: string, toClientId: string) {
    const bag = this.itemsOf.get(clientId) ?? [];
    const item = bag.find((i) => i.id === itemId);
    if (!item) return;
    const loc = this.locationOf.get(clientId);
    if (!loc || this.locationOf.get(toClientId) !== loc) return;
    this.itemsOf.set(clientId, bag.filter((i) => i.id !== itemId));
    if (item.trackHeldRounds || item.onHeldRounds) delete this.counters[`item_held:${item.id}`];
    // Trade resets carry streak for the new owner.
    this.addItem(toClientId, { ...item, carriedRounds: 0, heldRoundsFired: [] });
    const to = this.seats.find((s) => s.clientId === toClientId);
    this.pushJournal(clientId, "Отдали", `${item.title} → ${to?.displayName ?? "игроку"}`);
    this.pushJournal(toClientId, "Получили", item.title);
    this.lastResultOf.set(clientId, `Вы отдали «${item.title}».`);
    this.pushPopup(toClientId, item.title, `${this.seats.find((s) => s.clientId === clientId)?.displayName ?? "Кто-то"} отдал вам предмет.`, this.round, item.imageUrl);
  }

  private addItem(clientId: string, item: InventoryItem) {
    const bag = this.itemsOf.get(clientId) ?? [];
    if (bag.some((i) => i.id === item.id)) return;
    const next: InventoryItem = {
      ...item,
      carriedRounds: 0,
      heldRoundsFired: [],
    };
    this.itemsOf.set(clientId, [...bag, next]);
    this.syncItemHeldCounter(clientId, next);
  }

  private syncItemHeldCounter(clientId: string, item: InventoryItem) {
    if (item.trackHeldRounds || item.onHeldRounds) {
      this.counters[`item_held:${item.id}`] = item.carriedRounds ?? 0;
    }
  }

  private bumpItemHeldRounds() {
    for (const s of this.players()) {
      const bag = this.itemsOf.get(s.clientId) ?? [];
      const next = bag.map((item) => {
        const rounds = (item.carriedRounds ?? 0) + 1;
        const updated: InventoryItem = { ...item, carriedRounds: rounds };
        this.syncItemHeldCounter(s.clientId, updated);
        if (item.onHeldRounds && rounds >= item.onHeldRounds.at) {
          const fireId = `held:${item.id}:${item.onHeldRounds.at}`;
          const fired = new Set(item.heldRoundsFired ?? []);
          if (!(item.onHeldRounds.once === false ? false : fired.has(fireId))) {
            fired.add(fireId);
            updated.heldRoundsFired = [...fired];
            const oh = item.onHeldRounds;
            this.applyContentEffects(s.clientId, {
              setFlags: oh.setFlags,
              clearFlags: oh.clearFlags,
              addCounters: oh.addCounters,
              setCounters: oh.setCounters,
              grantState: oh.grantState,
              grantClue: oh.grantClue,
              takeItemId: oh.takeItemId,
            });
            if (oh.title || oh.body) {
              this.pushPopup(s.clientId, oh.title || item.title, oh.body || "", this.round);
              this.addMemory(s.clientId, {
                id: fireId,
                title: oh.title || item.title,
                body: oh.body || "",
                source: item.title,
              });
            }
          }
        }
        return updated;
      });
      this.itemsOf.set(s.clientId, next);
    }
  }

  private addState(clientId: string, state: ActorState) {
    const bag = (this.statesOf.get(clientId) ?? []).filter((s) => s.id !== state.id);
    this.statesOf.set(clientId, [...bag, state]);
  }

  private clearStatus(clientId: string, statusId?: string, kind?: ActorState["kind"]) {
    const bag = this.statesOf.get(clientId) ?? [];
    this.statesOf.set(
      clientId,
      bag.filter((s) => (statusId ? s.id !== statusId : kind ? s.kind !== kind : false)),
    );
  }

  private blocked(clientId: string, action: "move" | "talk" | "inspect" | "ability"): string | null {
    const hit = (this.statesOf.get(clientId) ?? []).find((s) => s.blocks?.includes(action));
    return hit ? hit.title : null;
  }

  private firePassives(clientId: string) {
    const base = getLoreBase(this.loreBaseId);
    if (!base) return;
    for (const id of this.heldAbilityIds(clientId)) {
      const ab = findAbility(base, id);
      if (!ab || ab.kind !== "passive") continue;
      if (!this.flags[`ability_used:${id}`]) {
        this.setFlags(ab.mechanics.setsFlags);
        this.flags[`ability_used:${id}`] = true;
      }
      if (this.hiddenSight.get(clientId) != null) continue;
      if (ab.mechanics.effects.some((fx) => fx.type === "reveal_hidden")) {
        this.hiddenSight.set(clientId, 9999);
      }
    }
  }

  private seesHidden(clientId: string): boolean {
    const until = this.hiddenSight.get(clientId);
    return until != null && until >= this.round;
  }

  private expireStatuses() {
    for (const [id, bag] of this.statesOf) {
      this.statesOf.set(
        id,
        bag.filter((s) => s.untilRound == null || s.untilRound >= this.round),
      );
    }
  }

  private stateIds(clientId: string) {
    return new Set((this.statesOf.get(clientId) ?? []).map((s) => s.id));
  }

  private pushJournal(clientId: string, title: string, body: string) {
    const list = this.journalOf.get(clientId) ?? [];
    list.unshift({ id: newId(), round: this.round, title, body });
    this.journalOf.set(clientId, list.slice(0, 100));
  }

  private pushPopup(
    clientId: string,
    title: string,
    body: string,
    round: number,
    imageUrl?: string,
    kind?: "talk" | "ending" | "encounter",
  ) {
    const notice = { id: newId(), title, body, round, imageUrl, kind };
    if (kind === "ending") {
      // Finale must not sit under talk/encounter sheets — clear queue and pending UI.
      this.popupsOf.set(clientId, [notice]);
      this.pendingEncounter.delete(clientId);
      return;
    }
    const list = this.popupsOf.get(clientId) ?? [];
    list.push(notice);
    this.popupsOf.set(clientId, list);
  }

  private fireTimelineForRound(round: number) {
    const alreadyFixed = this.firedTimelineRounds.has(round);
    const rules = this.timeline.filter((r) => {
      if (r.whenReady) return false;
      if (r.atRoundFromCounter) {
        const target = this.counters[r.atRoundFromCounter];
        if (target == null) return false;
        return round === Number(target);
      }
      if (alreadyFixed) return false;
      return r.atRound === round;
    });
    if (!rules.length) return;
    if (rules.some((r) => !r.atRoundFromCounter)) this.firedTimelineRounds.add(round);

    for (const rule of rules) {
      const ruleKey = rule.id ?? `tl:${rule.atRoundFromCounter ?? rule.atRound ?? "x"}:${rule.title}`;
      if (rule.atRoundFromCounter && this.firedWorldEventIds.has(`tlc:${ruleKey}`)) continue;
      if (!gateOpen(rule, this.flags, this.worldGateCtx())) continue;
      if (rule.requiresAbilityUsed && !this.flags[rule.requiresAbilityUsed]) {
        const abilityId = rule.requiresAbilityUsed.replace(/^ability_used:/, "");
        const someoneHolds = this.players().some((s) => this.openAbilities(s.clientId).has(abilityId));
        if (!someoneHolds) continue;
      }
      if (rule.atRoundFromCounter) this.firedWorldEventIds.add(`tlc:${ruleKey}`);

      this.setFlags(rule.setFlags);
      this.clearFlags(rule.clearFlags);
      this.applyCounters(rule.addCounters, rule.setCounters);
      if (rule.unlockLocationId) {
        this.flags[`unlock_${rule.unlockLocationId}`] = true;
        this.lockedLocations.delete(rule.unlockLocationId);
      }
      if (rule.lockLocationId) this.lockedLocations.add(rule.lockLocationId);
      this.applyContentEffects(null, {
        moveNpcTo: rule.moveNpcTo,
        setNpcVisible: rule.setNpcVisible,
        setNpcDead: rule.setNpcDead,
        setNpcAttitude: rule.setNpcAttitude,
      });

      let targets = this.players();
      if (rule.scope === "same_location" && rule.scopeLocationId) {
        targets = targets.filter(
          (s) => this.locationOf.get(s.clientId) === rule.scopeLocationId,
        );
      }
      if (rule.scope === "actor" && rule.requiresAbilityUsed) {
        const abilityId = rule.requiresAbilityUsed.replace(/^ability_used:/, "");
        targets = targets.filter((s) => this.openAbilities(s.clientId).has(abilityId));
      }

      for (const s of targets) {
        this.applyContentEffects(s.clientId, {
          grantClue: rule.grantClue,
          grantItem: rule.grantItem,
          grantState: rule.grantState,
          takeItemId: rule.takeItemId,
          movePlayerTo: rule.movePlayerTo,
        });
        this.pushJournal(s.clientId, rule.title || `Ход ${round}`, rule.body || "");
        this.addMemory(s.clientId, {
          id: `tl:${rule.atRound}:${rule.title}`,
          title: rule.title || `Ход ${round}`,
          body: rule.body || "",
          imageUrl: rule.grantClue?.imageUrl,
          source: "Событие",
        });
        if (rule.grantClue) this.addClue(s.clientId, rule.grantClue);
        this.pushPopup(
          s.clientId,
          rule.title || `Ход ${round}`,
          this.withUnlockRoute(rule.body || "", rule.unlockLocationId),
          round,
        );
      }
      if (rule.scope === "all") {
        this.lastPublicEvent = rule.title
          ? `Раунд ${round}: ${rule.title}`
          : `Раунд ${round}: событие сценария`;
      }
    }
  }

  private resolveRound() {
    const players = this.players();
    for (const s of this.activePlayers()) {
      const intent = this.intents.get(s.clientId);
      if (intent?.type !== "move") continue;
      const bound = this.blocked(s.clientId, "move");
      if (bound) {
        this.pushJournal(s.clientId, "Не вышло", `Мешает: ${bound}`);
        this.lastResultOf.set(s.clientId, `Нельзя идти. Мешает: ${bound}.`);
        continue;
      }
      const loc = this.locationOf.get(s.clientId);
      if (!loc) continue;
      if (
        availableExits(this.graph, loc, this.flags).some(
          (e) => e.to === intent.toLocationId,
        ) &&
        !this.isLocationLocked(intent.toLocationId)
      ) {
        this.locationOf.set(s.clientId, intent.toLocationId);
        const vis = this.visitedOf.get(s.clientId) ?? new Set();
        vis.add(intent.toLocationId);
        this.visitedOf.set(s.clientId, vis);
        const name = locationName(this.graph, intent.toLocationId);
        this.pushJournal(s.clientId, "Перемещение", name);
        this.lastResultOf.set(s.clientId, `Вы в локации: ${name}`);
        this.firePresences(s.clientId, intent.toLocationId, "enter");
        this.fireReactions(s.clientId, "enter");
        this.nudgeItemUses(s.clientId);
      }
    }
    for (const s of this.activePlayers()) {
      const intent = this.intents.get(s.clientId);
      if (!intent || intent.type === "move") continue;
      if (intent.type === "wait") {
        this.pushJournal(s.clientId, "Ожидание", "Ничего не делали.");
        this.lastResultOf.set(s.clientId, "Вы ждали.");
      } else if (intent.type === "inspect") {
        const bound = this.blocked(s.clientId, "inspect");
        if (bound) this.lastResultOf.set(s.clientId, `Нельзя осмотреть. Мешает: ${bound}.`);
        else this.resolveInspect(s.clientId, intent.targetId);
      } else if (intent.type === "talk") {
        const bound = this.blocked(s.clientId, "talk");
        if (bound) this.lastResultOf.set(s.clientId, `Нельзя говорить. Мешает: ${bound}.`);
        else this.resolveTalk(s.clientId, intent.npcId, intent.optionId);
      } else if (intent.type === "share") {
        this.resolveShare(s.clientId, intent.clueId);
      } else if (intent.type === "ability") {
        const bound = this.blocked(s.clientId, "ability");
        if (bound) this.lastResultOf.set(s.clientId, `Нельзя применить силу. Мешает: ${bound}.`);
        else this.resolveAbility(s.clientId, intent.abilityId, intent.targetLabel, false, intent.targetId);
      } else if (intent.type === "give") {
        this.resolveGive(s.clientId, intent.itemId, intent.toClientId);
      }
    }
    this.intents.clear();
    const closed = this.round;
    this.round += 1;
    this.tryResolveFinaleProposal();
    this.expireStatuses();
    for (const [, map] of this.abilityCooldown) {
      for (const [aid, until] of [...map.entries()]) {
        if (until < this.round) map.delete(aid);
      }
    }
    this.lastPublicEvent = `Раунд ${closed} закрыт.`;
    this.skipped.clear();
    this.bumpItemHeldRounds();
    this.fireTimelineForRound(this.round);
    for (const s of this.players()) {
      if (this.isEliminated(s.clientId)) continue;
      const loc = this.locationOf.get(s.clientId);
      if (loc) this.firePresences(s.clientId, loc, "round");
      this.firePassives(s.clientId);
    }
    this.afterStateChange();
    this.narrateEnding();
    this.emit();
  }


  private isEliminated(clientId: string): boolean {
    return (this.statesOf.get(clientId) ?? []).some(
      (s) => s.kind === "dead" || s.kind === "unconscious",
    );
  }

  private activePlayers() {
    return this.players().filter((s) => !this.isEliminated(s.clientId));
  }

  private aliveCount() {
    return this.players().filter((s) => !this.isEliminated(s.clientId)).length;
  }

  private gateCtx(clientId: string): Omit<GateContext, "flags"> {
    const seat = this.seats.find((s) => s.clientId === clientId);
    const ch = seat?.characterId ? this.charById(seat.characterId) : null;
    const itemHeldRounds: Record<string, number> = {};
    for (const it of this.itemsOf.get(clientId) ?? []) {
      itemHeldRounds[it.id] = it.carriedRounds ?? 0;
    }
    return {
      counters: this.counters,
      round: this.round,
      itemIds: new Set((this.itemsOf.get(clientId) ?? []).map((i) => i.id)),
      itemHeldRounds,
      characterId: seat?.characterId ?? null,
      pathwayId: ch?.lore?.pathwayId ?? null,
      sequenceRank: ch?.lore?.sequenceRank ?? null,
      stateIds: this.stateIds(clientId),
      playerLocations: this.players().map((s) => this.locationOf.get(s.clientId) ?? ""),
      aliveCount: this.aliveCount(),
    };
  }

  private worldGateCtx(): Omit<GateContext, "flags"> {
    return {
      counters: this.counters,
      round: this.round,
      playerLocations: this.players().map((s) => this.locationOf.get(s.clientId) ?? ""),
      aliveCount: this.aliveCount(),
    };
  }

  private clearFlags(list?: string[]) {
    if (!list) return;
    for (const f of list) delete this.flags[f];
  }

  private applyCounters(
    add?: { id: string; by: number }[],
    set?: { id: string; value: number }[],
  ) {
    if (add) for (const c of add) this.counters[c.id] = (this.counters[c.id] ?? 0) + c.by;
    if (set) for (const c of set) this.counters[c.id] = c.value;
  }

  private applyContentEffects(clientId: string | null, fx?: ContentEffects) {
    if (!fx) return;
    this.setFlags(fx.setFlags);
    this.clearFlags(fx.clearFlags);
    this.applyCounters(fx.addCounters, fx.setCounters);
    if (clientId && fx.grantClue) this.addClue(clientId, fx.grantClue);
    if (clientId && fx.grantItem) this.addItem(clientId, fx.grantItem);
    if (clientId && fx.takeItemId) {
      const bag = this.itemsOf.get(clientId) ?? [];
      this.itemsOf.set(clientId, bag.filter((i) => i.id !== fx.takeItemId));
    }
    if (clientId && fx.grantState) {
      const blocks = fx.grantState.blocks ?? defaultBlocks(fx.grantState.kind);
      const kind = fx.grantState.kind ?? "mark";
      let body = fx.grantState.body;
      let untilRound = fx.grantState.untilRound;
      if (kind === "wounded") {
        if (!untilRound) untilRound = this.round + 2;
        if (!/лечен|перевяз|лазарет|аптек/i.test(body)) {
          body = `${body} ${WOUND_CURE_HINT}`.trim();
        }
      }
      this.addState(clientId, {
        ...fx.grantState,
        kind,
        body,
        blocks,
        untilRound,
      });
    }
    if (clientId && fx.clearStateId) this.clearStatus(clientId, fx.clearStateId);
    if (fx.unlockLocationId) {
      this.flags[`unlock_${fx.unlockLocationId}`] = true;
      this.lockedLocations.delete(fx.unlockLocationId);
    }
    if (fx.lockLocationId) this.lockedLocations.add(fx.lockLocationId);
    if (fx.lockExit) this.lockedExits.add(`${fx.lockExit.from}->${fx.lockExit.to}`);
    if (fx.unlockExit) this.lockedExits.delete(`${fx.unlockExit.from}->${fx.unlockExit.to}`);
    if (fx.moveNpcTo) {
      const key = fx.moveNpcTo.npcId;
      const rt = this.npcRuntime.get(key) ?? this.npcRuntime.get(key.replace(/^npc_/, "")) ;
      const hit = [...this.npcRuntime.entries()].find(([k, v]) => k === key || k === fx.moveNpcTo!.npcId || key.includes(k));
      const entry = this.npcRuntime.get(fx.moveNpcTo.npcId)
        ?? [...this.npcRuntime.entries()].find(([k]) => k === fx.moveNpcTo!.npcId || fx.moveNpcTo!.npcId.endsWith(k) || k.endsWith(fx.moveNpcTo!.npcId.replace(/^npc_/, "")))?.[1];
      // Resolve by npcKey or id
      for (const [k, st] of this.npcRuntime) {
        if (k === fx.moveNpcTo.npcId || fx.moveNpcTo.npcId === k || fx.moveNpcTo.npcId.endsWith(k)) {
          st.locationId = fx.moveNpcTo.locationId;
        }
      }
      // Also try matching GraphNpc ids
      for (const loc of Object.values(this.graph.locations)) {
        for (const n of loc.npcs ?? []) {
          if (n.id === fx.moveNpcTo.npcId || n.npcKey === fx.moveNpcTo.npcId) {
            const st = this.npcRuntime.get(n.npcKey || n.id);
            if (st) st.locationId = fx.moveNpcTo.locationId;
          }
        }
      }
    }
    if (fx.setNpcVisible) {
      for (const loc of Object.values(this.graph.locations)) {
        for (const n of loc.npcs ?? []) {
          if (n.id === fx.setNpcVisible.npcId || n.npcKey === fx.setNpcVisible.npcId) {
            const st = this.npcRuntime.get(n.npcKey || n.id);
            if (st) st.visible = fx.setNpcVisible.visible;
          }
        }
      }
    }
    if (fx.setNpcDead) {
      for (const loc of Object.values(this.graph.locations)) {
        for (const n of loc.npcs ?? []) {
          if (n.id === fx.setNpcDead.npcId || n.npcKey === fx.setNpcDead.npcId) {
            const st = this.npcRuntime.get(n.npcKey || n.id);
            if (st) {
              st.dead = fx.setNpcDead.dead !== false;
              if (st.dead) st.visible = false;
            }
          }
        }
      }
    }
    if (fx.setNpcMissing) {
      for (const loc of Object.values(this.graph.locations)) {
        for (const n of loc.npcs ?? []) {
          if (n.id === fx.setNpcMissing.npcId || n.npcKey === fx.setNpcMissing.npcId) {
            const st = this.npcRuntime.get(n.npcKey || n.id);
            if (st) {
              st.missing = fx.setNpcMissing.missing !== false;
              if (st.missing) st.visible = false;
            }
          }
        }
      }
    }
    if (fx.setNpcAttitude) {
      for (const loc of Object.values(this.graph.locations)) {
        for (const n of loc.npcs ?? []) {
          if (n.id === fx.setNpcAttitude.npcId || n.npcKey === fx.setNpcAttitude.npcId) {
            const st = this.npcRuntime.get(n.npcKey || n.id);
            if (st) st.attitude = fx.setNpcAttitude.attitude;
          }
        }
      }
    }
    if (fx.setNpcState) {
      for (const loc of Object.values(this.graph.locations)) {
        for (const n of loc.npcs ?? []) {
          if (n.id === fx.setNpcState.npcId || n.npcKey === fx.setNpcState.npcId) {
            const st = this.npcRuntime.get(n.npcKey || n.id);
            if (st) st.state[fx.setNpcState.key] = fx.setNpcState.value;
          }
        }
      }
    }
    if (clientId && fx.movePlayerTo && this.graph.locations[fx.movePlayerTo]) {
      this.locationOf.set(clientId, fx.movePlayerTo);
      const vis = this.visitedOf.get(clientId) ?? new Set();
      vis.add(fx.movePlayerTo);
      this.visitedOf.set(clientId, vis);
    }
    if (fx.revealToOthers && clientId) {
      const scope = fx.revealToOthers.scope ?? "same_location";
      const loc = this.locationOf.get(clientId);
      for (const s of this.players()) {
        if (s.clientId === clientId) continue;
        if (scope === "same_location" && this.locationOf.get(s.clientId) !== loc) continue;
        this.pushPopup(s.clientId, fx.revealToOthers.title, fx.revealToOthers.body, this.round);
      }
    }
  }

  private endingWhenOpen(when: EndingWhen | undefined, clientId?: string): boolean {
    if (!when) return true;
    const ctx = clientId ? this.gateCtx(clientId) : this.worldGateCtx();
    if (!gateOpen(when, this.flags, ctx)) return false;
    if (when.presentedDeductions?.length) {
      const have = new Set(this.presentedDeductions.map((p) => p.deductionId));
      if (!when.presentedDeductions.every((id) => have.has(id))) return false;
    }
    if (when.presentedDeductionBySelf && clientId) {
      if (!this.presentedDeductions.some(
        (p) => p.deductionId === when.presentedDeductionBySelf && p.byClientId === clientId,
      )) return false;
    }
    if (when.presentedAnyBySelf && clientId) {
      if (!this.presentedDeductions.some((p) => p.byClientId === clientId)) return false;
    }
    if (when.presentedDeductionBy) {
      if (!this.presentedDeductions.some(
        (p) =>
          p.deductionId === when.presentedDeductionBy!.deductionId &&
          p.byCharacterId === when.presentedDeductionBy!.characterId,
      )) return false;
    }
    if (when.revealedClueIds?.length) {
      if (!when.revealedClueIds.every((id) => this.revealedClueIds.has(id))) return false;
    }
    if (when.withheldClueIds?.length) {
      if (!when.withheldClueIds.every((id) => !this.revealedClueIds.has(id))) return false;
    }
    if (when.endingId && !this.endingIds.includes(when.endingId)) return false;
    if (when.heldItemId && clientId) {
      if (!(this.itemsOf.get(clientId) ?? []).some((i) => i.id === when.heldItemId)) return false;
    }
    if (when.npcAttitude) {
      let ok = false;
      for (const loc of Object.values(this.graph.locations)) {
        for (const n of loc.npcs ?? []) {
          if (n.id === when.npcAttitude.npcId || n.npcKey === when.npcAttitude.npcId) {
            const st = this.npcRuntime.get(n.npcKey || n.id);
            if (st?.attitude === when.npcAttitude.attitude) ok = true;
          }
        }
      }
      if (!ok) return false;
    }
    return true;
  }

  private afterStateChange() {
    this.fireWorldEvents();
    this.evaluateEndings();
  }

  private fireWorldEvents() {
    const rules: (WorldEventRule & { _tid?: string })[] = [
      ...this.worldEvents.map((e) => ({ ...e, _tid: e.id })),
      ...this.timeline
        .filter((t) => t.whenReady)
        .map((t, i) => ({
          id: t.id ?? `tl_ready_${i}`,
          _tid: t.id ?? `tl_ready_${i}`,
          title: t.title,
          body: t.body,
          once: t.once !== false,
          whenReady: true,
          atRoundFromCounter: t.atRoundFromCounter,
          scope: t.scope,
          scopeLocationId: t.scopeLocationId,
          setFlags: t.setFlags,
          clearFlags: t.clearFlags,
          addCounters: t.addCounters,
          setCounters: t.setCounters,
          grantClue: t.grantClue,
          grantItem: t.grantItem,
          grantState: t.grantState,
          unlockLocationId: t.unlockLocationId,
          lockLocationId: t.lockLocationId,
          moveNpcTo: t.moveNpcTo,
          setNpcVisible: t.setNpcVisible,
          setNpcDead: t.setNpcDead,
          setNpcAttitude: t.setNpcAttitude,
          movePlayerTo: t.movePlayerTo,
          takeItemId: t.takeItemId,
          requiresAbilityId: t.requiresAbilityId,
          requiresAbilityUsed: t.requiresAbilityUsed,
          requiresFlag: t.requiresFlag,
          requiresAnyFlags: t.requiresAnyFlags,
          requiresAllFlags: t.requiresAllFlags,
          hideIfFlag: t.hideIfFlag,
          hideIfFlags: t.hideIfFlags,
          requiresCounters: t.requiresCounters,
          requiresItemId: t.requiresItemId,
          requiresCharacterId: t.requiresCharacterId,
          minRound: t.minRound,
          maxRound: t.maxRound,
        })),
    ];
    for (const rule of rules) {
      const id = rule.id;
      if (rule.once !== false && this.firedWorldEventIds.has(id)) continue;
      if (rule.atRoundFromCounter != null) {
        const deadline = this.counters[rule.atRoundFromCounter];
        if (deadline == null || this.round < deadline) continue;
      }
      if (!gateOpen(rule, this.flags, this.worldGateCtx())) continue;
      if (rule.requiresAbilityUsed && !this.flags[rule.requiresAbilityUsed]) {
        const abilityId = rule.requiresAbilityUsed.replace(/^ability_used:/, "");
        if (!this.players().some((s) => this.openAbilities(s.clientId).has(abilityId))) continue;
      }
      this.firedWorldEventIds.add(id);
      let targets = this.players();
      if (rule.scope === "same_location" && rule.scopeLocationId) {
        targets = targets.filter((s) => this.locationOf.get(s.clientId) === rule.scopeLocationId);
      }
      this.applyContentEffects(null, rule);
      for (const s of targets) {
        this.applyContentEffects(s.clientId, {
          grantClue: rule.grantClue,
          grantItem: rule.grantItem,
          grantState: rule.grantState,
          takeItemId: rule.takeItemId,
          movePlayerTo: rule.movePlayerTo,
        });
        this.pushJournal(s.clientId, rule.title, rule.body || "");
        this.addMemory(s.clientId, {
          id: `we:${id}`,
          title: rule.title,
          body: rule.body || "",
          source: "Событие",
        });
        this.pushPopup(
          s.clientId,
          rule.title,
          this.withUnlockRoute(rule.body || "", rule.unlockLocationId),
          this.round,
        );
      }
      if (rule.scope === "all") this.lastPublicEvent = rule.title;
    }
  }

  private evaluateEndings() {
    if (!this.endings.length) return;
    if (this.gameEnded) return;
    const sorted = [...this.endings].sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
    for (const ending of sorted) {
      if (this.endingIds.includes(ending.id)) continue;
      if (!this.endingWhenOpen(ending.when)) continue;
      this.endingIds.push(ending.id);
      this.setFlags(ending.setFlags);
      this.clearFlags(ending.clearFlags);
      if (ending.moveAllTo && this.graph.locations[ending.moveAllTo]) {
        for (const s of this.players()) this.locationOf.set(s.clientId, ending.moveAllTo!);
      }
      for (const s of this.players()) {
        let personal: EndingView["personal"] = null;
        for (const pp of ending.perPlayer ?? []) {
          if (pp.characterId && pp.characterId !== s.characterId) continue;
          if (!this.endingWhenOpen(pp.when, s.clientId)) continue;
          personal = { title: pp.title, body: pp.body };
          break;
        }
        const ch = s.characterId ? this.charById(s.characterId) : null;
        if (!personal && ch?.secretObjective) {
          const obj = ch.secretObjective;
          const ok = this.endingWhenOpen(obj.when, s.clientId);
          if (ok && (obj.successTitle || obj.successBody)) {
            personal = {
              title: obj.successTitle ?? obj.title,
              body: obj.successBody ?? obj.body,
            };
          } else if (!ok && (obj.failTitle || obj.failBody)) {
            personal = {
              title: obj.failTitle ?? obj.title,
              body: obj.failBody ?? obj.body,
            };
          }
        }
        const betrayal = this.lastBetrayal
          ? {
              name: this.lastBetrayal.name,
              role: this.lastBetrayal.role,
              summary: this.lastBetrayal.summary,
            }
          : null;
        const bodyWithBetrayal = betrayal
          ? `${ending.body}\n\nПозже стало ясно: план сорвала ${betrayal.name} (${betrayal.role}). ${betrayal.summary}`
          : ending.body;
        const view: EndingView = {
          id: ending.id,
          title: ending.title,
          body: bodyWithBetrayal,
          personal,
          stopGame: ending.stopGame,
          betrayal,
        };
        this.endingByClient.set(s.clientId, view);
        this.pushPopup(s.clientId, ending.title, bodyWithBetrayal, this.round, undefined, "ending");
        this.addMemory(s.clientId, {
          id: `ending:${ending.id}`,
          title: ending.title,
          body: bodyWithBetrayal,
          source: "Финал",
        });
        if (personal) {
          this.addMemory(s.clientId, {
            id: `ending:${ending.id}:personal`,
            title: personal.title,
            body: personal.body,
            source: "Личный исход",
          });
        }
        if (betrayal) {
          this.addMemory(s.clientId, {
            id: `ending:${ending.id}:betrayal`,
            title: "Кто сорвал план",
            body: `${betrayal.name} (${betrayal.role}). ${betrayal.summary}`,
            source: "Финал",
          });
        }
      }
      if (ending.stopGame) {
        this.gameEnded = true;
        this.phase = "ended";
        this.pendingEncounter.clear();
        this.finaleProposal = null;
        this.intents.clear();
      }
      break;
    }
  }

  private resolveFreeAction(
    clientId: string,
    intent: Extract<
      ActionIntent,
      | { type: "board_open" }
      | { type: "board_join" }
      | { type: "board_place" }
      | { type: "board_conclude" }
      | { type: "use_item" }
      | { type: "encounter" }
      | { type: "finale_vote" }
      | { type: "bandage" }
      | { type: "give" }
    >,
  ) {
    if (intent.type === "board_open") return this.openBoard(clientId);
    if (intent.type === "board_join") return this.joinBoard(clientId);
    if (intent.type === "board_place") return this.placeClueOnBoard(clientId, intent.clueId);
    if (intent.type === "board_conclude") return this.presentDeduction(clientId, intent.deductionId);
    if (intent.type === "use_item") return this.resolveUseItem(clientId, intent.itemId, intent.useOnId, intent.targetId);
    if (intent.type === "encounter") return this.resolveEncounterChoice(clientId, intent.presenceId, intent.choiceId);
    if (intent.type === "finale_vote") return this.resolveFinaleVote(clientId, intent.vote);
    if (intent.type === "bandage") return this.resolveBandage(clientId);
    if (intent.type === "give") {
      const loc = this.locationOf.get(clientId);
      if (!loc || this.locationOf.get(intent.toClientId) !== loc)
        return { ok: false as const, error: "Не в одной локации" };
      if (!(this.itemsOf.get(clientId) ?? []).some((i) => i.id === intent.itemId))
        return { ok: false as const, error: "Нет предмета" };
      this.resolveGive(clientId, intent.itemId, intent.toClientId);
      return { ok: true as const };
    }
    return { ok: false as const, error: "Нельзя" };
  }

  private endingTriggerFlags(flags?: string[]) {
    return (flags ?? []).filter((f) => f.startsWith("end_trigger_"));
  }

  private buildEncounterChoiceViews(
    presence: { choices?: EncounterChoice[]; title: string; body: string; id: string },
    clientId: string,
  ): EncounterView["choices"] {
    const ctx = this.gateCtx(clientId);
    const out: EncounterView["choices"] = [];
    for (const c of presence.choices ?? []) {
      const hidden =
        (c.hideIfFlag && this.flags[c.hideIfFlag]) ||
        (c.hideIfFlags?.some((f) => this.flags[f]) ?? false);
      if (hidden) continue;
      // Role-only finale actions: hide from other seats (not just lock).
      if (c.requiresCharacterId && ctx.characterId !== c.requiresCharacterId) continue;
      const open = gateOpen(c, this.flags, ctx);
      const interesting =
        Boolean(c.availabilityHint) ||
        /финал|попытка|саркофаг|сигнал|бой|сломить|скоб|башн|насосн|личн/i.test(c.label);
      if (open) {
        out.push({
          id: c.id,
          label: c.label,
          availabilityHint: c.availabilityHint,
        });
        continue;
      }
      if (!interesting) continue;
      let lockHint = "недоступно вам сейчас";
      if (c.requiresItemId && !(ctx.itemIds?.has(c.requiresItemId))) {
        const itemName =
          ITEM_LABELS_RU[c.requiresItemId] ??
          c.requiresItemId.replace(/^item_/, "").replace(/_/g, " ");
        lockHint = `недоступно: нужен предмет «${itemName}» (ищите у Холт в лавке «Улей» / на верстаке)`;
      } else if (c.requiresAllFlags?.includes("ded_choir_truth_known") && !this.flags.ded_choir_truth_known) {
        lockHint = "недоступно: нужен вывод о правде хора на Доске";
      } else if (c.requiresFlag === "mi9_deal_active" && !this.flags.mi9_deal_active) {
        lockHint = "недоступно: нужен договор с MI9 (трактир / Грив)";
      } else if (
        (c.requiresFlag === "crane_neutralized" ||
          c.requiresAllFlags?.includes("crane_neutralized")) &&
        !this.flags.crane_neutralized
      ) {
        lockHint = "недоступно: сначала обезвредьте Крейн (бой / правда плит)";
      } else if (c.requiresFlag === "false_choir_trusted" && !this.flags.false_choir_trusted) {
        lockHint = "недоступно: нужно сначала поверить видению хора";
      } else if (c.requiresAllFlags?.includes("node1_tower_disabled") && !this.flags.node1_tower_disabled) {
        lockHint = "недоступно: сначала стравите Башню в Червуде";
      } else if (c.availabilityHint) {
        lockHint = `недоступно: условие — ${c.availabilityHint.replace(/^доступно[,:]?\s*(потому что\s*)?/i, "")}`;
      }
      out.push({
        id: c.id,
        label: c.label,
        locked: true,
        lockHint,
        availabilityHint: c.availabilityHint,
      });
    }
    if (!out.some((c) => c.id === "__flee")) {
      out.push({ id: "__flee", label: "Отойти" });
    }
    return out;
  }

  private setPendingEncounterFromPresence(
    clientId: string,
    presence: { id: string; title: string; body: string; choices?: EncounterChoice[] },
  ) {
    const choices = this.buildEncounterChoiceViews(presence, clientId);
    const openOnly = choices.filter((c) => !c.locked);
    const blockedHint =
      openOnly.length === 1 && openOnly[0]?.id === "__flee"
        ? " Сейчас нет подходящего действия — отойдите или вернитесь с нужным предметом / ролью."
        : "";
    const lockedNote = choices.some((c) => c.locked)
      ? " Серые кнопки видны, но закрыты — подпись объясняет, чего не хватает."
      : "";
    this.pendingEncounter.set(clientId, {
      presenceId: presence.id,
      title: presence.title,
      body: presence.body + blockedHint + lockedNote,
      choices,
    });
  }

  private refreshEncounterForLocation(locationId: string, presenceId: string) {
    const presence = this.findPresence(presenceId)?.presence;
    if (!presence) return;
    for (const s of this.players()) {
      if (this.locationOf.get(s.clientId) !== locationId) continue;
      if (this.isEliminated(s.clientId)) continue;
      this.setPendingEncounterFromPresence(s.clientId, presence);
    }
  }

  private beginFinaleProposal(
    clientId: string,
    opts: {
      presenceId: string;
      choiceId: string;
      locationId: string;
      label: string;
      consequence: string;
      source: "encounter" | "item";
      itemId?: string;
      useOnId?: string;
    },
  ) {
    if (this.finaleProposal) {
      return { ok: false as const, error: "Уже идёт групповое решение — дождитесь голосов" };
    }
    const present = this.players().filter((s) => this.locationOf.get(s.clientId) === opts.locationId);
    this.pendingEncounter.clear();
    this.finaleProposal = {
      presenceId: opts.presenceId,
      choiceId: opts.choiceId,
      proposedBy: clientId,
      locationId: opts.locationId,
      label: opts.label,
      consequence: opts.consequence,
      votes: new Map([[clientId, "aye"]]),
      openedRound: this.round,
      deadlineRound: this.round + FINALE_VOTE_ROUNDS,
      source: opts.source,
      itemId: opts.itemId,
      useOnId: opts.useOnId,
    };
    const proposer = this.seats.find((s) => s.clientId === clientId)?.displayName ?? "Игрок";
    const locName = locationName(this.graph, opts.locationId);
    const n = Math.max(1, present.length);
    for (const s of this.players()) {
      const here = this.locationOf.get(s.clientId) === opts.locationId;
      const body = here
        ? `${proposer} предлагает: «${opts.label}». ${opts.consequence}\n\nПравило: нужно единогласие всех присутствующих в «${locName}» (${n} из ${n} «за»). «Против» блокирует. «Предать» срывает предложение и может подменить исход. У остальных ~${FINALE_VOTE_ROUNDS} раунд, чтобы подойти. По таймауту без единогласия предложение отклоняется.`
        : `${proposer} запускает финальное решение в «${locName}»: «${opts.label}». Успейте подойти: голосуют только те, кто на месте; нужно единогласие присутствующих.`;
      this.pushPopup(s.clientId, "Групповой финал", body, this.round);
    }
    this.lastResultOf.set(clientId, `Предложено группе: ${opts.label}`);
    if (present.length <= 1) {
      this.flags[`finale_solo_pending:${opts.choiceId}`] = true;
      this.pushPopup(
        clientId,
        "Подтверждение",
        "Вы одни на месте. Нажмите «Подтвердить за группу» ещё раз, чтобы закрыть дело — или «Против» / «Предать», чтобы отменить.",
        this.round,
      );
    } else {
      this.tryResolveFinaleProposal();
    }
    return { ok: true as const };
  }

  private resolveFinaleVote(clientId: string, vote: "aye" | "nay" | "betray") {
    const prop = this.finaleProposal;
    if (!prop) return { ok: false as const, error: "Нет голосования" };
    const at = this.locationOf.get(clientId);
    if (at !== prop.locationId) {
      return {
        ok: false as const,
        error: `Голосовать можно только в «${locationName(this.graph, prop.locationId)}» — успейте подойти`,
      };
    }
    const presentCount = this.players().filter(
      (s) => this.locationOf.get(s.clientId) === prop.locationId && !this.isEliminated(s.clientId),
    ).length;
    // Solo: propose already cast aye — second aye is explicit confirm.
    if (
      presentCount === 1 &&
      vote === "aye" &&
      prop.votes.get(clientId) === "aye" &&
      this.flags[`finale_solo_pending:${prop.choiceId}`]
    ) {
      this.flags[`finale_solo_confirm:${prop.choiceId}`] = true;
    }
    prop.votes.set(clientId, vote);
    if (vote === "betray") {
      const ch = this.seats.find((s) => s.clientId === clientId)?.characterId;
      if (ch) this.flags[`finale_betray_${ch}`] = true;
      if (ch === "char_victor") this.flags.victor_betrayed_mi9 = true;
      if (ch === "char_martin" && prop.choiceId === "silence") {
        this.flags.martin_opposed_silence = true;
      }
      // Immediate sabotage: betrayal always breaks the current proposal.
      this.lastResultOf.set(clientId, "Голос: предательство — предложение сорвано");
      this.resolveBetrayalSabotage(prop, clientId);
      return { ok: true as const };
    }
    const label = vote === "aye" ? "за" : "против";
    this.lastResultOf.set(clientId, `Голос: ${label}`);
    this.tryResolveFinaleProposal();
    return { ok: true as const };
  }

  /** Betrayal vetoes the proposal and may force an alternate costly outcome. */
  private resolveBetrayalSabotage(prop: FinaleProposal, betrayerId: string) {
    const betrayer = this.seats.find((s) => s.clientId === betrayerId);
    const ch = betrayer?.characterId ? this.charById(betrayer.characterId) : null;
    const name = ch?.givenName || betrayer?.displayName || "Кто-то";
    const role = ch?.name || "неизвестная роль";
    this.flags.finale_betrayed = true;
    // In-world explanation for the table (what failed) — identity named on the ending screen.
    let world =
      "План у сосуда сорвался: в решающий миг кто-то из присутствующих пошёл против общего решения. Предложение снято — нужно выбрать снова.";
    let summary = `План «${prop.label}» сорван саботажем у сосуда.`;
    if (prop.choiceId === "silence" || prop.choiceId === "seal_choir") {
      this.flags.end_trigger_blast = true;
      this.flags.silence_vetoed = true;
      world =
        "План у сосуда сорвался: вместо тихого договора главный контур рвануло с грохотом. Сеть замолчала ценой взрыва на насосной — это уже не та сделка, о которой говорили.";
      summary =
        "Вместо сделки с тишиной сеть оборвали взрывом на насосной — город спасён дорогой ценой.";
    } else if (prop.choiceId === "mi9") {
      this.flags.victor_betrayed_mi9 = true;
      this.clearFlags(["end_trigger_mi9"]);
      world =
        "План у сосуда сорвался: сигнал, который должен был вызвать чужой отряд, оборвали изнутри. Корона этим ходом сосуд не забирает — ищите другой путь.";
      summary = "Сигнал Короны сорван изнутри группы.";
    } else if (prop.choiceId === "seal" || prop.source === "item") {
      this.clearFlags(["end_trigger_morning"]);
      world =
        "План у сосуда сорвался: крышка не села — кто-то помешал запечатать сосуд в решающий миг. Можно попробовать снова или выбрать другой путь.";
      summary = "Запечатывание сорвано саботажем у сосуда.";
    }
    this.lastBetrayal = { clientId: betrayerId, name, role, summary };
    for (const s of this.players()) {
      this.pushPopup(s.clientId, "План сорвался", world, this.round);
      this.addMemory(s.clientId, {
        id: `finale:betray:${prop.choiceId}:${this.round}`,
        title: "План сорвался",
        body: world,
        source: "Групповой финал",
      });
    }
    this.finaleProposal = null;
    delete this.flags[`finale_solo_pending:${prop.choiceId}`];
    delete this.flags[`finale_solo_confirm:${prop.choiceId}`];
    this.pendingEncounter.clear();
  }

  private tryResolveFinaleProposal() {
    const prop = this.finaleProposal;
    if (!prop || this.gameEnded) return;
    const present = this.players().filter(
      (s) => this.locationOf.get(s.clientId) === prop.locationId && !this.isEliminated(s.clientId),
    );
    if (!present.length) {
      this.finaleProposal = null;
      return;
    }
    const ayes = present.filter((s) => prop.votes.get(s.clientId) === "aye");
    const nays = present.filter((s) => prop.votes.get(s.clientId) === "nay");
    const betrays = present.filter((s) => prop.votes.get(s.clientId) === "betray");
    const allVoted = present.every((s) => prop.votes.has(s.clientId));
    const unanimousAye = present.every((s) => prop.votes.get(s.clientId) === "aye");
    const timedOut = this.round > prop.deadlineRound;
    const soloOk =
      present.length === 1 && Boolean(this.flags[`finale_solo_confirm:${prop.choiceId}`]);

    // Unanimous consent of those present (matches «согласие всех» on the card).
    const pass = present.length === 1 ? soloOk : allVoted && unanimousAye;

    const fail =
      betrays.length > 0 ||
      (allVoted && !unanimousAye) ||
      (timedOut && !unanimousAye) ||
      (present.length === 1 && prop.votes.get(present[0]!.clientId) === "nay");

    if (betrays.length > 0) {
      this.resolveBetrayalSabotage(prop, betrays[0]!.clientId);
      return;
    }

    if (fail) {
      const nayNames = nays.map((s) => {
        const ch = s.characterId ? this.charById(s.characterId) : null;
        const who = ch?.givenName || s.displayName;
        const role = ch?.name;
        return role ? `${who} (${role})` : who;
      });
      const againstLine = nayNames.length
        ? ` Против: ${nayNames.join(", ")}.`
        : timedOut
          ? " Время вышло без полного «за»."
          : "";
      for (const s of this.players()) {
        this.pushPopup(
          s.clientId,
          "Решение отклонено",
          `Нет единогласия по «${prop.label}» (${ayes.length} за / ${nays.length} против из ${present.length} на месте).${againstLine} Предложение снято — можно выбрать другой финал.`,
          this.round,
        );
      }
      this.finaleProposal = null;
      delete this.flags[`finale_solo_pending:${prop.choiceId}`];
      delete this.flags[`finale_solo_confirm:${prop.choiceId}`];
      return;
    }

    if (!pass) return;
    this.applyFinaleProposal(prop);
  }

  private applyFinaleProposal(prop: FinaleProposal) {
    const actor = prop.proposedBy;
    if (prop.source === "encounter") {
      const found = this.findPresence(prop.presenceId);
      const choice = found?.presence.choices?.find((c) => c.id === prop.choiceId);
      if (!choice) {
        this.finaleProposal = null;
        return;
      }
      this.applyContentEffects(actor, choice);
      if (choice.consumeItem && choice.requiresItemId) {
        this.itemsOf.set(
          actor,
          (this.itemsOf.get(actor) ?? []).filter((i) => i.id !== choice.requiresItemId),
        );
      }
      for (const s of this.players()) {
        this.pushPopup(s.clientId, found?.presence.title ?? "Финал", choice.reply, this.round);
        this.addMemory(s.clientId, {
          id: `enc:${prop.presenceId}:${prop.choiceId}:group`,
          title: found?.presence.title ?? "Финал",
          body: choice.reply,
          source: "Групповой финал",
        });
      }
    } else if (prop.source === "item" && prop.itemId && prop.useOnId) {
      const item = (this.itemsOf.get(actor) ?? []).find((i) => i.id === prop.itemId);
      const use = item?.useOn?.find((u) => u.id === prop.useOnId);
      if (item && use) {
        this.applyContentEffects(actor, {
          setFlags: use.setFlags,
          clearFlags: use.clearFlags,
          addCounters: use.addCounters,
          setCounters: use.setCounters,
          grantClue: use.grantClue,
          grantItem: use.grantItem,
          grantState: use.grantState,
          clearStateId: use.clearStateId,
          setNpcAttitude: use.setNpcAttitude,
          moveNpcTo: use.moveNpcTo,
          unlockLocationId: use.unlockLocationId,
        });
        if (use.consume || item.consumable) {
          this.itemsOf.set(
            actor,
            (this.itemsOf.get(actor) ?? []).filter((i) => i.id !== prop.itemId),
          );
        }
        for (const s of this.players()) {
          this.pushPopup(s.clientId, use.outcomeTitle, use.outcomeBody, this.round);
        }
      }
    }
    this.finaleProposal = null;
    delete this.flags[`finale_solo_pending:${prop.choiceId}`];
    delete this.flags[`finale_solo_confirm:${prop.choiceId}`];
    this.pendingEncounter.clear();
  }

  private resolveBandage(clientId: string) {
    const bag = this.statesOf.get(clientId) ?? [];
    const wound = bag.find((s) => s.kind === "wounded" || s.id === "wounded");
    if (!wound) return { ok: false as const, error: "Вы не ранены" };
    this.clearStatus(clientId, wound.id);
    this.clearStatus(clientId, undefined, "wounded");
    this.pushPopup(
      clientId,
      "Перевязка",
      "Вы туго стягиваете бинт. Хромать можно снова — хотя плечо ноет.",
      this.round,
    );
    this.lastResultOf.set(clientId, "Раны перевязаны.");
    return { ok: true as const };
  }

  private finaleProposalView(clientId: string): FinaleProposalView | null {
    const prop = this.finaleProposal;
    if (!prop || this.gameEnded) return null;
    const present = this.players().filter(
      (s) => this.locationOf.get(s.clientId) === prop.locationId && !this.isEliminated(s.clientId),
    );
    const presentIds = new Set(present.map((s) => s.clientId));
    const proposer = this.seats.find((s) => s.clientId === prop.proposedBy);
    const roundsLeft = Math.max(0, prop.deadlineRound - this.round + 1);
    const ayesCount = present.filter((s) => prop.votes.get(s.clientId) === "aye").length;
    const naysCount = present.filter((s) => prop.votes.get(s.clientId) === "nay").length;
    const betrayCount = present.filter((s) => prop.votes.get(s.clientId) === "betray").length;
    const ayesNeeded = Math.max(1, present.length);
    return {
      presenceId: prop.presenceId,
      choiceId: prop.choiceId,
      label: prop.label,
      consequence: prop.consequence,
      proposedByName: proposer?.displayName ?? "Игрок",
      locationName: locationName(this.graph, prop.locationId),
      ruleText: `Единогласие присутствующих: нужно ${ayesNeeded} «за» из ${ayesNeeded} на месте. «Против» блокирует. «Предать» срывает план и может подменить исход.`,
      ayesNeeded,
      ayesCount,
      naysCount,
      betrayCount,
      roundsLeft,
      timeoutRule:
        "По таймауту без полного единогласия предложение отклоняется (не проходит большинством).",
      presentNames: present.map((s) => {
        const ch = s.characterId ? this.charById(s.characterId) : null;
        return ch?.givenName || s.displayName;
      }),
      votes: this.players().map((s) => {
        const ch = s.characterId ? this.charById(s.characterId) : null;
        return {
          name: ch?.givenName || s.displayName,
          vote: prop.votes.get(s.clientId) ?? null,
          here: presentIds.has(s.clientId),
        };
      }),
      myVote: prop.votes.get(clientId) ?? null,
      canVote: presentIds.has(clientId),
    };
  }

  openBoard(clientId: string) {
    const loc = this.locationOf.get(clientId);
    if (!loc) return { ok: false as const, error: "Вы нигде" };
    this.flags.board_ever_opened = true;
    let board = this.boards.get(loc);
    if (!board) {
      board = { locationId: loc, active: true, participantIds: new Set(), clues: [], log: [] };
      this.boards.set(loc, board);
    }
    this.pruneBoardParticipants(board);
    board.active = true;
    board.participantIds.add(clientId);
    const name = this.seats.find((s) => s.clientId === clientId)?.displayName ?? "Игрок";
    board.log.unshift({ id: newId(), round: this.round, text: `${name} открыл доску.` });
    this.lastResultOf.set(clientId, "Доска открыта.");
    return { ok: true as const };
  }

  joinBoard(clientId: string) {
    const loc = this.locationOf.get(clientId);
    if (!loc) return { ok: false as const, error: "Вы нигде" };
    const board = this.boards.get(loc);
    if (!board?.active) return { ok: false as const, error: "Нет активной доски" };
    if (board.locationId !== loc) return { ok: false as const, error: "Доска в другой локации" };
    this.pruneBoardParticipants(board);
    board.participantIds.add(clientId);
    const name = this.seats.find((s) => s.clientId === clientId)?.displayName ?? "Игрок";
    board.log.unshift({ id: newId(), round: this.round, text: `${name} присоединился.` });
    // Learn existing board clues permanently
    for (const c of board.clues) {
      this.addClue(clientId, {
        id: c.clueId,
        title: c.title,
        body: c.body,
        source: c.source,
        tags: c.tags,
      });
    }
    this.lastResultOf.set(clientId, "Вы за доской.");
    return { ok: true as const };
  }

  placeClueOnBoard(clientId: string, clueId: string) {
    const loc = this.locationOf.get(clientId);
    if (!loc) return { ok: false as const, error: "Вы нигде" };
    const board = this.boards.get(loc);
    if (!board?.active) return { ok: false as const, error: "Нет доски" };
    this.pruneBoardParticipants(board);
    if (!board.participantIds.has(clientId)) return { ok: false as const, error: "Сначала присоединитесь" };
    const clue = (this.cluesOf.get(clientId) ?? []).find((c) => c.id === clueId);
    if (!clue) return { ok: false as const, error: "Нет улики" };
    if (board.clues.some((c) => c.clueId === clueId)) return { ok: false as const, error: "Уже на доске" };
    const name = this.seats.find((s) => s.clientId === clientId)?.displayName ?? "Игрок";
    board.clues.push({
      clueId: clue.id,
      title: clue.title,
      body: clue.body,
      source: clue.source,
      tags: clue.tags,
      placedByClientId: clientId,
      placedByName: name,
      round: this.round,
    });
    this.revealedClueIds.add(clue.id);
    for (const pid of board.participantIds) {
      this.addClue(pid, clue);
    }
    board.log.unshift({
      id: newId(),
      round: this.round,
      text: `${name} выложил «${clue.title}».`,
    });
    this.lastResultOf.set(clientId, `На доске: ${clue.title}`);
    return { ok: true as const };
  }

  presentDeduction(clientId: string, deductionId: string) {
    const loc = this.locationOf.get(clientId);
    if (!loc) return { ok: false as const, error: "Вы нигде" };
    const board = this.boards.get(loc);
    if (!board?.active) return { ok: false as const, error: "Нет доски" };
    this.pruneBoardParticipants(board);
    if (!board.participantIds.has(clientId)) return { ok: false as const, error: "Сначала присоединитесь" };
    const ded = this.deductions.find((d) => d.id === deductionId);
    if (!ded) return { ok: false as const, error: "Нет вывода" };
    if (ded.locationId && ded.locationId !== loc) return { ok: false as const, error: "Не здесь" };
    if (!gateOpen(ded, this.flags, this.gateCtx(clientId)))
      return { ok: false as const, error: "Условия не выполнены" };
    const onBoard = new Set(board.clues.map((c) => c.clueId));
    if (ded.requiresClueIds?.length && !ded.requiresClueIds.every((id) => onBoard.has(id)))
      return { ok: false as const, error: "Не хватает улик" };
    if (ded.requiresAnyClueIds?.length) {
      const n = ded.requiresAnyClueIds.filter((id) => onBoard.has(id)).length;
      const need = ded.requiresClueCount ?? 1;
      if (n < need) return { ok: false as const, error: "Не хватает улик" };
    }
    const refuted = Boolean(
      ded.refutedByClueIds?.length && ded.refutedByClueIds.some((id) => onBoard.has(id)),
    );
    if (refuted && !ded.refutationResult) {
      return { ok: false as const, error: "Вывод опровергнут уликами на доске" };
    }
    const seat = this.seats.find((s) => s.clientId === clientId);
    const name = seat?.displayName ?? "Игрок";
    this.presentedDeductions.push({
      deductionId: ded.id,
      byClientId: clientId,
      byCharacterId: seat?.characterId ?? null,
      locationId: loc,
      round: this.round,
      title: ded.title,
      byName: name,
    });
    const resultText = refuted ? (ded.refutationResult as string) : ded.result;
    if (refuted) {
      this.applyContentEffects(clientId, ded.refutationEffects);
    } else {
      this.applyContentEffects(clientId, ded);
      if (ded.unlockLocationId) {
        this.flags[`unlock_${ded.unlockLocationId}`] = true;
        this.lockedLocations.delete(ded.unlockLocationId);
      }
    }
    board.log.unshift({
      id: newId(),
      round: this.round,
      text: `${name} предложил вывод «${ded.title}».`,
    });
    const consequenceParts: string[] = [];
    if (!refuted && ded.playerConsequence) consequenceParts.push(ded.playerConsequence);
    if (!refuted && ded.unlockLocationId) {
      const locName = locationName(this.graph, ded.unlockLocationId);
      const route = this.routeHintForUnlock(ded.unlockLocationId);
      consequenceParts.push(
        route
          ? `Открыто место: «${locName}». ${route}`
          : `Открыто место: «${locName}».`,
      );
    }
    if (!refuted && ded.setNpcAttitude) {
      consequenceParts.push("Кто-то из знакомых смотрит на вас иначе — стоит снова заговорить.");
    }
    const consequence = consequenceParts.join(" ");

    for (const pid of board.participantIds) {
      // Only same-location participants receive the conclusion
      if (this.locationOf.get(pid) !== loc) continue;
      const nudge = this.personalGoalNudge(pid, ded);
      const body = [resultText, consequence, nudge].filter(Boolean).join("\n\n");
      this.pushPopup(pid, ded.title, body, this.round);
      this.addMemory(pid, {
        id: `deduction:${ded.id}:${this.round}`,
        title: ded.title,
        body,
        source: name,
      });
      if (!refuted && ded.grantClue) this.addClue(pid, ded.grantClue);
      if (refuted && ded.refutationEffects?.grantClue) this.addClue(pid, ded.refutationEffects.grantClue);
    }
    this.lastResultOf.set(clientId, [resultText, consequence].filter(Boolean).join("\n\n"));
    // truth never shown
    return { ok: true as const };
  }

  /** Drop participants who left the board location — sessions are same-room only. */
  private pruneBoardParticipants(board: BoardSession) {
    for (const pid of [...board.participantIds]) {
      if (this.locationOf.get(pid) !== board.locationId) board.participantIds.delete(pid);
    }
  }

  private resolveUseItem(clientId: string, itemId: string, useOnId: string, targetId?: string) {
    const item = (this.itemsOf.get(clientId) ?? []).find((i) => i.id === itemId);
    if (!item) return { ok: false as const, error: "Нет предмета" };
    const use = item.useOn?.find((u) => u.id === useOnId);
    if (!use) return { ok: false as const, error: "Нельзя так" };
    if (!gateOpen(use, this.flags, this.gateCtx(clientId)))
      return { ok: false as const, error: "Условия не выполнены" };
    const loc = this.locationOf.get(clientId);
    if (use.targetKind === "location" && use.targetId) {
      if (loc !== use.targetId)
        return {
          ok: false as const,
          error: `Действие недоступно: используйте в локации «${locationName(this.graph, use.targetId)}»`,
        };
    }
    if (use.targetKind === "npc" && use.targetId) {
      const here = (this.graph.locations[loc ?? ""]?.npcs ?? []).some((n) => n.id === use.targetId);
      if (!here)
        return {
          ok: false as const,
          error: "Действие недоступно: нужный человек не в этой локации",
        };
    }
    if (this.endingTriggerFlags(use.setFlags).length) {
      return this.beginFinaleProposal(clientId, {
        presenceId: `__item:${itemId}`,
        choiceId: useOnId,
        locationId: loc ?? "",
        label: use.label,
        consequence: use.outcomeBody,
        source: "item",
        itemId,
        useOnId,
      });
    }
    this.applyContentEffects(clientId, {
      setFlags: use.setFlags,
      clearFlags: use.clearFlags,
      addCounters: use.addCounters,
      setCounters: use.setCounters,
      grantClue: use.grantClue,
      grantItem: use.grantItem,
      grantState: use.grantState,
      clearStateId: use.clearStateId,
      setNpcAttitude: use.setNpcAttitude,
      moveNpcTo: use.moveNpcTo,
      unlockLocationId: use.unlockLocationId,
    });
    if (use.consume || item.consumable) {
      this.itemsOf.set(
        clientId,
        (this.itemsOf.get(clientId) ?? []).filter((i) => i.id !== itemId),
      );
    }
    this.pushPopup(
      clientId,
      use.outcomeTitle,
      this.withUnlockRoute(use.outcomeBody, use.unlockLocationId),
      this.round,
    );
    this.addMemory(clientId, {
      id: `use:${itemId}:${useOnId}`,
      title: use.outcomeTitle,
      body: use.outcomeBody,
      source: item.title,
    });
    this.lastResultOf.set(clientId, use.outcomeBody);
    return { ok: true as const };
  }

  private findPresence(presenceId: string) {
    for (const loc of Object.values(this.graph.locations)) {
      const hit = (loc.presences ?? []).find((p) => p.id === presenceId);
      if (hit) return { presence: hit, locationId: loc.id };
    }
    return null;
  }

  private resolveEncounterChoice(clientId: string, presenceId: string, choiceId: string) {
    const pending = this.pendingEncounter.get(clientId);
    if (!pending || pending.presenceId !== presenceId)
      return { ok: false as const, error: "Нет встречи" };
    const locked = pending.choices.find((c) => c.id === choiceId)?.locked;
    if (locked) {
      const hint = pending.choices.find((c) => c.id === choiceId)?.lockHint;
      return { ok: false as const, error: hint || "Этот выбор пока закрыт" };
    }
    const found = this.findPresence(presenceId);
    const presence = found?.presence;
    // Built-in flee when author left no open choices, or player picks __flee.
    if (choiceId === "__flee") {
      this.pendingEncounter.delete(clientId);
      const reply = "Вы осторожно отступаете, не ввязываясь.";
      this.pushPopup(clientId, presence?.title ?? pending.title, reply, this.round);
      this.lastResultOf.set(clientId, reply);
      return { ok: true as const };
    }
    const choice = presence?.choices?.find((c) => c.id === choiceId);
    if (!choice) {
      return {
        ok: false as const,
        error: presence
          ? "Этот выбор больше недоступен"
          : "Встреча устарела — отойдите или обновите сцену",
      };
    }
    const ctx = this.gateCtx(clientId);
    if (!gateOpen(choice, this.flags, ctx)) {
      if (choice.requiresItemId && !ctx.itemIds?.has(choice.requiresItemId))
        return { ok: false as const, error: "Нужен подходящий предмет" };
      if (choice.requiresCharacterId && ctx.characterId !== choice.requiresCharacterId)
        return { ok: false as const, error: "Это действие доступно другой роли" };
      return { ok: false as const, error: "Условия для этого выбора не выполнены" };
    }
    if (choice.requiresItemId) {
      if (!(this.itemsOf.get(clientId) ?? []).some((i) => i.id === choice.requiresItemId))
        return { ok: false as const, error: "Нужен подходящий предмет" };
    }

    if (this.endingTriggerFlags(choice.setFlags).length) {
      this.pendingEncounter.delete(clientId);
      return this.beginFinaleProposal(clientId, {
        presenceId,
        choiceId,
        locationId: found?.locationId ?? this.locationOf.get(clientId) ?? "",
        label: choice.label,
        consequence: choice.reply,
        source: "encounter",
      });
    }

    this.applyContentEffects(clientId, choice);
    if (choice.consumeItem && choice.requiresItemId) {
      this.itemsOf.set(
        clientId,
        (this.itemsOf.get(clientId) ?? []).filter((i) => i.id !== choice.requiresItemId),
      );
    }
    this.pendingEncounter.delete(clientId);
    this.pushPopup(clientId, presence?.title ?? "Встреча", choice.reply, this.round);
    this.addMemory(clientId, {
      id: `enc:${presenceId}:${choiceId}`,
      title: presence?.title ?? "Встреча",
      body: choice.reply,
      source: "Встреча",
    });
    this.lastResultOf.set(clientId, choice.reply);

    // After neutralizing Crane (or pointing next steps), refresh chamber choices for everyone here.
    if (found?.locationId && (choice.setFlags?.includes("crane_neutralized") || choiceId.startsWith("point_"))) {
      this.refreshEncounterForLocation(found.locationId, presenceId);
    }
    return { ok: true as const };
  }


  /** Не объявляет исход. Описывает, чем ночь кончилась, один раз. */
  private narrateEnding() {
    if (this.endings.length > 0) return;
    if (this.projectId !== "cadmon") return;
    if (this.endingSent) return;
    const party = this.players();
    if (!party.length) return;
    if (this.flags.sealed) {
      this.endingSent = true;
      let pulled = false;
      for (const s of party) {
        if (this.locationOf.get(s.clientId) === "booth") {
          this.locationOf.set(s.clientId, "nave");
          pulled = true;
        }
      }
      const body = pulled
        ? "Пробка села без имени. Занавесь осела в кладку, и тех, кто ещё стоял внутри, вынесло на камень нефа. Утром приход снова молится Одели. Чужое спокойствие остаётся в голове, но спрашивать уже некому."
        : "Пробка села без имени. Занавесь осела в голую кладку, кабинки больше нет. Утром приход молится Одели. Чужое спокойствие остаётся в голове, но спрашивать уже некому.";
      for (const s of party) {
        this.pushPopup(s.clientId, "Голая кладка", body, this.round);
        this.addMemory(s.clientId, {
          id: "ending_wall",
          title: "Голая кладка",
          body,
          source: "Ночь",
        });
      }
      return;
    }
    if (party.length < 2) return;
    if (!this.flags.room_real) return;
    if (!party.every((s) => this.locationOf.get(s.clientId) === "booth")) return;
    this.endingSent = true;
    this.flags.kept = true;
    const body =
      "Вы все по одну сторону решётки. Фразу, которую не сказали живому человеку, комната договаривает сама. Выход больше не находится. Утром вы здороваетесь с теми, кого встречали только здесь.";
    for (const s of party) {
      this.pushPopup(s.clientId, "Решётка", body, this.round);
      this.addMemory(s.clientId, {
        id: "ending_grille",
        title: "Решётка",
        body,
        source: "Ночь",
      });
    }
  }

  private resolveAbility(clientId: string, abilityId: string, targetLabel?: string, asNpc = false, targetId?: string) {
    const base = getLoreBase(this.loreBaseId);
    if (!base) return;
    const ab = findAbility(base, abilityId);
    if (!ab) return;
    if (!asNpc) {
      const seat = this.seats.find((s) => s.clientId === clientId);
      if (!seat?.characterId) return;
      const held = this.heldAbilityIds(clientId).includes(abilityId);
      const carried = this.itemAbilityIds(clientId).includes(abilityId);
      if (!held && !carried) return;
    }
    if (ab.mechanics.requiresFlags?.some((f) => !this.flags[f])) return;
    if (ab.mechanics.oncePerGame && this.flags[`ability_used:${abilityId}`]) return;

    for (const fx of ab.mechanics.effects) {
      if (fx.type === "reveal_text") {
        const body = targetLabel ? `${fx.body} Цель: ${targetLabel}.` : fx.body;
        if (fx.scope === "self") {
          this.pushPopup(clientId, fx.title, body, this.round);
          this.lastResultOf.set(clientId, body);
        } else if (fx.scope === "all") {
          for (const s of this.players()) {
            this.pushPopup(s.clientId, fx.title, body, this.round);
          }
        } else if (fx.scope === "same_location") {
          const loc = this.locationOf.get(clientId);
          for (const s of this.players()) {
            if (this.locationOf.get(s.clientId) === loc) {
              this.pushPopup(s.clientId, fx.title, body, this.round);
            }
          }
        }
        this.pushJournal(clientId, ab.nameRu, body);
        this.addMemory(clientId, {
          id: `ab:${abilityId}:${fx.title}`,
          title: fx.title || ab.nameRu,
          body,
          source: "Способность",
        });
      } else if (fx.type === "set_flag") {
        this.flags[fx.flag] = true;
      } else if (fx.type === "grant_clue") {
        this.addClue(clientId, fx.clue);
        this.addMemory(clientId, {
          id: fx.clue.id,
          title: fx.clue.title,
          body: fx.clue.body,
          source: fx.clue.source,
        });
      } else if (fx.type === "unlock_location") {
        this.flags[`unlock_${fx.locationId}`] = true;
      } else if (fx.type === "copy_last_ability") {
        const loc = this.locationOf.get(clientId);
        const src = loc ? this.lastAbilityInLoc.get(loc) : undefined;
        if (src && src !== abilityId) {
          const list = this.borrowed.get(clientId) ?? [];
          list.push({ id: src, until: this.round + Math.max(1, fx.rounds) });
          this.borrowed.set(clientId, list);
          this.pushPopup(clientId, ab.nameRu, `На ход ваша: ${src}.`, this.round);
        } else {
          this.pushPopup(clientId, ab.nameRu, "Рядом ещё никто не применял силу, копировать нечего.", this.round);
        }
      } else if (fx.type === "steal_memory") {
        const fromId = targetId && this.seats.some((s) => s.clientId === targetId)
          ? targetId
          : this.seats.find((s) => s.displayName === targetLabel)?.clientId;
        const from = this.seats.find((s) => s.clientId === fromId);
        const bag = fromId ? this.memoriesOf.get(fromId) ?? [] : [];
        const mem = bag[0];
        if (mem) {
          this.addMemory(clientId, {
            ...mem,
            id: `stolen:${mem.id}:${this.round}`,
            title: `Сон: ${mem.title}`,
            source: from?.displayName ?? "Чужой сон",
          });
          this.memoriesOf.set(fromId!, bag.filter((m) => m.id !== mem.id));
          this.pushPopup(clientId, ab.nameRu, `Вы унесли «${mem.title}». У хозяина её больше нет.`, this.round);
          this.pushPopup(fromId!, "Пробел", `Кто-то унёс воспоминание «${mem.title}».`, this.round);
        } else {
          this.pushPopup(clientId, ab.nameRu, "У цели нет воспоминаний.", this.round);
        }
      } else if (fx.type === "travel") {
        const dest = targetId && this.graph.locations[targetId] ? targetId : undefined;
        if (dest && this.graph.locations[dest] && !this.isLocationLocked(dest)) {
          this.locationOf.set(clientId, dest);
          const name = locationName(this.graph, dest);
          this.pushJournal(clientId, "Шаг сквозь", name);
          this.pushPopup(clientId, ab.nameRu, `Вы в локации: ${name}`, this.round);
          this.firePresences(clientId, dest, "enter");
        } else {
          this.pushPopup(clientId, ab.nameRu, "Туда шаг не открыт.", this.round);
        }
      } else if (fx.type === "borrow_neighbor") {
        const seat = this.seats.find((s) => s.clientId === clientId);
        const ch = seat?.characterId ? this.charById(seat.characterId) : null;
        const neighbor = ch?.lore?.neighborPathwayId;
        if (!neighbor || !base) {
          this.pushPopup(clientId, ab.nameRu, "Соседний путь не выбран. Вживаться не во что.", this.round);
        } else {
          const ids = abilityIdsForSequence(base, neighbor, ch?.lore?.sequenceRank ?? 9);
          const list = this.borrowed.get(clientId) ?? [];
          for (const id of ids) list.push({ id, until: this.round + Math.max(1, fx.rounds) });
          this.borrowed.set(clientId, list);
          this.pushPopup(clientId, ab.nameRu, "На ход соседние силы стали вашими кнопками.", this.round);
        }
      } else if (fx.type === "apply_status") {
        const who = targetId && this.seats.some((s) => s.clientId === targetId) ? targetId : clientId;
        this.addState(who, {
          id: fx.status.id,
          title: fx.status.title,
          body: fx.status.body,
          kind: fx.status.kind ?? "mark",
          blocks: fx.status.blocks,
          untilRound: fx.status.rounds ? this.round + fx.status.rounds : undefined,
        });
        this.pushPopup(who, fx.status.title, fx.status.body, this.round);
      } else if (fx.type === "clear_status") {
        const who = targetId && this.seats.some((s) => s.clientId === targetId) ? targetId : clientId;
        this.clearStatus(who, fx.statusId, fx.kind);
        this.pushPopup(who, ab.nameRu, "Состояние снято.", this.round);
      } else if (fx.type === "bind_oath") {
        const loc = this.locationOf.get(clientId);
        const npcs = loc ? this.graph.locations[loc]?.npcs ?? [] : [];
        for (const n of npcs) this.oathedNpcs.add(n.id);
        this.pushPopup(
          clientId,
          ab.nameRu,
          npcs.length ? "Неписи здесь под клятвой. Правда и ложь в их репликах подсвечены." : "Здесь некого связывать клятвой.",
          this.round,
        );
      } else if (fx.type === "seal_exits") {
        const loc = this.locationOf.get(clientId);
        if (loc) this.sealedExits.set(loc, this.round + Math.max(1, fx.rounds));
        this.pushPopup(clientId, ab.nameRu, "Выходы этой комнаты закрыты приговором.", this.round);
      } else if (fx.type === "open_doors") {
        const loc = this.locationOf.get(clientId);
        const exits = loc ? this.graph.locations[loc]?.exits ?? [] : [];
        for (const e of exits) {
          if (e.requiresFlag) this.flags[e.requiresFlag] = true;
          if (e.requiresAnyFlags) for (const f of e.requiresAnyFlags) this.flags[f] = true;
        }
        if (loc) this.sealedExits.delete(loc);
        this.pushPopup(
          clientId,
          ab.nameRu,
          exits.length ? "Граница поддалась. Закрытые выходы этой комнаты открыты." : "Здесь нечего открывать.",
          this.round,
        );
      } else if (fx.type === "reveal_hidden") {
        this.hiddenSight.set(clientId, fx.rounds ? this.round + fx.rounds : 9999);
        this.pushPopup(clientId, ab.nameRu, "Скрытое в этой комнате на время видно.", this.round);
      } else if (fx.type === "shift_background") {
        const loc = this.locationOf.get(clientId);
        if (loc) this.backgroundShift.set(loc, (this.backgroundShift.get(loc) ?? 0) + 1);
        this.pushPopup(clientId, ab.nameRu, "Комната изменилась.", this.round);
      } else if (fx.type === "clear_flags") {
        for (const f of fx.flags) delete this.flags[f];
        this.pushPopup(clientId, ab.nameRu, "Полоса сбита.", this.round);
      } else if (fx.type === "consume_spark") {
        if (targetId) this.worldClaimed.add(targetId);
        this.pushPopup(clientId, ab.nameRu, "Изъян доведён. Вещь больше не та.", this.round);
      } else if (fx.type === "room_status") {
        const loc = this.locationOf.get(clientId);
        for (const s of this.players()) {
          if (this.locationOf.get(s.clientId) !== loc) continue;
          this.addState(s.clientId, {
            id: fx.status.id,
            title: fx.status.title,
            body: fx.status.body,
            kind: fx.status.kind ?? "mark",
            blocks: fx.status.blocks,
            untilRound: fx.status.rounds ? this.round + fx.status.rounds : undefined,
          });
        }
        this.pushPopup(clientId, ab.nameRu, "Легло на всех, кто здесь.", this.round);
      }
    }
    this.setFlags(ab.mechanics.setsFlags);
    const cd = this.cooldownFor(abilityId);
    if (cd > 0 && ab.kind !== "passive") {
      const map = this.abilityCooldown.get(clientId) ?? new Map();
      map.set(abilityId, this.round + cd);
      this.abilityCooldown.set(clientId, map);
    }
    this.flags[`ability_used:${abilityId}`] = true;
    const used = this.usedAbilities.get(clientId) ?? new Set();
    used.add(abilityId);
    this.usedAbilities.set(clientId, used);
    const locNow = this.locationOf.get(clientId);
    if (locNow && ab.kind !== "reaction") this.lastAbilityInLoc.set(locNow, abilityId);
    if (!asNpc) this.fireReactions(clientId, "ability");
  }

  /** 9 → 1 ход, 8 → 2, …, 4 → 6. */
  private cooldownFor(abilityId: string): number {
    const rank = Number(abilityId.split(".")[1]);
    if (!Number.isFinite(rank) || rank < 4 || rank > 9) return 1;
    return 10 - rank;
  }

  private resolveInspect(clientId: string, targetId: string) {
    const loc = this.locationOf.get(clientId);
    if (!loc) return;
    const seen = this.inspected.get(clientId) ?? new Set();
    const ctx = this.gateCtx(clientId);
    const t = availableInspect(
      this.graph,
      loc,
      this.flags,
      seen,
      this.worldClaimed,
      this.stateIds(clientId),
      this.openAbilities(clientId),
      new Set((this.memoriesOf.get(clientId) ?? []).map((m) => m.id)),
      this.seesHidden(clientId),
      ctx,
    ).find((x) => x.id === targetId);
    if (!t) {
      this.lastResultOf.set(clientId, "Уже не на что смотреть.");
      this.pushPopup(
        clientId,
        "Пусто",
        "Кто-то успел раньше, или это уже закрыто. Ход не потрачен — выберите другое действие.",
        this.round,
      );
      return;
    }
    if (t.audience === "world") this.worldClaimed.add(t.id);
    seen.add(t.id);
    this.inspected.set(clientId, seen);
    this.setFlags(t.setFlags);
    this.clearFlags(t.clearFlags);
    this.applyCounters(t.addCounters, t.setCounters);
    const result = resolveInspectResult(t, this.flags, ctx);
    this.addMemory(clientId, {
      id: t.clue?.id ?? t.id,
      title: t.clue?.title ?? t.label,
      body: result,
      imageUrl: t.image,
      source: t.clue?.source ?? t.label,
    });
    if (t.clue) this.addClue(clientId, t.clue);
    if (t.item) this.addItem(clientId, {
      ...t.item,
      inspectText: t.item.inspectText,
      consumable: t.item.consumable,
      trackHeldRounds: t.item.trackHeldRounds,
      onHeldRounds: t.item.onHeldRounds,
      useOn: t.item.useOn,
    });
    if (t.grantState) this.addState(clientId, {
      ...t.grantState,
      kind: t.grantState.kind ?? "mark",
      blocks: t.grantState.blocks ?? defaultBlocks(t.grantState.kind),
    });
    if (t.clearStateId) this.clearStatus(clientId, t.clearStateId);
    if (t.setNpcAttitude) this.applyContentEffects(clientId, { setNpcAttitude: t.setNpcAttitude });
    this.pushJournal(clientId, t.label, result);
    this.lastResultOf.set(clientId, result);
    this.pushPopup(clientId, t.clue?.title ?? t.label, result, this.round, t.image ?? t.item?.imageUrl);
    this.fireReactions(clientId, "inspect");
  }

  private resolveTalk(clientId: string, npcId: string, optionId: string) {
    const loc = this.locationOf.get(clientId);
    if (!loc) return;
    const ctx = this.gateCtx(clientId);
    const raw = availableNpcs(
      this.graph, loc, this.flags, this.openAbilities(clientId), this.npcRuntime, ctx,
    ).find((n) => n.id === npcId);
    if (!raw) return;
    const key = raw.npcKey || raw.id;
    const attitude = this.npcRuntime.get(key)?.attitude;
    const npc = resolveNpcView(raw, attitude);
    const used = this.talkUsed.get(clientId) ?? new Set();
    const opt = availableTalkOptions(npc, this.flags, used, this.oathedNpcs.has(npcId), ctx).find(
      (o) => o.id === optionId,
    );
    if (!opt) return;
    used.add(`${npc.id}:${opt.id}`);
    this.talkUsed.set(clientId, used);
    this.setFlags(opt.setFlags);
    this.applyContentEffects(clientId, opt);
    this.addMemory(clientId, {
      id: `${npc.id}:${opt.id}`,
      title: `${npc.name}: ${opt.label}`,
      body: opt.reply,
      imageUrl: npc.portraitUrl,
      source: npc.name,
    });
    if (opt.clue) {
      this.addClue(clientId, opt.clue);
      this.addMemory(clientId, {
        id: opt.clue.id,
        title: opt.clue.title,
        body: opt.clue.body,
        source: opt.clue.source,
      });
    }
    this.pushJournal(clientId, `${npc.name}: ${opt.label}`, opt.reply);
    this.lastResultOf.set(clientId, opt.reply);
    this.pushPopup(clientId, npc.name, opt.reply, this.round, npc.portraitUrl, "talk");
    if (opt.usesAbilityId) this.resolveAbility(clientId, opt.usesAbilityId, undefined, true);
    this.fireReactions(clientId, "talk");
  }

  private resolveShare(clientId: string, clueId: string) {
    const clue = (this.cluesOf.get(clientId) ?? []).find((c) => c.id === clueId);
    if (!clue) return;
    const loc = this.locationOf.get(clientId) ?? this.graph.startLocationId;
    const locName = locationName(this.graph, loc);
    const fromName =
      this.seats.find((s) => s.clientId === clientId)?.displayName ?? "Игрок";
    this.shareBoard = [
      {
        id: newId(),
        fromName,
        locationId: loc,
        locationName: locName,
        title: clue.title,
        body: clue.body,
        round: this.round,
      },
      ...this.shareBoard,
    ].slice(0, 12);
    for (const s of this.players()) {
      if (this.locationOf.get(s.clientId) !== loc) continue;
      this.addClue(s.clientId, clue);
      if (s.clientId !== clientId) {
        this.pushJournal(s.clientId, "Поделились", `${fromName}: «${clue.title}»`);
      }
    }
    this.pushJournal(clientId, "На экран", clue.title);
    this.lastResultOf.set(clientId, `Показано в «${locName}»: ${clue.title}`);
    this.lastPublicEvent = `${fromName} → ${locName}: ${clue.title}`;
  }

  private heldAbilityIds(clientId: string): string[] {
    const seat = this.seats.find((s) => s.clientId === clientId);
    const ch = seat?.characterId ? this.charById(seat.characterId) : null;
    const base = getLoreBase(ch?.lore?.baseId || this.loreBaseId);
    const own = ch?.lore
      ? (ch.lore.enabledAbilityIds ??
        (base
          ? abilityIdsForSequence(
              base,
              ch.lore.pathwayId,
              ch.lore.sequenceRank,
              ch.lore.neighborPathwayId,
            )
          : []))
      : [];
    const extra = (this.borrowed.get(clientId) ?? [])
      .filter((b) => b.until >= this.round)
      .map((b) => b.id);
    return [...own, ...extra];
  }

  private firedPresence = new Map<string, Set<string>>();
  private endingSent = false;

  private fireReactions(actorId: string, trigger: "inspect" | "talk" | "enter" | "ability") {
    const loc = this.locationOf.get(actorId);
    if (!loc) return;
    const base = getLoreBase(this.loreBaseId);
    if (!base) return;
    for (const s of this.players()) {
      if (this.locationOf.get(s.clientId) !== loc) continue;
      for (const id of this.heldAbilityIds(s.clientId)) {
        const ab = findAbility(base, id);
        if (!ab || ab.kind !== "reaction" || ab.on !== trigger) continue;
        const cd = this.abilityCooldown.get(s.clientId)?.get(id);
        if (cd != null && cd >= this.round) continue;
        this.resolveAbility(s.clientId, id, undefined, false);
      }
    }
  }

  private firePresences(clientId: string, locationId: string, trigger: "enter" | "round") {
    const list = this.graph.locations[locationId]?.presences ?? [];
    const open = this.openAbilities(clientId);
    const seen = this.firedPresence.get(clientId) ?? new Set();
    const ctx = this.gateCtx(clientId);
    for (const p of list) {
      const trig = p.trigger === "choice" ? "enter" : p.trigger;
      if (trig !== trigger && !(p.trigger === "choice" && trigger === "enter")) continue;
      if (p.trigger === "choice" && trigger !== "enter") continue;
      if (!gateOpen(p, this.flags, ctx)) continue;
      if (p.requiresAbilityId && !open.has(p.requiresAbilityId)) continue;
      if (p.once !== false && seen.has(p.id)) continue;
      if (p.choices?.length || p.trigger === "choice") {
        seen.add(p.id);
        this.setPendingEncounterFromPresence(clientId, p);
        const view = this.pendingEncounter.get(clientId)!;
        this.pushPopup(clientId, p.title, view.body, this.round, undefined, "encounter");
        continue;
      }
      seen.add(p.id);
      this.setFlags(p.setFlags);
      this.applyContentEffects(clientId, p);
      this.pushPopup(clientId, p.title, p.body, this.round);
      this.pushJournal(clientId, p.title, p.body);
      this.addMemory(clientId, {
        id: p.clue?.id ?? p.id,
        title: p.clue?.title ?? p.title,
        body: p.body,
        source: p.clue?.source ?? "Присутствие",
      });
      if (p.clue) this.addClue(clientId, p.clue);
    }
    this.firedPresence.set(clientId, seen);
  }

  private itemAbilityIds(clientId: string): string[] {
    return (this.itemsOf.get(clientId) ?? [])
      .map((i) => i.abilityId)
      .filter((id): id is string => Boolean(id));
  }

  /** Passive powers are open immediately. Active ones open after this player uses them. */
  private openAbilities(clientId: string): Set<string> {
    const base = getLoreBase(this.loreBaseId);
    const used = this.usedAbilities.get(clientId) ?? new Set();
    const open = new Set<string>();
    const ids = [...this.heldAbilityIds(clientId), ...this.itemAbilityIds(clientId)];
    for (const id of ids) {
      const ab = base ? findAbility(base, id) : null;
      if (!ab) continue;
      if ((ab.kind ?? "active") === "passive" || used.has(id)) open.add(id);
    }
    return open;
  }

  private actionsFor(clientId: string): ActionOption[] {
    if (this.phase !== "planning" || this.gameEnded) return [];
    const seat = this.seats.find((s) => s.clientId === clientId);
    if (!seat?.characterId) return [];
    if (this.isEliminated(clientId)) {
      return [{ id: "wait", intent: { type: "wait" }, label: "Ничего не делать" }];
    }
    const loc = this.locationOf.get(clientId);
    if (!loc) return [];
    const ctx = this.gateCtx(clientId);
    const opts: ActionOption[] = [
      { id: "wait", intent: { type: "wait" }, label: "Ничего не делать" },
    ];
    if (this.finaleProposal) {
      const view = this.finaleProposalView(clientId);
      if (view?.canVote) {
        const confirmLabel =
          view.presentNames.length <= 1
            ? "Подтвердить за группу"
            : "Голос · за финал";
        opts.push({
          id: "finale_vote:aye",
          intent: { type: "finale_vote", vote: "aye" },
          label: confirmLabel,
        });
        opts.push({
          id: "finale_vote:nay",
          intent: { type: "finale_vote", vote: "nay" },
          label: "Голос · против",
        });
        opts.push({
          id: "finale_vote:betray",
          intent: { type: "finale_vote", vote: "betray" },
          label: "Голос · предать / личный отказ",
          detail: "Сорвать общий план ради своей цели на Деле.",
        });
      }
      // While a finale vote is open, people elsewhere can still move in.
      if (view && !view.canVote) {
        // fall through to normal move actions below
      } else if (view?.canVote) {
        opts.push({ id: "wait", intent: { type: "wait" }, label: "Ничего не делать" });
        return opts;
      }
    }
    if ((this.statesOf.get(clientId) ?? []).some((s) => s.kind === "wounded" || s.id === "wounded")) {
      opts.push({
        id: "bandage",
        intent: { type: "bandage" },
        label: "Перевязать раны",
        detail: WOUND_CURE_HINT,
      });
    }
    const pending = this.pendingEncounter.get(clientId);
    if (pending && !this.finaleProposal) {
      for (const c of pending.choices) {
        if (c.locked) continue;
        opts.push({
          id: `encounter:${pending.presenceId}:${c.id}`,
          intent: { type: "encounter" as const, presenceId: pending.presenceId, choiceId: c.id },
          label: `Встреча: ${c.label}`,
        });
      }
      // Encounter must be resolved before leaving or taking other round actions
      // (bandage remains available as a free action above).
      return opts;
    }
    for (const e of availableExits(this.graph, loc, this.flags, ctx)) {
      if (this.isLocationLocked(e.to)) continue;
      if (this.lockedExits.has(`${loc}->${e.to}`)) continue;
      const sealedUntil = this.sealedExits.get(loc);
      if (sealedUntil != null && sealedUntil >= this.round) continue;
      opts.push({
        id: `move:${e.to}`,
        intent: { type: "move", toLocationId: e.to },
        label: `Идти: ${e.label}`,
      });
    }

    const open = this.openAbilities(clientId);
    const seen = this.inspected.get(clientId) ?? new Set();
    for (const t of availableInspect(
      this.graph,
      loc,
      this.flags,
      seen,
      this.worldClaimed,
      this.stateIds(clientId),
      open,
      new Set((this.memoriesOf.get(clientId) ?? []).map((m) => m.id)),
      this.seesHidden(clientId),
      ctx,
    )) {
      opts.push({
        id: `inspect:${t.id}`,
        intent: { type: "inspect", targetId: t.id },
        label: `Осмотреть: ${t.label}`,
      });
    }
    const used = this.talkUsed.get(clientId) ?? new Set();
    for (const npc of availableNpcs(this.graph, loc, this.flags, open, this.npcRuntime, ctx)) {
      const key = npc.npcKey || npc.id;
      const view = resolveNpcView(npc, this.npcRuntime.get(key)?.attitude);
      for (const o of availableTalkOptions(view, this.flags, used, this.oathedNpcs.has(npc.id), ctx)) {
        opts.push({
          id: `talk:${npc.id}:${o.id}`,
          intent: { type: "talk", npcId: npc.id, optionId: o.id },
          label: `${view.name}: ${o.label}`,
        });
      }
    }

    const ch = this.charById(seat.characterId);
    if (ch?.lore || (this.borrowed.get(clientId) ?? []).length) {
      const base = getLoreBase(ch?.lore?.baseId || this.loreBaseId);
      const ids = this.heldAbilityIds(clientId);
      const cdMap = this.abilityCooldown.get(clientId) ?? new Map();
      const seenIds = new Set<string>();
      for (const aid of ids) {
        if (seenIds.has(aid)) continue;
        seenIds.add(aid);
        const ab = base ? findAbility(base, aid) : null;
        if (!ab) continue;
        if ((ab.kind ?? "active") !== "active") continue;
        if (ab.mechanics.requiresFlags?.some((f) => !this.flags[f])) continue;
        if (ab.mechanics.oncePerGame && this.flags[`ability_used:${aid}`]) continue;
        const until = cdMap.get(aid);
        const left = until != null && until >= this.round ? until - this.round + 1 : 0;
        opts.push({
          id: `ability:${aid}`,
          intent: { type: "ability", abilityId: aid },
          label: `✧ ${ab.nameRu}`,
          detail: left
            ? `Ещё ${left} ${roundsWord(left)}. ${ab.descriptionRu}`
            : ab.target && ab.target !== "none"
              ? `${ab.descriptionRu} Нужна цель.`
              : ab.descriptionRu,
          needsTarget: left ? undefined : ab.target && ab.target !== "none" ? ab.target : undefined,
          cooldownLeft: left || undefined,
        });
      }
    }

    for (const item of this.itemsOf.get(clientId) ?? []) {
      if (!item.abilityId) continue;
      const base = getLoreBase(this.loreBaseId);
      const ab = base ? findAbility(base, item.abilityId) : null;
      if (!ab || (ab.kind ?? "active") === "passive") continue;
      if (ab.mechanics.oncePerGame && this.flags[`ability_used:${item.abilityId}`]) continue;
      const cdMap = this.abilityCooldown.get(clientId) ?? new Map();
      const until = cdMap.get(item.abilityId);
      const left = until != null && until >= this.round ? until - this.round + 1 : 0;
      opts.push({
        id: `ability:${item.abilityId}`,
        intent: { type: "ability", abilityId: item.abilityId },
        label: `✧ ${ab.nameRu}`,
        detail: left ? `Ещё ${left} ${roundsWord(left)}. ${item.title}` : `${item.title}. ${ab.descriptionRu}`,
        needsTarget: left ? undefined : ab.target && ab.target !== "none" ? ab.target : undefined,
        cooldownLeft: left || undefined,
      });
    }

    for (const item of this.itemsOf.get(clientId) ?? []) {
      for (const other of this.players()) {
        if (other.clientId === clientId) continue;
        if (this.locationOf.get(other.clientId) !== loc) continue;
        opts.push({
          id: `give:${item.id}:${other.clientId}`,
          intent: { type: "give", itemId: item.id, toClientId: other.clientId },
          label: `Отдать: ${item.title}`,
        });
      }
      for (const use of item.useOn ?? []) {
        if (!gateOpen(use, this.flags, ctx)) continue;
        const targetId = use.targetId ?? (use.targetKind === "location" ? loc : undefined);
        if (use.targetKind === "location" && use.targetId && use.targetId !== loc) {
          // Not here — still list with where-to-go, but as wait-style hint via detail only when valid.
          // Show only when player is in the right place to avoid "Хозяину" with no target on screen.
          continue;
        }
        if (use.targetKind === "npc" && use.targetId) {
          const hereNpc = (this.graph.locations[loc]?.npcs ?? []).some((n) => n.id === use.targetId);
          if (!hereNpc) continue;
        }
        const where =
          use.targetKind === "location" && use.targetId
            ? ` · здесь: ${locationName(this.graph, use.targetId)}`
            : use.targetKind === "npc" && use.targetId
              ? " · с тем, кто рядом"
              : "";
        opts.push({
          id: `use_item:${item.id}:${use.id}:${targetId ?? ""}`,
          intent: { type: "use_item", itemId: item.id, useOnId: use.id, targetId },
          label: `${item.title}: ${use.label}${where}`,
        });
      }
      // Hints for uses that need another place — listed under bag UI via item.useOn; engine keeps actions valid-only.
      
    }

    return opts;
  }

  /** Best route hint to a newly unlocked room from start or any player. */
  private routeHintForUnlock(toId: string): string | null {
    const blocked = (id: string) => this.isLocationLocked(id) && id !== toId;
    const ctx = this.worldGateCtx();
    const candidates = [
      this.graph.startLocationId,
      ...this.players().map((s) => this.locationOf.get(s.clientId)).filter(Boolean) as string[],
    ];
    let best: string[] | null = null;
    for (const from of candidates) {
      const path = shortestPath(this.graph, from, toId, this.flags, ctx, blocked);
      if (!path) continue;
      if (!best || path.length < best.length) best = path;
    }
    return formatRouteHint(this.graph, best);
  }

  private withUnlockRoute(body: string, unlockLocationId?: string | null): string {
    if (!unlockLocationId) return body;
    const hint = this.routeHintForUnlock(unlockLocationId);
    if (!hint) return body;
    const base = (body || "").trim();
    return base ? `${base}\n\n${hint}` : hint;
  }

  private personalGoalNudge(clientId: string, ded: DeductionRule): string | undefined {
    const seat = this.seats.find((s) => s.clientId === clientId);
    const ch = seat?.characterId ? this.charById(seat.characterId) : null;
    const obj = ch?.secretObjective;
    if (!obj) return undefined;
    // Soft signal only: whether this conclusion set/cleared a flag that appears in their when-clause.
    // Never says whether the conclusion itself is true or false.
    const when = obj.when as Record<string, unknown> | undefined;
    if (!when) return undefined;
    const flagsSet = new Set([
      ...(ded.setFlags ?? []),
      ...((ded.refutationEffects?.setFlags as string[] | undefined) ?? []),
    ]);
    const flagsCleared = new Set([
      ...(ded.clearFlags ?? []),
      ...((ded.refutationEffects?.clearFlags as string[] | undefined) ?? []),
    ]);
    const related: string[] = [];
    for (const key of ["requiresFlag", "hideIfFlag"] as const) {
      const v = when[key];
      if (typeof v === "string" && (flagsSet.has(v) || flagsCleared.has(v))) related.push(v);
    }
    for (const key of ["requiresAnyFlags", "requiresAllFlags", "hideIfFlags"] as const) {
      const arr = when[key];
      if (Array.isArray(arr)) {
        for (const f of arr) {
          if (typeof f === "string" && (flagsSet.has(f) || flagsCleared.has(f))) related.push(f);
        }
      }
    }
    if (!related.length) {
      const tip = obj.progressHint?.trim();
      return tip
        ? `Личная цель «${obj.title}»: этот вывод пока не сдвигает вашу ставку. ${tip}`
        : `Личная цель «${obj.title}»: этот вывод пока не сдвигает вашу ставку — продолжайте собирать своё.`;
    }
    return `Личная цель «${obj.title}»: дело сдвинулось в вашу сторону — держите курс.`;
  }

  private isLocationLocked(locationId: string): boolean {
    if (this.lockedLocations.has(locationId)) return true;
    const gated = this.timeline.some((t) => t.unlockLocationId === locationId)
      || this.worldEvents.some((t) => t.unlockLocationId === locationId)
      || this.deductions.some((t) => t.unlockLocationId === locationId);
    if (!gated) return false;
    return !this.flags[`unlock_${locationId}`];
  }

  private visibleShares(clientId: string): SharePayload[] {
    const loc = this.locationOf.get(clientId);
    if (!loc) {
      return clientId === this.hostClientId ? this.shareBoard : [];
    }
    return this.shareBoard.filter((s) => s.locationId === loc);
  }

  private partyView(): PartySeatView[] {
    return this.seats.map((s) => {
      const loc = this.locationOf.get(s.clientId);
      const st = (this.statesOf.get(s.clientId) ?? []).find(
        (x) => x.kind === "dead" || x.kind === "unconscious" || x.kind === "wounded" || x.kind === "insane",
      );
      return {
        clientId: s.clientId,
        name: s.displayName,
        locationName: loc ? locationName(this.graph, loc) : null,
        ready: this.intents.has(s.clientId),
        playing: Boolean(s.characterId),
        eliminated: this.isEliminated(s.clientId),
        condition: st?.title ?? null,
        disconnected: this.disconnected.has(s.clientId),
      };
    });
  }

  snapshotFor(clientId: string): TurnSnapshot {
    const seat = this.seats.find((s) => s.clientId === clientId);
    const loc = this.locationOf.get(clientId) ?? null;
    const players = this.players();
    const active = this.activePlayers();
    const hereWith = players
      .filter(
        (s) => s.clientId !== clientId && this.locationOf.get(s.clientId) === loc,
      )
      .map((s) => s.displayName);
    const company = players
      .filter(
        (s) => s.clientId !== clientId && this.locationOf.get(s.clientId) === loc,
      )
      .map((s) => {
        const ch = s.characterId ? this.charById(s.characterId) : null;
        const given = ch?.givenName?.trim();
        const role = ch?.name?.trim();
        return {
          clientId: s.clientId,
          name: given && role ? `${given} · ${role}` : given || role || s.displayName,
          portraitUrl: ch?.portraitUrl,
          appearance: ch?.appearance,
          givenName: ch?.givenName,
        };
      });
    const ctx = this.gateCtx(clientId);
    const hereNpcs = loc
      ? availableNpcs(this.graph, loc, this.flags, this.openAbilities(clientId), this.npcRuntime, ctx).map((n) => {
          const key = n.npcKey || n.id;
          const view = resolveNpcView(n, this.npcRuntime.get(key)?.attitude);
          return {
            id: n.id,
            name: view.name,
            intro: view.intro,
            portraitUrl: view.portraitUrl,
          };
        })
      : [];
    const status: TurnSnapshot["status"] =
      this.phase === "lobby" ? "lobby" : this.gameEnded || this.phase === "ended" ? "ended" : "playing";
    const phase: TurnSnapshot["phase"] =
      this.phase === "lobby" ? "lobby" : this.gameEnded || this.phase === "ended" ? "ended" : "planning";
    return {
      code: this.code,
      projectId: this.projectId,
      projectTitle: this.projectTitle,
      prologue: this.prologue || null,
      isHost: clientId === this.hostClientId,
      status,
      phase,
      round: this.round,
      seats: this.seats.map((s) => ({ ...s })),
      characterOptions: this.characterOptionsFor(clientId),
      myCharacterId: seat?.characterId ?? null,
      takenCharacterIds: this.seats
        .map((s) => s.characterId)
        .filter(Boolean) as string[],
      myLocationId: loc,
      myLocationName: loc ? locationName(this.graph, loc) : null,
      myLocationDescription: loc
        ? (this.graph.locations[loc]?.description ?? null)
        : null,
      myLocationImage: loc ? this.roomImage(loc) : null,
      myScene: this.sceneFor(clientId, loc),
      hereNpcs,
      hereWith,
      company,
      availableActions: this.actionsFor(clientId),
      myIntent: this.intents.get(clientId) ?? null,
      intentsReady: [...this.intents.keys()].filter((id) =>
        active.some((p) => p.clientId === id),
      ).length,
      intentsNeeded: active.length,
      waitingPlayers:
        status === "playing"
          ? active
              .filter((s) => !this.intents.has(s.clientId))
              .map((s) => {
                const ch = s.characterId ? this.charById(s.characterId) : null;
                const at = this.locationOf.get(s.clientId);
                return {
                  clientId: s.clientId,
                  name: ch?.givenName || s.displayName,
                  locationName: at ? locationName(this.graph, at) : null,
                };
              })
          : [],
      myClues: this.cluesOf.get(clientId) ?? [],
      myJournal: this.journalOf.get(clientId) ?? [],
      myMemories: this.memoriesOf.get(clientId) ?? [],
      myItems: this.itemsOf.get(clientId) ?? [],
      myStates: this.statesOf.get(clientId) ?? [],
      shareBoard: this.visibleShares(clientId),
      myPopups: (() => {
        const list = [...(this.popupsOf.get(clientId) ?? [])];
        list.sort((a, b) => Number(b.kind === "ending") - Number(a.kind === "ending"));
        return list;
      })(),
      lastResult: this.lastResultOf.get(clientId) ?? null,
      lastPublicEvent: this.lastPublicEvent,
      travelTo: Object.entries(this.graph.locations)
        .filter(([id]) => !this.isLocationLocked(id))
        .map(([id, loc]) => ({ id, name: loc.name || id })),
      locationMap: this.locationMapFor(clientId),
      party: clientId === this.hostClientId ? this.partyView() : undefined,
      ending: this.endingByClient.get(clientId) ?? null,
      pendingEncounter:
        this.gameEnded || this.endingByClient.has(clientId)
          ? null
          : this.pendingEncounter.get(clientId) ?? null,
      finaleProposal:
        this.gameEnded || this.endingByClient.has(clientId)
          ? null
          : this.finaleProposalView(clientId),
      eliminated: this.isEliminated(clientId),
      canSkip: clientId === this.hostClientId,
      deductionBoard: this.deductionBoardFor(clientId),
      hostBoards: clientId === this.hostClientId ? this.hostBoardsView() : undefined,
      caseHowEnds:
        this.phase === "lobby"
          ? undefined
          : "Дело закрывается, когда группа предложит решающий вывод на Доске или истечёт срок на шкале раундов — у каждой роли своя личная цель.",
    };
  }

  private characterOptionsFor(clientId: string): CharacterOption[] {
    const all = this.characterOptions();
    if (this.phase === "lobby") {
      // Lobby: public pick card only — no personal goal / full briefing.
      return all.map((c) => ({
        ...c,
        briefing: undefined,
        personalGoal: undefined,
      }));
    }
    const mine = this.seats.find((s) => s.clientId === clientId)?.characterId;
    return all.map((c) => {
      if (c.id !== mine) {
        return { ...c, blurb: "", briefing: undefined, personalGoal: undefined, abilities: [] };
      }
      if (!c.personalGoal) return c;
      const ch = this.charById(c.id);
      const hint = this.resolveProgressHint(clientId, ch?.secretObjective, c.id);
      return {
        ...c,
        personalGoal: { ...c.personalGoal, progressHint: hint ?? c.personalGoal.progressHint },
      };
    });
  }

  /** Latest matching progressive Case hint (vague early → concrete after finds). */
  private resolveProgressHint(
    clientId: string,
    obj: SecretObjective | undefined,
    characterId: string,
  ): string | undefined {
    const pack =
      this.projectId === "clear-air" ? clearAirCaseHints(characterId) : null;
    const early = pack?.progressHint ?? obj?.progressHint;
    const stages = pack?.progressHints ?? obj?.progressHints;
    if (!stages?.length) return early;
    let best = early;
    for (const stage of stages) {
      if (this.progressStageOpen(clientId, stage)) best = stage.text;
    }
    return best;
  }

  private progressStageOpen(clientId: string, stage: ProgressHintStage): boolean {
    if (stage.minRound != null && this.round < stage.minRound) return false;
    if (stage.requiresFinaleOpen) {
      const finale =
        this.flags.finale_window_open ||
        this.flags.unlock_und_resonator_chamber ||
        this.flags.mid_pressure ||
        this.locationOf.get(clientId) === "und_resonator_chamber";
      if (!finale) return false;
    }
    if (stage.requiresAllFlags?.length && !stage.requiresAllFlags.every((f) => this.flags[f])) {
      return false;
    }
    if (stage.requiresAnyFlags?.length && !stage.requiresAnyFlags.some((f) => this.flags[f])) {
      return false;
    }
    if (stage.requiresVisitedAny?.length) {
      const vis = this.visitedOf.get(clientId) ?? new Set();
      const here = this.locationOf.get(clientId);
      if (here) vis.add(here);
      if (!stage.requiresVisitedAny.some((id) => vis.has(id))) return false;
    }
    if (stage.requiresItemId) {
      if (!(this.itemsOf.get(clientId) ?? []).some((i) => i.id === stage.requiresItemId)) return false;
    }
    if (stage.requiresClueId) {
      if (!(this.cluesOf.get(clientId) ?? []).some((c) => c.id === stage.requiresClueId)) return false;
    }
    return true;
  }

  private locationMapFor(clientId: string): MapLocationView[] {
    const visited = this.visitedOf.get(clientId) ?? new Set();
    const cur = this.locationOf.get(clientId);
    const ctx = this.worldGateCtx();
    const adjacent = new Set(
      cur
        ? availableExits(this.graph, cur, this.flags, ctx)
            .filter((e) => !this.isLocationLocked(e.to))
            .map((e) => e.to)
        : [],
    );
    return Object.values(this.graph.locations).map((loc) => {
      const locked = this.isLocationLocked(loc.id);
      let routeHint: string | null | undefined;
      if (!locked && cur && loc.id !== cur && !adjacent.has(loc.id)) {
        const path = shortestPath(
          this.graph,
          cur,
          loc.id,
          this.flags,
          ctx,
          (id) => this.isLocationLocked(id),
        );
        routeHint = formatRouteHint(this.graph, path);
      }
      return {
        id: loc.id,
        name: loc.name,
        district: loc.district,
        mapX: loc.mapX,
        mapY: loc.mapY,
        visited: visited.has(loc.id),
        current: loc.id === cur,
        locked,
        routeHint,
      };
    });
  }

  private deductionBoardFor(clientId: string): DeductionBoardView | null {
    if (this.phase === "lobby") return null;
    const loc = this.locationOf.get(clientId);
    if (!loc) return null;
    const board = this.boards.get(loc);
    const onBoard = new Set((board?.clues ?? []).map((c) => c.clueId));
    const myClues = this.cluesOf.get(clientId) ?? [];
    const ctx = this.gateCtx(clientId);
    const myClueIds = new Set(myClues.map((c) => c.id));
    const deductions = this.deductions
      .filter((d) => !d.locationId || d.locationId === loc)
      .map((d) => {
        const presented = this.presentedDeductions.find(
          (p) => p.deductionId === d.id && p.locationId === loc,
        );
        const relatedIds = [
          ...(d.requiresClueIds ?? []),
          ...(d.requiresAnyClueIds ?? []),
          ...(d.refutedByClueIds ?? []),
        ];
        const revealed =
          Boolean(presented) ||
          relatedIds.length === 0 ||
          relatedIds.some((id) => myClueIds.has(id) || onBoard.has(id));
        let available = gateOpen(d, this.flags, ctx);
        let progress: { have: number; need: number } | undefined;
        let progressHint: string | undefined;
        if (d.requiresClueIds?.length) {
          const have = d.requiresClueIds.filter((id) => onBoard.has(id)).length;
          const need = d.requiresClueIds.length;
          progress = { have, need };
          if (have < need) {
            available = false;
            progressHint = `улик на доске: ${have} из ${need}`;
          }
        }
        if (d.requiresAnyClueIds?.length) {
          const have = d.requiresAnyClueIds.filter((id) => onBoard.has(id)).length;
          const need = d.requiresClueCount ?? 1;
          progress = { have: Math.min(have, need), need };
          if (have < need) {
            available = false;
            progressHint = `улик нужного рода: ${have} из ${need}`;
          }
        }
        if (d.progressHint) {
          progressHint = progressHint
            ? `${progressHint}. ${d.progressHint}`
            : d.progressHint;
        }
        if (!gateOpen(d, this.flags, ctx)) {
          available = false;
          progressHint = progressHint
            ? `${progressHint}; также нужны другие условия (событие или место)`
            : "Нужны другие условия (событие, раунд или место)";
        }
        const refuted = Boolean(
          d.refutedByClueIds?.length && d.refutedByClueIds.some((id) => onBoard.has(id)),
        );
        if (refuted && !d.refutationResult) available = false;
        return {
          id: d.id,
          title: revealed ? d.title : "Гипотеза (нужна связанная улика)",
          available: Boolean(board?.active && available && revealed),
          refuted: refuted || undefined,
          presented: Boolean(presented),
          presentedByName: presented?.byName,
          presentedByCharacterId: presented?.byCharacterId ?? null,
          progress: revealed ? progress : undefined,
          progressHint: board?.active && revealed ? progressHint : undefined,
          revealed,
        };
      });
    return {
      locationId: loc,
      locationName: locationName(this.graph, loc),
      active: Boolean(board?.active),
      participantNames: [...(board?.participantIds ?? [])].map(
        (id) => this.seats.find((s) => s.clientId === id)?.displayName ?? id,
      ),
      myCluesToPlace: myClues.filter((c) => !onBoard.has(c.id)),
      boardClues: (board?.clues ?? []).map((c) => ({
        clueId: c.clueId,
        title: c.title,
        body: c.body,
        source: c.source,
        tags: c.tags,
        placedByName: c.placedByName,
        placedByClientId: c.placedByClientId,
        round: c.round,
      })),
      deductions,
      log: board?.log ?? [],
      isParticipant: Boolean(board?.participantIds.has(clientId)),
    };
  }

  private hostBoardsView(): HostBoardView[] {
    const out: HostBoardView[] = [];
    for (const board of this.boards.values()) {
      if (!board.active) continue;
      out.push({
        locationId: board.locationId,
        locationName: locationName(this.graph, board.locationId),
        participantNames: [...board.participantIds].map(
          (id) => this.seats.find((s) => s.clientId === id)?.displayName ?? id,
        ),
        boardClues: board.clues.map((c) => ({
          clueId: c.clueId,
          title: c.title,
          body: c.body,
          source: c.source,
          tags: c.tags,
          placedByName: c.placedByName,
          placedByClientId: c.placedByClientId,
          round: c.round,
        })),
        presented: this.presentedDeductions
          .filter((p) => p.locationId === board.locationId)
          .map((p) => ({
            deductionId: p.deductionId,
            title: p.title,
            byName: p.byName,
            round: p.round,
          })),
        log: board.log,
      });
    }
    return out;
  }

  private roomImage(loc: string): string | null {
    const room = this.graph.locations[loc];
    const shift = this.backgroundShift.get(loc) ?? 0;
    const list = room?.backgrounds ?? [];
    if (shift > 0 && list.length > 1) return list[shift % list.length]?.url ?? null;
    return pickLocationImage(room, this.flags, this.round);
  }

  private sceneFor(clientId: string, loc: string | null): SceneHotspot[] {
    if (!loc || this.phase === "lobby") return [];
    const pins = this.graph.locations[loc]?.scene ?? [];
    const seen = this.inspected.get(clientId) ?? new Set<string>();
    const open = this.openAbilities(clientId);
    const ctx = this.gateCtx(clientId);
    const openInspect = new Set(
      availableInspect(
        this.graph,
        loc,
        this.flags,
        seen,
        this.worldClaimed,
        this.stateIds(clientId),
        open,
        new Set((this.memoriesOf.get(clientId) ?? []).map((m) => m.id)),
        this.seesHidden(clientId),
        ctx,
      ).map((t) => t.id),
    );
    const openNpcs = new Set(
      availableNpcs(this.graph, loc, this.flags, open, this.npcRuntime, ctx).map((n) => n.id),
    );
    const used = this.talkUsed.get(clientId) ?? new Set<string>();
    const hotspots: SceneHotspot[] = [];
    for (const pin of pins) {
      if (!gateOpen(pin, this.flags, ctx)) continue;
      let framing = pin.framing;
      let url = pin.url;
      for (const v of pin.variants ?? []) {
        if (gateOpen(v, this.flags, ctx)) {
          if (v.framing) framing = { ...framing, ...v.framing };
          if (v.url) url = v.url;
          break;
        }
      }
      const linkId = pin.linkNodeId;
      const presenceHit = linkId
        ? (this.graph.locations[loc]?.presences ?? []).find((p) => p.id === linkId)
        : undefined;
      const presenceOk = Boolean(presenceHit) && gateOpen(presenceHit!, this.flags, ctx);
      const inspectId =
        pin.interaction === "inspect" && !presenceHit ? pin.linkNodeId : undefined;
      const npcId = pin.interaction === "talk" ? pin.linkNodeId : undefined;
      const presenceId = presenceHit && presenceOk ? presenceHit.id : undefined;
      if (inspectId && !openInspect.has(inspectId)) continue;
      if (npcId && !openNpcs.has(npcId)) continue;
      if (presenceHit && !presenceId && !inspectId && !npcId) continue;
      const raw = npcId
        ? availableNpcs(this.graph, loc, this.flags, open, this.npcRuntime, ctx).find((n) => n.id === npcId)
        : undefined;
      const npc = raw
        ? resolveNpcView(raw, this.npcRuntime.get(raw.npcKey || raw.id)?.attitude)
        : undefined;
      const inspectTarget =
        inspectId != null
          ? (this.graph.locations[loc]?.inspect ?? []).find((x) => x.id === inspectId)
          : undefined;
      hotspots.push({
        id: pin.id,
        label: pin.label ?? presenceHit?.title ?? "",
        image: url ?? npc?.portraitUrl,
        x: pin.x,
        y: pin.y,
        w: pin.w,
        h: pin.h,
        kind: npcId ? "npc" : "inspect",
        inspectId,
        npcId,
        presenceId,
        contested: inspectTarget?.audience === "world",
        intro: npc?.intro ?? presenceHit?.body,
        talkOptions: npc
          ? availableTalkOptions(npc, this.flags, used, this.oathedNpcs.has(npc.id), ctx).map((o) => ({
              id: o.id,
              label: o.label,
              veracity: this.oathedNpcs.has(npc.id) ? o.veracity : undefined,
            }))
          : undefined,
        pathway: npc?.pathwayLabel,
        framing,
      });
    }
    return hotspots.sort((a, b) => (a.framing?.zIndex ?? 0) - (b.framing?.zIndex ?? 0));
  }

  exportState(): EngineState {
    return {
      phase: this.phase,
      round: this.round,
      seats: this.seats.map((s) => ({ ...s })),
      flags: { ...this.flags },
      locationOf: [...this.locationOf.entries()],
      cluesOf: [...this.cluesOf.entries()],
      journalOf: [...this.journalOf.entries()],
      memoriesOf: [...this.memoriesOf.entries()],
      itemsOf: [...this.itemsOf.entries()],
      statesOf: [...this.statesOf.entries()],
      worldClaimed: [...this.worldClaimed],
      inspected: [...this.inspected.entries()].map(([id, set]) => [id, [...set]]),
      talkUsed: [...this.talkUsed.entries()].map(([id, set]) => [id, [...set]]),
      intents: [...this.intents.entries()],
      lastResultOf: [...this.lastResultOf.entries()],
      shareBoard: this.shareBoard,
      popupsOf: [...this.popupsOf.entries()],
      abilityCooldown: [...this.abilityCooldown.entries()].map(([id, map]) => [
        id,
        [...map.entries()],
      ]),
      lastPublicEvent: this.lastPublicEvent,
      firedTimelineRounds: [...this.firedTimelineRounds],
      lastAbilityInLoc: [...this.lastAbilityInLoc.entries()],
      borrowed: [...this.borrowed.entries()],
      oathedNpcs: [...this.oathedNpcs],
      sealedExits: [...this.sealedExits.entries()],
      hiddenSight: [...this.hiddenSight.entries()],
      backgroundShift: [...this.backgroundShift.entries()],
      usedAbilities: [...this.usedAbilities.entries()].map(([id, set]) => [id, [...set]]),
      firedPresence: [...this.firedPresence.entries()].map(([id, set]) => [id, [...set]]),
      endingSent: this.endingSent,
      counters: { ...this.counters },
      npcRuntime: serializeNpcRuntime(this.npcRuntime),
      lockedExits: [...this.lockedExits],
      lockedLocations: [...this.lockedLocations],
      firedWorldEventIds: [...this.firedWorldEventIds],
      endingIds: [...this.endingIds],
      endingByClient: [...this.endingByClient.entries()],
      pendingEncounter: [...this.pendingEncounter.entries()],
      visitedOf: [...this.visitedOf.entries()].map(([id, set]) => [id, [...set]]),
      disconnected: [...this.disconnected],
      skipped: [...this.skipped],
      gameEnded: this.gameEnded,
      boards: [...this.boards.entries()].map(([id, b]) => [
        id,
        {
          locationId: b.locationId,
          active: b.active,
          participantIds: [...b.participantIds],
          clues: b.clues,
          log: b.log,
        },
      ]),
      presentedDeductions: this.presentedDeductions,
      revealedClueIds: [...this.revealedClueIds],
    };
  }

  importState(state: EngineState) {
    this.phase = state.phase === "ended" ? "ended" : state.phase === "planning" ? "planning" : "lobby";
    this.round = state.round || 0;
    this.seats = state.seats?.length
      ? state.seats.map((s) => ({ ...s }))
      : this.seats;
    this.flags = { ...(state.flags ?? {}) };
    this.locationOf = new Map(state.locationOf ?? []);
    this.cluesOf = new Map(state.cluesOf ?? []);
    this.journalOf = new Map(state.journalOf ?? []);
    this.memoriesOf = new Map(state.memoriesOf ?? []);
    this.itemsOf = new Map(state.itemsOf ?? []);
    this.statesOf = new Map(state.statesOf ?? []);
    this.worldClaimed = new Set(state.worldClaimed ?? []);
    this.inspected = new Map(
      (state.inspected ?? []).map(([id, ids]) => [id, new Set(ids)]),
    );
    this.talkUsed = new Map(
      (state.talkUsed ?? []).map(([id, ids]) => [id, new Set(ids)]),
    );
    this.intents = new Map(state.intents ?? []);
    this.lastResultOf = new Map(state.lastResultOf ?? []);
    this.shareBoard = state.shareBoard ?? [];
    this.popupsOf = new Map(state.popupsOf ?? []);
    this.abilityCooldown = new Map(
      (state.abilityCooldown ?? []).map(([id, pairs]) => [id, new Map(pairs)]),
    );
    this.lastPublicEvent = state.lastPublicEvent ?? null;
    this.firedTimelineRounds = new Set(state.firedTimelineRounds ?? []);
    this.lastAbilityInLoc = new Map(state.lastAbilityInLoc ?? []);
    this.borrowed = new Map(state.borrowed ?? []);
    this.oathedNpcs = new Set(state.oathedNpcs ?? []);
    this.sealedExits = new Map(state.sealedExits ?? []);
    this.hiddenSight = new Map(state.hiddenSight ?? []);
    this.backgroundShift = new Map(state.backgroundShift ?? []);
    this.usedAbilities = new Map(
      (state.usedAbilities ?? []).map(([id, ids]) => [id, new Set(ids)]),
    );
    this.firedPresence = new Map(
      (state.firedPresence ?? []).map(([id, ids]) => [id, new Set(ids)]),
    );
    this.endingSent = Boolean(state.endingSent);
    this.counters = { ...(state.counters ?? this.initialCounters) };
    this.npcRuntime = restoreNpcRuntime(state.npcRuntime, this.graph);
    this.lockedExits = new Set(state.lockedExits ?? []);
    this.lockedLocations = new Set(state.lockedLocations ?? []);
    this.firedWorldEventIds = new Set(state.firedWorldEventIds ?? []);
    this.endingIds = [...(state.endingIds ?? [])];
    this.endingByClient = new Map(state.endingByClient ?? []);
    this.pendingEncounter = new Map(state.pendingEncounter ?? []);
    this.visitedOf = new Map(
      (state.visitedOf ?? []).map(([id, ids]) => [id, new Set(ids)]),
    );
    this.disconnected = new Set(state.disconnected ?? []);
    this.skipped = new Set(state.skipped ?? []);
    this.gameEnded = Boolean(state.gameEnded);
    if (state.gameEnded) this.phase = "ended";
    this.boards = new Map(
      (state.boards ?? []).map(([id, b]) => [
        id,
        {
          locationId: b.locationId,
          active: b.active,
          participantIds: new Set(b.participantIds),
          clues: b.clues,
          log: b.log,
        },
      ]),
    );
    this.presentedDeductions = state.presentedDeductions ?? [];
    this.revealedClueIds = new Set(state.revealedClueIds ?? []);
  }
}

export type EngineState = {
  phase: "lobby" | "planning" | "ended";
  round: number;
  seats: Seat[];
  flags: Record<string, boolean>;
  locationOf: [string, string][];
  cluesOf: [string, Clue[]][];
  journalOf: [string, JournalEntry[]][];
  memoriesOf?: [string, Memory[]][];
  itemsOf?: [string, InventoryItem[]][];
  statesOf?: [string, ActorState[]][];
  worldClaimed?: string[];
  inspected: [string, string[]][];
  talkUsed: [string, string[]][];
  intents: [string, ActionIntent][];
  lastResultOf: [string, string][];
  shareBoard: SharePayload[];
  popupsOf: [string, PopupNotice[]][];
  abilityCooldown: [string, [string, number][]][];
  lastPublicEvent: string | null;
  firedTimelineRounds: number[];
  lastAbilityInLoc?: [string, string][];
  borrowed?: [string, { id: string; until: number }[]][];
  oathedNpcs?: string[];
  sealedExits?: [string, number][];
  hiddenSight?: [string, number][];
  backgroundShift?: [string, number][];
  usedAbilities?: [string, string[]][];
  firedPresence?: [string, string[]][];
  endingSent?: boolean;
  counters?: Record<string, number>;
  npcRuntime?: [string, RuntimeNpcState][];
  lockedExits?: string[];
  lockedLocations?: string[];
  firedWorldEventIds?: string[];
  endingIds?: string[];
  endingByClient?: [string, EndingView][];
  pendingEncounter?: [string, EncounterView][];
  visitedOf?: [string, string[]][];
  disconnected?: string[];
  skipped?: string[];
  gameEnded?: boolean;
  boards?: [string, {
    locationId: string;
    active: boolean;
    participantIds: string[];
    clues: BoardPlacedClue[];
    log: { id: string; round: number; text: string }[];
  }][];
  presentedDeductions?: PresentedDeduction[];
  revealedClueIds?: string[];
};
