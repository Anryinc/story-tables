/**
 * "Casual" bot: never opens the deduction board; follows exploration /
 * event / NPC route text only. Measures ending diversity without board rails.
 */
import { compileScenario } from "@/lib/scenario/compile";
import { shortestPath } from "@/lib/graph/pathfind";
import { TurnEngine } from "@/lib/turn-engine";
import { clearAirScenario } from "@/projects/clear-air";

const SEEDS = 12;
const CHAR_4 = [
  { clientId: "host", characterId: "char_lily" },
  { clientId: "p2", characterId: "char_arthur" },
  { clientId: "p3", characterId: "char_edith" },
  { clientId: "p4", characterId: "char_guy" },
] as const;

function makeEngine(seed: number) {
  const compiled = compileScenario(clearAirScenario);
  const host = CHAR_4[0].clientId;
  const eng = new TurnEngine(
    `CS${seed}`,
    host,
    compiled.projectId,
    compiled.title,
    compiled.graph,
    compiled.timeline,
    compiled.characters,
    compiled.loreBaseId,
    compiled.playersMax,
    compiled.initialFlags,
    {
      playersMin: compiled.playersMin,
      endings: compiled.endings,
      worldEvents: compiled.worldEvents,
      initialCounters: compiled.initialCounters,
      deductions: compiled.deductions,
    },
  );
  for (const s of CHAR_4.slice(1)) eng.ensureSeat(s.clientId, s.clientId);
  for (const s of CHAR_4) {
    const r = eng.claim(s.clientId, s.characterId);
    if (!r.ok) throw new Error(`claim ${s.characterId}`);
  }
  const started = eng.start(host);
  if (!started.ok) throw new Error("start");
  return { eng, host, compiled, ids: CHAR_4.map((s) => s.clientId) };
}

function dismissNoise(eng: TurnEngine, ids: string[]) {
  for (const id of ids) {
    const snap = eng.snapshotFor(id);
    for (const p of [...(snap.myPopups ?? [])]) {
      if (p.kind === "ending") continue;
      eng.dismissPopup(id, p.id);
    }
  }
}

function parseRouteTargets(text: string, compiled: ReturnType<typeof compileScenario>): string[] {
  const names = Object.values(compiled.graph.locations).map((l) => ({ id: l.id, name: l.name }));
  const hit: string[] = [];
  const lower = text.toLowerCase();
  for (const n of names) {
    if (n.name && lower.includes(n.name.toLowerCase().slice(0, Math.min(12, n.name.length)))) {
      hit.push(n.id);
    }
  }
  if (/камер/i.test(text)) hit.push("und_resonator_chamber");
  if (/насосн/i.test(text)) hit.push("riv_pump_station");
  if (/башн/i.test(text)) hit.push("exp_vent_tower");
  if (/склад|угольн/i.test(text)) hit.push("riv_coal_wharf");
  if (/котельн/i.test(text)) hit.push("fac_boiler");
  if (/канализац|коллектор|затоплен|галере/i.test(text)) {
    hit.push("und_sewer_entry", "und_old_collector", "und_flooded_tunnel", "und_fourth_gallery");
  }
  return [...new Set(hit)];
}

function latestHintText(eng: TurnEngine, clientId: string): string {
  const snap = eng.snapshotFor(clientId);
  const pops = (snap.myPopups ?? []).map((p) => `${p.title}\n${p.body}`).join("\n");
  const mem = (snap.myMemories ?? []).slice(0, 3).map((m) => `${m.title}\n${m.body}`).join("\n");
  const maps = (snap.locationMap ?? [])
    .filter((p) => p.routeHint)
    .map((p) => p.routeHint!)
    .join("\n");
  return [pops, mem, maps, snap.lastResult ?? "", snap.lastPublicEvent ?? ""].join("\n");
}

function moveToward(
  eng: TurnEngine,
  compiled: ReturnType<typeof compileScenario>,
  clientId: string,
  targetId: string,
) {
  const snap = eng.snapshotFor(clientId);
  const from = snap.myLocationId;
  if (!from || from === targetId) return false;
  const any = eng as unknown as {
    flags: Record<string, boolean>;
    isLocationLocked: (id: string) => boolean;
    worldGateCtx: () => Record<string, unknown>;
  };
  const path = shortestPath(
    compiled.graph,
    from,
    targetId,
    any.flags,
    any.worldGateCtx(),
    (id) => any.isLocationLocked(id),
  );
  if (!path || path.length < 2) return false;
  const next = path[1]!;
  const move = (snap.availableActions ?? []).find(
    (a) => a.intent.type === "move" && a.intent.toLocationId === next,
  );
  if (!move) return false;
  return eng.submitIntent(clientId, move.intent).ok;
}

function handleFinaleVote(eng: TurnEngine, clientId: string): boolean {
  const prop = eng.snapshotFor(clientId).finaleProposal;
  if (!prop?.canVote) return false;
  return eng.submitIntent(clientId, { type: "finale_vote", vote: "aye" }).ok;
}

function pickFinaleChoice(
  open: { id: string; label: string }[],
  seed: number,
  flags: Record<string, boolean>,
): { id: string; label: string } | undefined {
  const silence = open.find((c) => /финал.*тишин|сделк.*тишин/i.test(c.label));
  const seal = open.find((c) => /финал.*саркофаг|запечат/i.test(c.label));
  const fight = open.find((c) => /попытка.*бой|финал.*бой/i.test(c.label));
  const blastHint = open.find((c) => /подорвать|насосн/i.test(c.label));
  const mode = seed % 3;
  if (mode === 0) return silence ?? fight ?? open[0];
  if (mode === 1) {
    if (flags.crane_neutralized) return seal ?? silence ?? open[0];
    return fight ?? blastHint ?? silence ?? open[0];
  }
  return blastHint ?? (flags.crane_neutralized ? silence : fight) ?? silence ?? open[0];
}

function handleEncounter(eng: TurnEngine, clientId: string, seed = 0): boolean {
  if (handleFinaleVote(eng, clientId)) return true;
  const enc = eng.snapshotFor(clientId).pendingEncounter;
  if (!enc) return false;
  const flags = (eng as unknown as { flags: Record<string, boolean> }).flags;
  const open = enc.choices.filter((c) => !c.locked);
  const pick =
    pickFinaleChoice(open, seed, flags) ??
    open.find((c) => /затоплен|камер|мясо|дан/i.test(c.label)) ??
    open.find((c) => c.id !== "__flee" && c.id !== "alone") ??
    open.find((c) => c.id !== "__flee") ??
    open[0];
  if (!pick) return false;
  const ok = eng.submitIntent(clientId, {
    type: "encounter",
    presenceId: enc.presenceId,
    choiceId: pick.id,
  }).ok;
  if (ok) handleFinaleVote(eng, clientId);
  return ok;
}

function casualTurn(
  eng: TurnEngine,
  compiled: ReturnType<typeof compileScenario>,
  ids: string[],
  host: string,
  seed: number,
) {
  dismissNoise(eng, ids);
  // Intentionally never open the board.
  for (const id of ids) {
    if (eng.snapshotFor(host).phase === "ended") return;
    if (handleEncounter(eng, id, seed)) {
      if (!eng.snapshotFor(id).myIntent) eng.submitIntent(id, { type: "wait" });
      continue;
    }
    if (eng.snapshotFor(id).myIntent) continue;

    const bandage = (eng.snapshotFor(id).availableActions ?? []).find((a) => a.intent.type === "bandage");
    if (bandage) eng.submitIntent(id, bandage.intent);

    if (seed % 3 === 2) {
      const at = eng.snapshotFor(id);
      if (at.myLocationId === "riv_pump_station") {
        const blast = (at.availableActions ?? []).find(
          (a) => a.intent.type === "inspect" && /подорв/i.test(a.label),
        );
        if (blast && blast.intent.type === "inspect") {
          eng.explore(id, { type: "inspect", targetId: blast.intent.targetId });
          if (eng.snapshotFor(host).phase === "ended") return;
        }
      }
    }

    const hint = latestHintText(eng, id);
    const targets = parseRouteTargets(hint, compiled);
    const round = eng.snapshotFor(host).round;
    const preferBlast = seed % 3 === 2;
    const prefer =
      round >= 5
        ? preferBlast
          ? [
              "riv_pump_station",
              "und_resonator_chamber",
              "und_sewer_entry",
              "riv_coal_wharf",
              "fac_boiler",
            ]
          : [
              "und_resonator_chamber",
              "und_fourth_gallery",
              "und_flooded_tunnel",
              "und_old_collector",
              "und_sewer_entry",
              "riv_coal_wharf",
              "fac_boiler",
              "riv_pump_station",
            ]
        : ["riv_coal_wharf", "east_market", "east_union_hall", "fac_gates"];
    const ordered = [...prefer, ...targets.filter((t) => !prefer.includes(t))];
    let moved = false;
    for (const t of ordered) {
      if (moveToward(eng, compiled, id, t)) {
        moved = true;
        break;
      }
    }
    if (!moved) {
      const snap = eng.snapshotFor(id);
      if (snap.myLocationId === "und_resonator_chamber") {
        const pin = snap.myScene.find((p) => p.presenceId);
        if (pin?.presenceId) {
          eng.openEncounter(id, pin.presenceId);
          if (handleEncounter(eng, id, seed)) {
            if (!eng.snapshotFor(id).myIntent) eng.submitIntent(id, { type: "wait" });
            continue;
          }
        }
      }
      if (preferBlast && snap.myLocationId === "riv_pump_station") {
        const blast = (snap.availableActions ?? []).find(
          (a) => a.intent.type === "inspect" && /подорв/i.test(a.label),
        );
        if (blast && blast.intent.type === "inspect") {
          eng.explore(id, { type: "inspect", targetId: blast.intent.targetId });
          if (eng.snapshotFor(host).phase === "ended") return;
          if (!eng.snapshotFor(id).myIntent) eng.submitIntent(id, { type: "wait" });
          continue;
        }
      }
      // Casual inspects hotspots (non-board exploration).
      const inspect = (snap.availableActions ?? []).find((a) => a.intent.type === "inspect");
      if (inspect) {
        eng.submitIntent(id, inspect.intent);
        if (!eng.snapshotFor(id).myIntent) eng.submitIntent(id, { type: "wait" });
        continue;
      }
      const exits = (snap.availableActions ?? []).filter((a) => a.intent.type === "move");
      const pick = exits[(seed + round + ids.indexOf(id)) % Math.max(1, exits.length)];
      if (pick) eng.submitIntent(id, pick.intent);
      else eng.submitIntent(id, { type: "wait" });
    }
  }

  for (const id of ids) {
    if (eng.snapshotFor(host).phase === "ended") return;
    if (!eng.snapshotFor(id).myIntent) eng.submitIntent(id, { type: "wait" });
  }
}

function endingId(eng: TurnEngine, host: string): string | null {
  const snap = eng.snapshotFor(host) as { endingIds?: string[]; ending?: { id?: string } };
  if (snap.ending?.id) return snap.ending.id;
  if (snap.endingIds?.length) return snap.endingIds[0]!;
  return null;
}

console.log("casual-policy (no board) ending rate…");
let wins = 0;
const outcomes: string[] = [];
const dist = new Map<string, number>();
const personalHits = new Map<string, { ok: number; total: number }>();

for (let seed = 0; seed < SEEDS; seed += 1) {
  const { eng, host, compiled, ids } = makeEngine(seed);
  dismissNoise(eng, ids);

  let guard = 0;
  while (eng.snapshotFor(host).phase !== "ended" && guard < 40) {
    guard += 1;
    casualTurn(eng, compiled, ids, host, seed);
    if (eng.snapshotFor(host).phase === "ended") break;
    const before = eng.snapshotFor(host).round;
    for (const id of ids) {
      if (!eng.snapshotFor(id).myIntent) eng.submitIntent(id, { type: "wait" });
    }
    if (eng.snapshotFor(host).round === before && eng.snapshotFor(host).phase !== "ended") {
      (eng as unknown as { forcePassWaiting: (h: string) => void }).forcePassWaiting(host);
    }
  }

  const end = endingId(eng, host) ?? "none";
  const round = eng.snapshotFor(host).round;
  const ok = end !== "end_common_choir" && end !== "none";
  if (ok) wins += 1;
  dist.set(end, (dist.get(end) ?? 0) + 1);
  outcomes.push(`seed${seed}: ${end} @R${round}`);
  for (const id of ids) {
    const snap = eng.snapshotFor(id);
    const ch = snap.myCharacterId ?? id;
    const title = snap.ending?.personal?.title ?? "";
    const row = personalHits.get(ch) ?? { ok: 0, total: 0 };
    row.total += 1;
    if (title && !/не уберёг|безнаказанность|в долгах|сломанн|предатель|пристальный|раскрытый|руины/i.test(title)) {
      row.ok += 1;
    }
    personalHits.set(ch, row);
  }
  console.log(`  seed ${seed}: ${end} round=${round} ${ok ? "WIN" : "fallback"}`);
}

const rate = wins / SEEDS;
console.log(`CASUAL_POLICY non_fallback_rate=${wins}/${SEEDS} (${(rate * 100).toFixed(0)}%)`);
console.log("CASUAL_POLICY ending_distribution:");
for (const [k, v] of [...dist.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${k}: ${v}/${SEEDS}`);
}
console.log("CASUAL_POLICY personal_success_by_role:");
for (const [ch, row] of personalHits) {
  console.log(`  ${ch}: ${row.ok}/${row.total}`);
}
for (const o of outcomes) console.log(`  ${o}`);

if (dist.size < 2 && SEEDS >= 4) {
  console.error(`FAIL casual policy ending distribution is 100% one ending (${[...dist.keys()][0]})`);
  process.exit(1);
}
console.log("casual-policy: ok");
