import { NODE_META, type ScenarioEdge, type ScenarioNode, type ScenarioNodeData } from "@/lib/scenario/types";
import type { SceneFraming } from "@/lib/scenario/effects";

/** A slice of the graph contributed by one module. */
export type Part = { nodes: ScenarioNode[]; edges: ScenarioEdge[] };

export function node(id: string, kind: ScenarioNode["kind"], data: ScenarioNodeData, x = 0, y = 0): ScenarioNode {
  return { id, kind, x, y, data, ports: NODE_META[kind].defaultPorts.map((p) => ({ ...p })) };
}

export function room(locationId: string, data: ScenarioNodeData, x = 0, y = 0): ScenarioNode {
  return node(`loc_${locationId}`, "location", { sceneObjects: [], ...data, locationId }, x, y);
}

export function exit(
  from: string,
  to: string,
  label: string,
  gate: Partial<ScenarioEdge> = {},
): ScenarioEdge {
  return {
    id: `e_${from}_${to}`,
    from: `loc_${from}`,
    fromPort: "out",
    to: `loc_${to}`,
    toPort: "in",
    label,
    ...gate,
  };
}

/** Bidirectional exits (same gates both ways unless `back` overrides). */
export function corridor(
  a: string,
  b: string,
  labelAB: string,
  labelBA: string,
  gate: Partial<ScenarioEdge> = {},
  back: Partial<ScenarioEdge> = gate,
): ScenarioEdge[] {
  return [exit(a, b, labelAB, gate), exit(b, a, labelBA, back)];
}

/** Attach an inspect / item / npc / presence node to a room. */
export function place(locationId: string, nodeId: string): ScenarioEdge {
  return {
    id: `e_${locationId}_${nodeId}`,
    from: `loc_${locationId}`,
    fromPort: "events",
    to: nodeId,
    toPort: "in",
  };
}

export function pinNpc(
  id: string,
  npcNodeId: string,
  label: string,
  x: number,
  y: number,
  framing: SceneFraming,
  extra: Record<string, unknown> = {},
) {
  const crop = framing.crop ?? "full";
  const h = crop === "closeup" ? 42 : crop === "bust" ? 48 : crop === "half" ? 58 : 70;
  const w = crop === "closeup" ? 14 : crop === "bust" ? 16 : crop === "half" ? 18 : 20;
  return {
    id,
    kind: "npc" as const,
    x: Math.max(0, x - w / 2),
    y: Math.max(0, y - h),
    w,
    h,
    percent: true as const,
    locked: true as const,
    label,
    linkNodeId: npcNodeId,
    interaction: "talk" as const,
    framing,
    ...extra,
  };
}

export function pinInspect(
  id: string,
  linkNodeId: string,
  label: string,
  x: number,
  y: number,
  extra: Record<string, unknown> = {},
) {
  return {
    id,
    kind: "hotspot" as const,
    x,
    y,
    w: 8,
    h: 8,
    percent: true as const,
    locked: true as const,
    label,
    linkNodeId,
    interaction: "inspect" as const,
    ...extra,
  };
}

export function pinEntity(
  id: string,
  linkNodeId: string,
  label: string,
  url: string,
  x: number,
  y: number,
  framing: SceneFraming,
  extra: Record<string, unknown> = {},
) {
  return {
    id,
    kind: "image" as const,
    x,
    y: Math.max(0, y - 35),
    w: 22,
    h: 55,
    percent: true as const,
    locked: true as const,
    label,
    linkNodeId,
    interaction: "inspect" as const,
    url,
    framing,
    ...extra,
  };
}
