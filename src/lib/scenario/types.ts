/** Canonical scenario document edited in Studio and played by TurnEngine. */

import type {
  ContentEffects,
  DeductionRule,
  EncounterChoice,
  EndingRule,
  GrantClueSpec,
  GrantItemSpec,
  GrantStateSpec,
  SceneFraming,
  SecretObjective,
  WorldEventRule,
} from "./effects";

export type {
  ContentEffects,
  DeductionRule,
  EncounterChoice,
  EndingRule,
  EndingPerPlayer,
  EndingWhen,
  GrantClueSpec,
  GrantItemSpec,
  GrantStateSpec,
  ItemUseOn,
  SceneFraming,
  SecretObjective,
  WorldEventRule,
  ConditionGate,
  CounterCompare,
} from "./effects";

export type NodeKind =
  | "start"
  | "location"
  | "event"
  | "branch"
  | "timeline"
  | "npc"
  | "inspect"
  | "item"
  | "presence";

export type EventScope = "actor" | "same_location" | "all";

export type ScenarioPort = {
  id: string;
  label: string;
  dir: "in" | "out";
  kind?: "move" | "flow" | "data";
};

export type SceneBackground = {
  id: string;
  name: string;
  url: string;
  assetId?: string;
  /** Shown when this flag is set. Empty on the first, default background. */
  requiresFlag?: string;
  /** Shown from this round on, if the flag also matches. */
  atRound?: number;
};

export type SceneObject = {
  id: string;
  kind: "image" | "text" | "hotspot" | "npc" | "sound";
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
  text?: string;
  assetId?: string;
  url?: string;
  linkNodeId?: string;
  interaction?: "none" | "inspect" | "talk";
  /** x/y/w/h are percentages of the scene, not pixels. */
  percent?: boolean;
  /** Постановка зафиксирована: не двигается и не меняет размер, пока не снимут. */
  locked?: boolean;
  framing?: SceneFraming;
  variants?: {
    requiresFlag?: string;
    requiresAnyFlags?: string[];
    requiresAllFlags?: string[];
    hideIfFlag?: string;
    hideIfFlags?: string[];
    requiresCharacterId?: string;
    url?: string;
    framing?: SceneFraming;
  }[];
  requiresFlag?: string;
  requiresAnyFlags?: string[];
  requiresAllFlags?: string[];
  hideIfFlag?: string;
  hideIfFlags?: string[];
  requiresCharacterId?: string;
  requiresPathwayId?: string;
  requiresItemId?: string;
  requiresCounters?: { id: string; gte?: number; lte?: number; eq?: number }[];
  minRound?: number;
  maxRound?: number;
};

export type TimelineMarker = {
  id: string;
  /** Round to fire. Omit (or set whenReady) for condition-only world events. */
  atRound?: number;
  /** Fire when round equals the value of this counter (movable deadline). */
  atRoundFromCounter?: string;
  title: string;
  body: string;
  scope: EventScope;
  scopeLocationId?: string;
  setFlags?: string[];
  clearFlags?: string[];
  addCounters?: { id: string; by: number }[];
  setCounters?: { id: string; value: number }[];
  grantClue?: GrantClueSpec;
  grantItem?: GrantItemSpec;
  grantState?: GrantStateSpec;
  unlockLocationId?: string;
  lockLocationId?: string;
  moveNpcTo?: { npcId: string; locationId: string | null };
  setNpcVisible?: { npcId: string; visible: boolean };
  setNpcDead?: { npcId: string; dead?: boolean };
  setNpcAttitude?: { npcId: string; attitude: string };
  movePlayerTo?: string;
  takeItemId?: string;
  requiresAbilityId?: string;
  requiresAbilityUsed?: string;
  requiresFlag?: string;
  requiresAnyFlags?: string[];
  requiresAllFlags?: string[];
  hideIfFlag?: string;
  hideIfFlags?: string[];
  requiresCounters?: { id: string; gte?: number; lte?: number; eq?: number }[];
  requiresItemId?: string;
  requiresCharacterId?: string;
  minRound?: number;
  maxRound?: number;
  /** Fire when gates match (not only at atRound). */
  whenReady?: boolean;
  once?: boolean;
};

export type ScenarioTalkOption = ContentEffects & {
  id: string;
  label: string;
  reply: string;
  once?: boolean;
  setFlags?: string[];
  clearFlags?: string[];
  requiresFlag?: string;
  requiresAnyFlags?: string[];
  requiresAllFlags?: string[];
  hideIfFlag?: string;
  hideIfFlags?: string[];
  requiresCounters?: { id: string; gte?: number; lte?: number; eq?: number }[];
  requiresItemId?: string;
  requiresCharacterId?: string;
  requiresPathwayId?: string;
  grantClue?: GrantClueSpec;
  /** Реплика исполняет способность неписи: ставит её флаги и открывает связанное. */
  usesAbilityId?: string;
  /** Правда или ложь. Под клятвой ложь не предлагается. Пусто — не помечено. */
  veracity?: "truth" | "lie";
};

export type ScenarioNodeData = {
  title: string;
  locationId?: string;
  background?: string;
  backgroundAssetId?: string;
  /** Ordered. The first is the default; later ones replace it when their condition matches. */
  backgrounds?: SceneBackground[];
  description?: string;
  sceneObjects?: SceneObject[];
  /** District/zone for player map grouping. */
  district?: string;
  mapX?: number;
  mapY?: number;
  body?: string;
  scope?: EventScope;
  scopeLocationId?: string;
  setFlags?: string[];
  clearFlags?: string[];
  addCounters?: { id: string; by: number }[];
  setCounters?: { id: string; value: number }[];
  grantClue?: GrantClueSpec;
  unlockLocationId?: string;
  lockLocationId?: string;
  atRound?: number;
  whenReady?: boolean;
  flag?: string;
  inspectLabel?: string;
  inspectResult?: string;
  /** Gated result variants; first match wins, else inspectResult. */
  inspectResultVariants?: {
    result: string;
    requiresFlag?: string;
    requiresAnyFlags?: string[];
    requiresAllFlags?: string[];
    hideIfFlag?: string;
    requiresCharacterId?: string;
    requiresPathwayId?: string;
    requiresItemId?: string;
  }[];
  imageUrl?: string;
  grantItem?: GrantItemSpec;
  grantState?: GrantStateSpec;
  clearStateId?: string;
  requiresState?: string;
  once?: boolean;
  /** each — у каждого игрока своё; world — один забирает на всех. */
  audience?: "each" | "world";
  npcName?: string;
  npcIntro?: string;
  /** Stable key for NPC movement without duplicate nodes. Defaults to node id. */
  npcKey?: string;
  defaultAttitude?: string;
  attitudes?: Record<
    string,
    {
      intro?: string;
      portraitUrl?: string;
      talkOptions?: ScenarioTalkOption[];
    }
  >;
  /** Если задан, компилятор берёт эти реплики вместо одной «Поговорить». */
  talkOptions?: ScenarioTalkOption[];
  portraitUrl?: string;
  portraitAssetId?: string;
  soundUrl?: string;
  soundAssetId?: string;
  requiresAbilityId?: string;
  requiresAbilityUsed?: string;
  requiresFlag?: string;
  requiresAnyFlags?: string[];
  requiresAllFlags?: string[];
  hideIfFlag?: string;
  hideIfFlags?: string[];
  requiresCounters?: { id: string; gte?: number; lte?: number; eq?: number }[];
  requiresItemId?: string;
  requiresCharacterId?: string;
  requiresPathwayId?: string;
  requiresSequenceMax?: number;
  requiresSequenceMin?: number;
  minRound?: number;
  maxRound?: number;
  /** Путь и зелье неписи. Игрокам не показывается, пока не включён showPathway. */
  lore?: ScenarioCharacter["lore"];
  showPathway?: boolean;
  /** Присутствие: enter — при входе, round — в начале хода, choice — выбор игрока. */
  trigger?: "enter" | "round" | "choice";
  encounterChoices?: EncounterChoice[];
  entityId?: string;
  movable?: boolean;
  takeItemId?: string;
  moveNpcTo?: { npcId: string; locationId: string | null };
  setNpcVisible?: { npcId: string; visible: boolean };
  setNpcDead?: { npcId: string; dead?: boolean };
  setNpcAttitude?: { npcId: string; attitude: string };
  movePlayerTo?: string;
  revealToOthers?: { title: string; body: string; scope?: "same_location" | "all" };
};

export type ScenarioNode = {
  id: string;
  kind: NodeKind;
  x: number;
  y: number;
  data: ScenarioNodeData;
  ports: ScenarioPort[];
};

export type ScenarioEdge = {
  id: string;
  from: string;
  fromPort: string;
  to: string;
  toPort: string;
  label?: string;
  requiresFlag?: string;
  requiresAnyFlags?: string[];
  requiresAllFlags?: string[];
  hideIfFlag?: string;
  hideIfFlags?: string[];
  requiresCounters?: { id: string; gte?: number; lte?: number; eq?: number }[];
  requiresItemId?: string;
  requiresCharacterId?: string;
  minRound?: number;
  maxRound?: number;
};

export type ScenarioManifest = {
  id: string;
  title: string;
  subtitle?: string;
  blurb: string;
  /**
   * Shared atmospheric prologue shown on the host screen at game start
   * (no mechanics, no spoilers). Clear-air: 150–250 words.
   */
  prologue?: string;
  coverImage?: string;
  playersMin: number;
  playersMax: number;
  status: "draft" | "playable";
  version: string;
  updatedAt: string;
};

/** Playable role defined in Studio → Characters tab. */
export type ScenarioCharacter = {
  id: string;
  /** Роль за столом: Следователь, Провидец. */
  name: string;
  /** Личное имя. Если пусто, на карточке игрока стоит прочерк. */
  givenName?: string;
  blurb: string;
  /** Полный брифинг на старте: кто вы, как оказались здесь, что делать. Если пусто — берётся blurb. */
  briefing?: string;
  /** Как выглядит. Показывается рядом стоящим по клику на портрет. */
  appearance?: string;
  portraitUrl?: string;
  portraitAssetId?: string;
  /** Силуэт, если портрета нет. */
  gender?: "male" | "female";
  /** Где этот персонаж начинает. Пусто — общая стартовая локация. */
  startLocationId?: string;
  /** Личное, ещё до улик. В начале дела кладётся в воспоминания. */
  memories?: { id: string; title: string; body: string; source?: string }[];
  /** Secret personal objective evaluated at finale as a private outcome. */
  secretObjective?: SecretObjective;
  lore?: {
    baseId: string;
    pathwayId: string;
    sequenceRank: 9 | 8 | 7 | 6 | 5 | 4;
    /** Один соседний путь. Его способности добавляются, свои не пропадают. */
    neighborPathwayId?: string;
    enabledAbilityIds?: string[];
  };
};

export type ScenarioDocument = {
  version: 1;
  manifest: ScenarioManifest;
  nodes: ScenarioNode[];
  edges: ScenarioEdge[];
  initialFlags?: string[];
  initialCounters?: Record<string, number>;
  assetIds?: string[];
  timeline?: TimelineMarker[];
  /** Condition-driven world events (also accept whenReady timeline markers). */
  worldEvents?: WorldEventRule[];
  /** Data-driven endings. Cadmon keeps hard-coded narrateEnding when this is empty. */
  endings?: EndingRule[];
  /** Joint deduction conclusions available on location boards. */
  deductions?: DeductionRule[];
  /** Active lore pack id (e.g. "lotm") */
  loreBaseId?: string;
  /** Roles available at the table */
  characters?: ScenarioCharacter[];
};

export const NODE_META: Record<
  NodeKind,
  { label: string; color: string; fill: string; defaultPorts: ScenarioPort[] }
> = {
  start: {
    label: "Старт",
    color: "#8bc49a",
    fill: "#1a2e22",
    defaultPorts: [{ id: "out", label: "старт →", dir: "out", kind: "move" }],
  },
  location: {
    label: "Локация",
    color: "#c4a574",
    fill: "#2a2218",
    defaultPorts: [
      { id: "in", label: "вход", dir: "in", kind: "move" },
      { id: "out", label: "выход", dir: "out", kind: "move" },
      { id: "events", label: "события", dir: "out", kind: "flow" },
    ],
  },
  event: {
    label: "Событие",
    color: "#c77a9a",
    fill: "#2a1822",
    defaultPorts: [
      { id: "in", label: "вход", dir: "in", kind: "flow" },
      { id: "out", label: "далее", dir: "out", kind: "flow" },
    ],
  },
  branch: {
    label: "Ветка",
    color: "#d4a574",
    fill: "#2a2418",
    defaultPorts: [
      { id: "in", label: "вход", dir: "in", kind: "flow" },
      { id: "yes", label: "да", dir: "out", kind: "flow" },
      { id: "no", label: "нет", dir: "out", kind: "flow" },
    ],
  },
  timeline: {
    label: "Ход N",
    color: "#7aa2c7",
    fill: "#18222a",
    defaultPorts: [{ id: "out", label: "в раунде →", dir: "out", kind: "flow" }],
  },
  npc: {
    label: "NPC",
    color: "#8bc4b0",
    fill: "#182a24",
    defaultPorts: [
      { id: "in", label: "в локации", dir: "in", kind: "flow" },
      { id: "out", label: "реплика", dir: "out", kind: "flow" },
    ],
  },
  inspect: {
    label: "Осмотр",
    color: "#9a8bc4",
    fill: "#22182a",
    defaultPorts: [
      { id: "in", label: "в локации", dir: "in", kind: "flow" },
      { id: "out", label: "результат", dir: "out", kind: "flow" },
    ],
  },
  item: {
    label: "Предмет",
    color: "#c4a574",
    fill: "#2a2218",
    defaultPorts: [
      { id: "in", label: "в локации", dir: "in", kind: "flow" },
      { id: "out", label: "взят", dir: "out", kind: "flow" },
    ],
  },
  presence: {
    label: "Присутствие",
    color: "#7a6a55",
    fill: "#1c1814",
    defaultPorts: [
      { id: "in", label: "в локации", dir: "in", kind: "flow" },
      { id: "out", label: "след", dir: "out", kind: "flow" },
    ],
  },
};

export function createNode(kind: NodeKind, x: number, y: number): ScenarioNode {
  const meta = NODE_META[kind];
  const id = `${kind}_${Math.random().toString(36).slice(2, 8)}`;
  return {
    id,
    kind,
    x,
    y,
    data: {
      title: meta.label,
      locationId: kind === "location" ? id : undefined,
      scope: kind === "event" ? "actor" : undefined,
      atRound: kind === "timeline" ? 1 : undefined,
      once: kind === "inspect" ? true : undefined,
      sceneObjects: kind === "location" ? [] : undefined,
    },
    ports: meta.defaultPorts.map((p) => ({ ...p })),
  };
}

export function createCharacter(name = "Новый персонаж"): ScenarioCharacter {
  return {
    id: `char_${Math.random().toString(36).slice(2, 9)}`,
    name,
    blurb: "",
  };
}

export function emptyScenario(title = "Новый сценарий"): ScenarioDocument {
  const id = `sc_${Math.random().toString(36).slice(2, 9)}`;
  const start = createNode("start", 80, 200);
  start.data.title = "Старт";
  const loc = createNode("location", 320, 180);
  loc.data.title = "Первая комната";
  loc.data.locationId = "room_1";
  loc.data.description = "Опишите место…";
  loc.data.sceneObjects = [];
  return {
    version: 1,
    manifest: {
      id,
      title,
      blurb: "Черновик из мастерской",
      playersMin: 1,
      playersMax: 4,
      status: "draft",
      version: "0.1.0",
      updatedAt: new Date().toISOString(),
    },
    nodes: [start, loc],
    edges: [
      {
        id: `e_${start.id}_${loc.id}`,
        from: start.id,
        fromPort: "out",
        to: loc.id,
        toPort: "in",
        label: "начало",
      },
    ],
    assetIds: [],
    loreBaseId: undefined,
    characters: [
      createCharacter("Следователь"),
      createCharacter("Напарник"),
    ],
    timeline: [
      {
        id: `tm_${Math.random().toString(36).slice(2, 8)}`,
        atRound: 5,
        title: "Пример на 5-й ход",
        body: "Замените текст или удалите маркер.",
        scope: "all",
      },
    ],
  };
}
