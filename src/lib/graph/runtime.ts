import type {
  GateContext,
  GraphDocument,
  GraphInspectable,
  GraphNpc,
  GraphTalkOption,
} from "./types";
import { gateOpen } from "./types";

export function locationName(graph: GraphDocument, id: string): string {
  return graph.locations[id]?.name ?? id;
}

export type RuntimeNpcState = {
  locationId: string | null;
  visible: boolean;
  dead: boolean;
  missing: boolean;
  attitude: string;
  state: Record<string, string>;
};

function ctxFlags(flags: Record<string, boolean>, ctx?: Omit<GateContext, "flags">): GateContext {
  return { flags, ...ctx };
}

export function availableExits(
  graph: GraphDocument,
  locationId: string,
  flags: Record<string, boolean>,
  ctx?: Omit<GateContext, "flags">,
) {
  const loc = graph.locations[locationId];
  if (!loc) return [];
  return loc.exits
    .filter((e) => gateOpen(e, flags, ctx))
    .map((e) => ({ to: e.to, label: e.label ?? locationName(graph, e.to) }));
}

export function availableInspect(
  graph: GraphDocument,
  locationId: string,
  flags: Record<string, boolean>,
  seen: Set<string>,
  worldClaimed?: Set<string>,
  stateIds?: Set<string>,
  openAbilities?: Set<string>,
  heldMemoryIds?: Set<string>,
  seesHidden = false,
  ctx?: Omit<GateContext, "flags" | "stateIds">,
): GraphInspectable[] {
  const loc = graph.locations[locationId];
  if (!loc) return [];
  const full = ctxFlags(flags, { ...ctx, stateIds });
  return loc.inspect.filter((t) => {
    if (!seesHidden && !gateOpen(t, flags, full)) return false;
    if (!seesHidden && t.requiresAbilityId && !openAbilities?.has(t.requiresAbilityId)) return false;
    if (t.requiresState && !stateIds?.has(t.requiresState)) return false;
    if (worldClaimed?.has(t.id)) return false;
    const memoryId = t.clue?.id ?? t.id;
    if (heldMemoryIds?.has(memoryId)) return false;
    if (t.once !== false && t.audience !== "world" && seen.has(t.id) && !t.clue) return false;
    return true;
  });
}

export function resolveInspectResult(
  t: GraphInspectable,
  flags: Record<string, boolean>,
  ctx?: Omit<GateContext, "flags">,
): string {
  for (const v of t.resultVariants ?? []) {
    if (gateOpen(v, flags, ctx)) return v.result;
  }
  return t.result;
}

export function availableNpcs(
  graph: GraphDocument,
  locationId: string,
  flags: Record<string, boolean>,
  openAbilities?: Set<string>,
  npcRuntime?: Map<string, RuntimeNpcState>,
  ctx?: Omit<GateContext, "flags">,
): GraphNpc[] {
  const loc = graph.locations[locationId];
  if (!loc?.npcs) return [];

  // Prefer runtime placement: gather all NPCs whose runtime location is here.
  const allNpcs: GraphNpc[] = [];
  if (npcRuntime) {
    for (const room of Object.values(graph.locations)) {
      for (const n of room.npcs ?? []) {
        const key = n.npcKey || n.id;
        const rt = npcRuntime.get(key) ?? npcRuntime.get(n.id);
        if (!rt) {
          if (room.id === locationId) allNpcs.push(n);
          continue;
        }
        if (rt.dead || rt.missing || !rt.visible) continue;
        if (rt.locationId === locationId) allNpcs.push(n);
      }
    }
    // Dedupe by npcKey
    const seen = new Set<string>();
    const unique: GraphNpc[] = [];
    for (const n of allNpcs) {
      const key = n.npcKey || n.id;
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(n);
    }
    return unique.filter((n) => {
      if (!gateOpen(n, flags, ctx)) return false;
      if (n.requiresAbilityId && !openAbilities?.has(n.requiresAbilityId)) return false;
      return true;
    });
  }

  return loc.npcs.filter((n) => {
    if (!gateOpen(n, flags, ctx)) return false;
    if (n.requiresAbilityId && !openAbilities?.has(n.requiresAbilityId)) return false;
    return true;
  });
}

export function resolveNpcView(
  npc: GraphNpc,
  attitude: string | undefined,
): GraphNpc {
  const key = attitude || npc.defaultAttitude;
  if (!key || !npc.attitudes?.[key]) return npc;
  const att = npc.attitudes[key];
  return {
    ...npc,
    intro: att.intro ?? npc.intro,
    portraitUrl: att.portraitUrl ?? npc.portraitUrl,
    options: att.options?.length ? att.options : npc.options,
  };
}

export function availableTalkOptions(
  npc: GraphNpc,
  flags: Record<string, boolean>,
  used: Set<string>,
  underOath = false,
  ctx?: Omit<GateContext, "flags">,
): GraphTalkOption[] {
  void underOath;
  return npc.options.filter((o) => {
    if (!gateOpen(o, flags, ctx)) return false;
    if (o.once && used.has(`${npc.id}:${o.id}`)) return false;
    return true;
  });
}

export function availablePresences(
  graph: GraphDocument,
  locationId: string,
  flags: Record<string, boolean>,
  ctx?: Omit<GateContext, "flags">,
) {
  const loc = graph.locations[locationId];
  if (!loc?.presences) return [];
  return loc.presences.filter((p) => gateOpen(p, flags, ctx));
}
