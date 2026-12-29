/** Compile Studio ScenarioDocument → playable GraphDocument + timeline rules. */

import type {
  GraphDocument,
  GraphLocation,
  GraphNpc,
  GraphInspectable,
  GraphTalkOption,
  GraphPresence,
  GraphScenePin,
  Clue,
} from "@/lib/graph/types";
import type {
  DeductionRule,
  EndingRule,
  ScenarioCharacter,
  ScenarioDocument,
  ScenarioNode,
  ScenarioTalkOption,
  WorldEventRule,
} from "./types";

export type TimelineRule = {
  id?: string;
  atRound?: number;
  atRoundFromCounter?: string;
  whenReady?: boolean;
  once?: boolean;
  title: string;
  body: string;
  scope: "actor" | "same_location" | "all";
  scopeLocationId?: string;
  setFlags?: string[];
  clearFlags?: string[];
  addCounters?: { id: string; by: number }[];
  setCounters?: { id: string; value: number }[];
  grantClue?: Clue;
  grantItem?: GraphInspectable["item"];
  grantState?: GraphInspectable["grantState"];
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
};

export type CompiledScenario = {
  graph: GraphDocument;
  timeline: TimelineRule[];
  worldEvents: WorldEventRule[];
  endings: EndingRule[];
  deductions: DeductionRule[];
  title: string;
  projectId: string;
  characters: ScenarioCharacter[];
  loreBaseId?: string;
  playersMax: number;
  playersMin: number;
  initialFlags: string[];
  initialCounters: Record<string, number>;
  manifest?: ScenarioDocument["manifest"];
};

function locIdOf(n: ScenarioNode): string {
  return n.data.locationId || n.id;
}

function clueOf(c?: { id: string; title: string; body: string; source: string; imageUrl?: string; tags?: string[] }): Clue | undefined {
  if (!c) return undefined;
  return { id: c.id, title: c.title, body: c.body, source: c.source, imageUrl: c.imageUrl, tags: c.tags };
}

function mapTalk(o: ScenarioTalkOption): GraphTalkOption {
  return {
    id: o.id,
    label: o.label || "Поговорить",
    reply: o.reply || "…",
    once: o.once !== false,
    setFlags: o.setFlags,
    clearFlags: o.clearFlags,
    addCounters: o.addCounters,
    setCounters: o.setCounters,
    clue: clueOf(o.grantClue),
    grantClue: o.grantClue,
    grantItem: o.grantItem,
    takeItemId: o.takeItemId,
    grantState: o.grantState,
    clearStateId: o.clearStateId,
    unlockLocationId: o.unlockLocationId,
    lockLocationId: o.lockLocationId,
    lockExit: o.lockExit,
    unlockExit: o.unlockExit,
    moveNpcTo: o.moveNpcTo,
    setNpcVisible: o.setNpcVisible,
    setNpcDead: o.setNpcDead,
    setNpcMissing: o.setNpcMissing,
    setNpcAttitude: o.setNpcAttitude,
    setNpcState: o.setNpcState,
    movePlayerTo: o.movePlayerTo,
    revealToOthers: o.revealToOthers,
    usesAbilityId: o.usesAbilityId,
    veracity: o.veracity,
    requiresFlag: o.requiresFlag,
    requiresAnyFlags: o.requiresAnyFlags,
    requiresAllFlags: o.requiresAllFlags,
    hideIfFlag: o.hideIfFlag,
    hideIfFlags: o.hideIfFlags,
    requiresCounters: o.requiresCounters,
    requiresItemId: o.requiresItemId,
    requiresCharacterId: o.requiresCharacterId,
    requiresPathwayId: o.requiresPathwayId,
  };
}

function gateFrom(data: ScenarioNode["data"] | ScenarioDocument["edges"][number]) {
  return {
    requiresFlag: data.requiresFlag,
    requiresAnyFlags: data.requiresAnyFlags,
    requiresAllFlags: "requiresAllFlags" in data ? data.requiresAllFlags : undefined,
    hideIfFlag: data.hideIfFlag,
    hideIfFlags: "hideIfFlags" in data ? data.hideIfFlags : undefined,
    requiresCounters: "requiresCounters" in data ? data.requiresCounters : undefined,
    requiresItemId: "requiresItemId" in data ? data.requiresItemId : undefined,
    requiresCharacterId: "requiresCharacterId" in data ? data.requiresCharacterId : undefined,
    requiresPathwayId: "requiresPathwayId" in data ? data.requiresPathwayId : undefined,
    requiresSequenceMax: "requiresSequenceMax" in data ? data.requiresSequenceMax : undefined,
    requiresSequenceMin: "requiresSequenceMin" in data ? data.requiresSequenceMin : undefined,
    minRound: "minRound" in data ? data.minRound : undefined,
    maxRound: "maxRound" in data ? data.maxRound : undefined,
  };
}

export function compileScenario(doc: ScenarioDocument): CompiledScenario {
  const byId = Object.fromEntries(doc.nodes.map((n) => [n.id, n]));
  const locations: Record<string, GraphLocation> = {};

  for (const n of doc.nodes) {
    if (n.kind !== "location") continue;
    const id = locIdOf(n);
    locations[id] = {
      id,
      name: n.data.title || id,
      image: n.data.background,
      backgrounds: (n.data.backgrounds ?? []).map((b) => ({
        url: b.url,
        requiresFlag: b.requiresFlag,
        atRound: b.atRound,
      })),
      description: n.data.description,
      district: n.data.district,
      mapX: n.data.mapX,
      mapY: n.data.mapY,
      exits: [],
      inspect: [],
      npcs: [],
      scene: (n.data.sceneObjects ?? [])
        .filter((o) => o.percent)
        .map(
          (o): GraphScenePin => ({
            id: o.id,
            label: o.label,
            url: o.url,
            x: o.x,
            y: o.y,
            w: o.w,
            h: o.h,
            linkNodeId: o.linkNodeId,
            interaction: o.interaction,
            framing: o.framing,
            variants: o.variants,
            requiresFlag: o.requiresFlag,
            requiresAnyFlags: o.requiresAnyFlags,
            requiresAllFlags: o.requiresAllFlags,
            hideIfFlag: o.hideIfFlag,
            hideIfFlags: o.hideIfFlags,
            requiresCharacterId: o.requiresCharacterId,
            requiresPathwayId: o.requiresPathwayId,
            requiresItemId: o.requiresItemId,
            requiresCounters: o.requiresCounters,
            minRound: o.minRound,
            maxRound: o.maxRound,
          }),
        ),
    };
  }

  for (const e of doc.edges) {
    const a = byId[e.from];
    const b = byId[e.to];
    if (!a || !b) continue;
    if (a.kind === "location" && b.kind === "location") {
      const from = locIdOf(a);
      const to = locIdOf(b);
      if (locations[from] && locations[to]) {
        locations[from].exits.push({
          to,
          label: e.label || b.data.title || to,
          ...gateFrom(e),
        });
      }
    }
  }

  for (const e of doc.edges) {
    const a = byId[e.from];
    const b = byId[e.to];
    if (!a || !b) continue;

    const pair: [ScenarioNode, ScenarioNode][] = [];
    if (a.kind === "location" && (b.kind === "inspect" || b.kind === "item" || b.kind === "npc" || b.kind === "presence"))
      pair.push([a, b]);
    if (b.kind === "location" && (a.kind === "inspect" || a.kind === "item" || a.kind === "npc" || a.kind === "presence"))
      pair.push([b, a]);

    for (const [locNode, child] of pair) {
      const lid = locIdOf(locNode);
      const loc = locations[lid];
      if (!loc) continue;

      if (child.kind === "inspect" || child.kind === "item") {
        const item: GraphInspectable = {
          id: child.id,
          label: child.data.inspectLabel || child.data.title || (child.kind === "item" ? "Предмет" : "Осмотр"),
          result: child.data.inspectResult || child.data.body || "…",
          resultVariants: child.data.inspectResultVariants?.map((v) => ({
            result: v.result,
            requiresFlag: v.requiresFlag,
            requiresAnyFlags: v.requiresAnyFlags,
            requiresAllFlags: v.requiresAllFlags,
            hideIfFlag: v.hideIfFlag,
            requiresCharacterId: v.requiresCharacterId,
            requiresPathwayId: v.requiresPathwayId,
            requiresItemId: v.requiresItemId,
          })),
          once: child.kind === "item" ? true : child.data.once !== false,
          audience: child.kind === "item" ? "world" : child.data.audience === "world" ? "world" : "each",
          setFlags: child.data.setFlags,
          clearFlags: child.data.clearFlags,
          addCounters: child.data.addCounters,
          setCounters: child.data.setCounters,
          clue: clueOf(child.data.grantClue),
          image: child.data.imageUrl,
          item: child.kind === "item"
            ? (child.data.grantItem ?? {
                id: child.id,
                title: child.data.title || "Предмет",
                body: child.data.inspectResult || child.data.body || "",
                imageUrl: child.data.imageUrl,
              })
            : child.data.grantItem,
          grantState: child.data.grantState,
          clearStateId: child.data.clearStateId,
          setNpcAttitude: child.data.setNpcAttitude,
          requiresState: child.data.requiresState,
          requiresAbilityId: child.data.requiresAbilityId,
          ...gateFrom(child.data),
        };
        if (!loc.inspect.some((x) => x.id === item.id)) loc.inspect.push(item);
      }

      if (child.kind === "npc") {
        const authored = child.data.talkOptions ?? [];
        const attitudes: GraphNpc["attitudes"] = {};
        for (const [key, att] of Object.entries(child.data.attitudes ?? {})) {
          attitudes[key] = {
            intro: att.intro,
            portraitUrl: att.portraitUrl,
            options: att.talkOptions?.map(mapTalk),
          };
        }
        const npc: GraphNpc = {
          id: child.id,
          npcKey: child.data.npcKey || child.id,
          homeLocationId: lid,
          name: child.data.npcName || child.data.title || "NPC",
          intro: child.data.npcIntro || child.data.description,
          portraitUrl: child.data.portraitUrl,
          requiresAbilityId: child.data.requiresAbilityId,
          ...gateFrom(child.data),
          pathwayLabel: child.data.showPathway && child.data.lore
            ? `C${child.data.lore.sequenceRank}`
            : undefined,
          defaultAttitude: child.data.defaultAttitude,
          attitudes: Object.keys(attitudes).length ? attitudes : undefined,
          options:
            authored.length > 0
              ? authored.map(mapTalk)
              : [
                  {
                    id: "talk",
                    label: "Поговорить",
                    reply: child.data.body || child.data.npcIntro || "…",
                    once: false,
                    setFlags: child.data.setFlags,
                    clue: clueOf(child.data.grantClue),
                  },
                ],
        };
        if (!loc.npcs!.some((x) => x.id === npc.id)) loc.npcs!.push(npc);
      }

      if (child.kind === "presence") {
        loc.presences = loc.presences ?? [];
        if (!loc.presences.some((x) => x.id === child.id)) {
          const presence: GraphPresence = {
            id: child.id,
            title: child.data.title || "Присутствие",
            body: child.data.body || child.data.description || "…",
            trigger:
              child.data.trigger === "round"
                ? "round"
                : child.data.trigger === "choice"
                  ? "choice"
                  : "enter",
            once: child.data.once !== false,
            requiresAbilityId: child.data.requiresAbilityId,
            setFlags: child.data.setFlags,
            clearFlags: child.data.clearFlags,
            addCounters: child.data.addCounters,
            setCounters: child.data.setCounters,
            clue: clueOf(child.data.grantClue),
            grantState: child.data.grantState,
            takeItemId: child.data.takeItemId,
            moveNpcTo: child.data.moveNpcTo,
            setNpcVisible: child.data.setNpcVisible,
            setNpcDead: child.data.setNpcDead,
            setNpcAttitude: child.data.setNpcAttitude,
            movePlayerTo: child.data.movePlayerTo,
            revealToOthers: child.data.revealToOthers,
            choices: child.data.encounterChoices,
            entityId: child.data.entityId,
            movable: child.data.movable,
            ...gateFrom(child.data),
          };
          loc.presences.push(presence);
        }
      }
    }
  }

  let startLocationId = Object.keys(locations)[0] ?? "room_1";
  const startNode = doc.nodes.find((n) => n.kind === "start");
  if (startNode) {
    const edge = doc.edges.find((e) => e.from === startNode.id);
    const target = edge ? byId[edge.to] : null;
    if (target?.kind === "location") startLocationId = locIdOf(target);
  }

  if (Object.keys(locations).length === 0) {
    locations.room_1 = {
      id: "room_1",
      name: "Пустая комната",
      exits: [],
      inspect: [],
      npcs: [],
    };
    startLocationId = "room_1";
  }

  const timeline: TimelineRule[] = [];

  for (const m of doc.timeline ?? []) {
    timeline.push({
      id: m.id,
      atRound: m.atRound,
      atRoundFromCounter: m.atRoundFromCounter,
      whenReady: m.whenReady,
      once: m.once,
      title: m.title,
      body: m.body,
      scope: m.scope,
      scopeLocationId: m.scopeLocationId,
      setFlags: m.setFlags,
      clearFlags: m.clearFlags,
      addCounters: m.addCounters,
      setCounters: m.setCounters,
      grantClue: clueOf(m.grantClue),
      grantItem: m.grantItem,
      grantState: m.grantState,
      unlockLocationId: m.unlockLocationId,
      lockLocationId: m.lockLocationId,
      moveNpcTo: m.moveNpcTo,
      setNpcVisible: m.setNpcVisible,
      setNpcDead: m.setNpcDead,
      setNpcAttitude: m.setNpcAttitude,
      movePlayerTo: m.movePlayerTo,
      takeItemId: m.takeItemId,
      requiresAbilityId: m.requiresAbilityId,
      requiresAbilityUsed: m.requiresAbilityUsed,
      requiresFlag: m.requiresFlag,
      requiresAnyFlags: m.requiresAnyFlags,
      requiresAllFlags: m.requiresAllFlags,
      hideIfFlag: m.hideIfFlag,
      hideIfFlags: m.hideIfFlags,
      requiresCounters: m.requiresCounters,
      requiresItemId: m.requiresItemId,
      requiresCharacterId: m.requiresCharacterId,
      minRound: m.minRound,
      maxRound: m.maxRound,
    });
  }

  for (const n of doc.nodes) {
    if (n.kind !== "timeline") continue;
    const atRound = n.data.atRound ?? 1;
    const outs = doc.edges.filter((e) => e.from === n.id);
    if (outs.length === 0) {
      timeline.push({
        id: n.id,
        atRound,
        whenReady: n.data.whenReady,
        title: n.data.title || `Ход ${atRound}`,
        body: n.data.body || n.data.description || "",
        scope: n.data.scope ?? "all",
        scopeLocationId: n.data.scopeLocationId,
        setFlags: n.data.setFlags,
        clearFlags: n.data.clearFlags,
        addCounters: n.data.addCounters,
        setCounters: n.data.setCounters,
        grantClue: clueOf(n.data.grantClue),
        grantItem: n.data.grantItem,
        grantState: n.data.grantState,
        unlockLocationId: n.data.unlockLocationId,
        lockLocationId: n.data.lockLocationId,
        requiresAbilityId: n.data.requiresAbilityId,
        requiresAbilityUsed: n.data.requiresAbilityUsed,
        ...gateFrom(n.data),
      });
      continue;
    }
    for (const e of outs) {
      const ev = byId[e.to];
      if (!ev) continue;
      timeline.push({
        id: `${n.id}:${ev.id}`,
        atRound,
        whenReady: ev.data.whenReady ?? n.data.whenReady,
        title: ev.data.title || n.data.title || `Ход ${atRound}`,
        body: ev.data.body || ev.data.description || "",
        scope: ev.data.scope ?? n.data.scope ?? "all",
        scopeLocationId: ev.data.scopeLocationId ?? n.data.scopeLocationId,
        setFlags: ev.data.setFlags ?? n.data.setFlags,
        clearFlags: ev.data.clearFlags ?? n.data.clearFlags,
        addCounters: ev.data.addCounters ?? n.data.addCounters,
        setCounters: ev.data.setCounters ?? n.data.setCounters,
        grantClue: clueOf(ev.data.grantClue ?? n.data.grantClue),
        grantItem: ev.data.grantItem ?? n.data.grantItem,
        grantState: ev.data.grantState ?? n.data.grantState,
        unlockLocationId: ev.data.unlockLocationId ?? n.data.unlockLocationId,
        lockLocationId: ev.data.lockLocationId ?? n.data.lockLocationId,
        requiresAbilityId: ev.data.requiresAbilityId ?? n.data.requiresAbilityId,
        requiresAbilityUsed: ev.data.requiresAbilityUsed ?? n.data.requiresAbilityUsed,
        ...gateFrom({ ...n.data, ...ev.data }),
      });
    }
  }

  const characters = doc.characters ?? [];
  const worldEvents: WorldEventRule[] = [...(doc.worldEvents ?? [])];

  // Promote whenReady timeline markers without atRound into world events as well
  // (engine also reads them from timeline with whenReady).
  for (const t of timeline) {
    if (t.whenReady && t.atRound == null && t.id) {
      worldEvents.push({
        id: t.id,
        title: t.title,
        body: t.body,
        once: t.once !== false,
        whenReady: true,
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
      });
    }
  }

  return {
    projectId: doc.manifest.id,
    title: doc.manifest.title,
    graph: { version: 1, startLocationId, locations },
    timeline,
    worldEvents,
    endings: doc.endings ?? [],
    deductions: doc.deductions ?? [],
    characters,
    loreBaseId: doc.loreBaseId,
    playersMax: doc.manifest.playersMax || Math.max(4, characters.length),
    playersMin: doc.manifest.playersMin || 1,
    initialFlags: doc.initialFlags ?? [],
    initialCounters: doc.initialCounters ?? {},
    manifest: doc.manifest,
  };
}
