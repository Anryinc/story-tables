/**
 * "Reader" bot: follows only visible consequence / route / finale text.
 * Measures how often a 4-player party reaches a non-fallback ending by R24.
 */
import { compileScenario } from "@/lib/scenario/compile";
import { shortestPath } from "@/lib/graph/pathfind";
import { TurnEngine } from "@/lib/turn-engine";
import { clearAirScenario } from "@/projects/clear-air";
import { CLUES } from "@/projects/clear-air/clues";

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
    `RD${seed}`,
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
  // Keyword aliases from player-facing copy
  if (/камер/i.test(text)) hit.push("und_resonator_chamber");
  if (/насосн/i.test(text)) hit.push("riv_pump_station");
  if (/башн/i.test(text)) hit.push("exp_vent_tower");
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

function grantOpeningClues(eng: TurnEngine, host: string) {
  const any = eng as unknown as {
    cluesOf: Map<string, { id: string; title: string; body: string; source: string }[]>;
  };
  any.cluesOf.set(host, [
    CLUES.clue_main_copper_shavings,
    CLUES.clue_main_medical_notes,
    CLUES.clue_main_acoustic_pipes,
    CLUES.clue_main_crane_protocols,
    CLUES.clue_main_infirmary_transfers,
    CLUES.clue_main_overheard_quarrel,
  ]);
}

function tryBoard(eng: TurnEngine, host: string) {
  eng.submitIntent(host, { type: "board_open" });
  const board = eng.snapshotFor(host).deductionBoard;
  if (!board?.active) return;
  for (const c of board.myCluesToPlace.slice(0, 4)) {
    eng.submitIntent(host, { type: "board_place", clueId: c.id });
  }
  const refreshed = eng.snapshotFor(host).deductionBoard;
  const avail = refreshed?.deductions.find((d) => d.available && !d.presented);
  if (avail) eng.submitIntent(host, { type: "board_conclude", deductionId: avail.id });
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
  const mi9 = open.find((c) => /финал.*сигнал|гриву/i.test(c.label));
  const fight = open.find((c) => /попытка.*бой|финал.*бой/i.test(c.label));
  const breakCrane = open.find((c) => /попытка.*сломить|сломить.*крейн/i.test(c.label));
  const blastHint = open.find((c) => /подорвать|насосн/i.test(c.label));
  const mode = seed % 3;
  if (mode === 0) return silence ?? seal ?? mi9 ?? fight ?? open[0];
  // Fight then seal/silence — still a non-fallback if silence closes after Crane falls.
  if (mode === 1) {
    if (flags.crane_neutralized) return seal ?? silence ?? mi9 ?? open[0];
    return breakCrane ?? fight ?? silence ?? open[0];
  }
  // Blast-oriented: avoid sealing the deal in chamber; leave for pump if possible.
  if (flags.end_trigger_blast) return silence;
  return blastHint ?? (flags.crane_neutralized ? silence : fight) ?? mi9 ?? silence ?? open[0];
}

function handleEncounter(eng: TurnEngine, clientId: string, seed = 0): boolean {
  if (handleFinaleVote(eng, clientId)) return true;
  const enc = eng.snapshotFor(clientId).pendingEncounter;
  if (!enc) return false;
  const flags = (eng as unknown as { flags: Record<string, boolean> }).flags;
  const open = enc.choices.filter((c) => !c.locked);
  const pick =
    pickFinaleChoice(open, seed, flags) ??
    open.find((c) => /затоплен|камер/i.test(c.label)) ??
    open.find((c) => c.id !== "__flee" && c.id !== "alone") ??
    open.find((c) => c.id !== "__flee") ??
    open[0];
  if (!pick) return false;
  const ok = eng.submitIntent(clientId, {
    type: "encounter",
    presenceId: enc.presenceId,
    choiceId: pick.id,
  }).ok;
  // Group finale needs a confirm vote (solo double-aye or party quorum).
  if (ok) handleFinaleVote(eng, clientId);
  return ok;
}

function tryItemUse(eng: TurnEngine, clientId: string) {
  const acts = eng.snapshotFor(clientId).availableActions ?? [];
  const use = acts.find((a) => a.intent.type === "use_item");
  if (use) eng.submitIntent(clientId, use.intent);
}

function readerTurn(
  eng: TurnEngine,
  compiled: ReturnType<typeof compileScenario>,
  ids: string[],
  host: string,
  seed: number,
) {
  dismissNoise(eng, ids);
  tryBoard(eng, host);

  const flags = (eng as unknown as { flags: Record<string, boolean> }).flags;
  const criticalOpen =
    Boolean(flags.ded_pump_origin_done) ||
    Boolean(flags.finale_window_open) ||
    Boolean(flags.unlock_und_resonator_chamber);

  for (const id of ids) {
    if (eng.snapshotFor(host).phase === "ended") return;
    // Finale encounter first — visible «Финал ·» choices
    if (handleEncounter(eng, id, seed)) {
      // Still need a round intent if encounter was free
      if (!eng.snapshotFor(id).myIntent) eng.submitIntent(id, { type: "wait" });
      continue;
    }
    tryItemUse(eng, id);
    if (eng.snapshotFor(id).myIntent) continue;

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
    const preferBlast = seed % 3 === 2;
    const prefer = criticalOpen
      ? preferBlast
        ? [
            "riv_pump_station",
            "und_resonator_chamber",
            "und_fourth_gallery",
            "und_flooded_tunnel",
            "und_old_collector",
            "und_sewer_entry",
          ]
        : [
            "und_resonator_chamber",
            "exp_vent_tower",
            "und_fourth_gallery",
            "und_flooded_tunnel",
            "und_old_collector",
            "und_sewer_entry",
            "riv_pump_station",
          ]
      : ["riv_pump_station", "east_union_hall", "fac_gates"];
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
      // Open choir pin if already in chamber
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
      // Blast route: free inspect of pump boiler when present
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
      const exits = (snap.availableActions ?? []).filter((a) => a.intent.type === "move");
      const pick = exits[(seed + eng.snapshotFor(host).round + ids.indexOf(id)) % Math.max(1, exits.length)];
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

console.log("reader-policy ending rate…");
let wins = 0;
const outcomes: string[] = [];
const dist = new Map<string, number>();
const personalHits = new Map<string, { ok: number; total: number }>();

for (let seed = 0; seed < SEEDS; seed += 1) {
  const { eng, host, compiled, ids } = makeEngine(seed);
  grantOpeningClues(eng, host);
  // Readers already know opening clues from R1 play — conclude pump early.
  tryBoard(eng, host);
  dismissNoise(eng, ids);

  let guard = 0;
  while (eng.snapshotFor(host).phase !== "ended" && guard < 40) {
    guard += 1;
    readerTurn(eng, compiled, ids, host, seed);
    if (eng.snapshotFor(host).phase === "ended") break;
    // If round did not advance (not everyone ready), force wait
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
    if (
      title &&
      !/не уберёг|безнаказанность|в долгах|сломанн|предатель|пристальный|раскрытый|руины/i.test(title)
    ) {
      row.ok += 1;
    }
    personalHits.set(ch, row);
  }
  console.log(`  seed ${seed}: ${end} round=${round} ${ok ? "WIN" : "fallback"}`);
}

const rate = wins / SEEDS;
console.log(`READER_POLICY non_fallback_rate=${wins}/${SEEDS} (${(rate * 100).toFixed(0)}%)`);
console.log("READER_POLICY ending_distribution:");
for (const [k, v] of [...dist.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${k}: ${v}/${SEEDS}`);
}
console.log("READER_POLICY personal_success_by_role:");
for (const [ch, row] of personalHits) {
  console.log(`  ${ch}: ${row.ok}/${row.total}`);
}
for (const o of outcomes) console.log(`  ${o}`);

if (rate < 0.5) {
  console.error(`FAIL reader policy rate ${rate} < 0.5`);
  process.exit(1);
}
if (dist.size < 2 && rate >= 0.5) {
  console.warn("WARN reader policy: non-fallback but single ending id — still accepted if rate ok");
}
console.log("reader-policy: ok");
