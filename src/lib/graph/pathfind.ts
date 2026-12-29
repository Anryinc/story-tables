import { locationName } from "./runtime";
import { gateOpen, type GateContext, type GraphDocument } from "./types";

/** Shortest walkable path through gated exits (ignores location lock flags — caller filters). */
export function shortestPath(
  graph: GraphDocument,
  fromId: string,
  toId: string,
  flags: Record<string, boolean>,
  ctx?: Omit<GateContext, "flags">,
  isBlocked?: (locationId: string) => boolean,
): string[] | null {
  if (fromId === toId) return [fromId];
  if (!graph.locations[fromId] || !graph.locations[toId]) return null;
  const queue: string[] = [fromId];
  const prev = new Map<string, string | null>([[fromId, null]]);
  while (queue.length) {
    const cur = queue.shift()!;
    const loc = graph.locations[cur];
    if (!loc) continue;
    for (const e of loc.exits) {
      if (!gateOpen(e, flags, ctx)) continue;
      if (isBlocked?.(e.to)) continue;
      if (prev.has(e.to)) continue;
      prev.set(e.to, cur);
      if (e.to === toId) {
        const path = [toId];
        let p: string | null | undefined = cur;
        while (p) {
          path.push(p);
          p = prev.get(p) ?? null;
        }
        path.reverse();
        return path;
      }
      queue.push(e.to);
    }
  }
  return null;
}

/** Player-facing route line: «Дойти: A → B → C». */
export function formatRouteHint(
  graph: GraphDocument,
  path: string[] | null,
): string | null {
  if (!path || path.length < 2) return null;
  const names = path.map((id) => locationName(graph, id));
  return `Дойти: ${names.join(" → ")}`;
}
