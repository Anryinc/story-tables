import type { GraphDocument } from "@/lib/graph/types";
import type { RuntimeNpcState } from "@/lib/graph/runtime";

/** Seed runtime NPC state from compiled graph (home locations). */
export function seedNpcRuntime(graph: GraphDocument): Map<string, RuntimeNpcState> {
  const map = new Map<string, RuntimeNpcState>();
  for (const loc of Object.values(graph.locations)) {
    for (const n of loc.npcs ?? []) {
      const key = n.npcKey || n.id;
      if (map.has(key)) continue;
      map.set(key, {
        locationId: n.homeLocationId || loc.id,
        visible: true,
        dead: false,
        missing: false,
        attitude: n.defaultAttitude || "",
        state: {},
      });
    }
  }
  return map;
}

export function serializeNpcRuntime(map: Map<string, RuntimeNpcState>): [string, RuntimeNpcState][] {
  return [...map.entries()];
}

export function restoreNpcRuntime(
  entries: [string, RuntimeNpcState][] | undefined,
  graph: GraphDocument,
): Map<string, RuntimeNpcState> {
  if (!entries?.length) return seedNpcRuntime(graph);
  return new Map(entries);
}
