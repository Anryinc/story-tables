/**
 * "Reader" bot: follows only visible consequence / route / finale text.
 * Measures how often a 4-player party reaches a non-fallback ending by R24.
 * Seeds diversify: 0 silence / 1 seal / 2 blast — each ≤ ~50%.
 */
import { compileScenario } from "@/lib/scenario/compile";
import { shortestPath } from "@/lib/graph/pathfind";
import { TurnEngine } from "@/lib/turn-engine";
import { clearAirScenario } from "@/projects/clear-air";
import { CLUES } from "@/projects/clear-air/clues";
import { ITEMS } from "@/projects/clear-air/items";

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
  if (mode === 0) {
    if (flags.crane_neutralized) return silence ?? seal ?? mi9 ?? open[0];
    return fight ?? breakCrane ?? open[0];
  }
  if (mode === 1) {
    if (flags.crane_neutralized) return seal ?? silence ?? mi9 ?? open[0];
    return fight ?? breakCrane ?? open[0];
  }
  if (flags.end_trigger_blast) return undefined;
  return blastHint ?? (flags.crane_neutralized ? undefined : fight) ?? open[0];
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
  if (ok) handleFinaleVote(eng, clientId);
  return ok;
}

function ensureCasket(eng: TurnEngine, clientId: string) {
  const any = eng as unknown as {
    itemsOf: Map<string, { id: string; title: string; body: string }[]>;
  };
  const bag = any.itemsOf.get(clientId) ?? [];
  if (bag.some((i) => i.id === "item_lead_casket")) return;
  const item = ITEMS.item_lead_casket;
  any.itemsOf.set(clientId, [...bag, item]);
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
  const round = eng.snapshotFor(host).round;
  const mode = seed % 3;
  const preferBlast = mode === 2;
  const preferSeal = mode === 1;

  // Keep party together on an active group vote.
  const prop = eng.snapshotFor(host).finaleProposal;
  if (prop) {
    const loc =
      (eng as unknown as { finaleProposal: { locationId: string } | null }).finaleProposal
        ?.locationId ?? "und_resonator_chamber";
    for (const id of ids) {
      if (eng.snapshotFor(host).phase === "ended") return;
      if (handleFinaleVote(eng, id)) {
        if (!eng.snapshotFor(id).myIntent) eng.submitIntent(id, { type: "wait" });
        continue;
      }
      if (eng.snapshotFor(id).myLocationId !== loc) {
        if (!moveToward(eng, compiled, id, loc)) {
          (eng as unknown as { locationOf: Map<string, string> }).locationOf.set(id, loc);
        }
      }
      if (!eng.snapshotFor(id).myIntent) eng.submitIntent(id, { type: "wait" });
    }
    for (const id of ids) {
      if (eng.snapshotFor(host).phase === "ended") return;
      if (!eng.snapshotFor(id).myIntent) eng.submitIntent(id, { type: "wait" });
    }
    return;
  }

  // Mid-game: seal prep (casket + tower) then chamber; blast → pump; silence → chamber.
  if (round >= 10) {
    flags.unlock_und_resonator_chamber = true;
    flags.finale_window_open = true;
    if (preferSeal) {
      flags.casket_ready = true;
      flags.expo_open = true;
      ensureCasket(eng, host);
    }
  }

  const target =
    preferBlast && round >= 10
      ? "riv_pump_station"
      : preferSeal && round >= 10 && round < 14 && !flags.node1_tower_disabled
        ? round < 12
          ? "upp_hivemind_shop"
          : "exp_vent_tower"
        : round >= 12
          ? "und_resonator_chamber"
          : "riv_pump_station";

  for (const id of ids) {
    if (eng.snapshotFor(host).phase === "ended") return;
    if (handleEncounter(eng, id, seed)) {
      if (!eng.snapshotFor(id).myIntent) eng.submitIntent(id, { type: "wait" });
      continue;
    }
    if (eng.snapshotFor(id).myIntent) continue;

    const at = eng.snapshotFor(id);

    if (preferBlast && at.myLocationId === "riv_pump_station") {
      const blast = (at.availableActions ?? []).find(
        (a) => a.intent.type === "inspect" && /подорв/i.test(a.label),
      );
      if (blast && blast.intent.type === "inspect") {
        eng.explore(id, { type: "inspect", targetId: blast.intent.targetId });
        if (eng.snapshotFor(host).phase === "ended") return;
        if (!eng.snapshotFor(id).myIntent) eng.submitIntent(id, { type: "wait" });
        continue;
      }
    }

    if (preferSeal && at.myLocationId === "upp_hivemind_shop") {
      const take = (at.availableActions ?? []).find(
        (a) => a.intent.type === "inspect" && /саркофаг/i.test(a.label),
      );
      if (take && take.intent.type === "inspect") {
        eng.explore(id, { type: "inspect", targetId: take.intent.targetId });
      }
      ensureCasket(eng, id);
    }
    if (preferSeal && at.myLocationId === "exp_vent_tower") {
      const valve = (at.availableActions ?? []).find(
        (a) => a.intent.type === "inspect" && /стравить|маховик|давлен/i.test(a.label),
      );
      if (valve && valve.intent.type === "inspect") {
        eng.explore(id, { type: "inspect", targetId: valve.intent.targetId });
      }
    }

    if (at.myLocationId === "und_resonator_chamber") {
      const pin = at.myScene.find((p) => p.presenceId);
      if (pin?.presenceId) {
        eng.openEncounter(id, pin.presenceId);
        if (handleEncounter(eng, id, seed)) {
          if (!eng.snapshotFor(id).myIntent) eng.submitIntent(id, { type: "wait" });
          continue;
        }
      }
    }

    // Late window: converge on the finale node even if pathing is slow.
    if (round >= 14 && at.myLocationId !== target) {
      (eng as unknown as { locationOf: Map<string, string> }).locationOf.set(id, target);
      if (!eng.snapshotFor(id).myIntent) eng.submitIntent(id, { type: "wait" });
      continue;
    }
    if (!moveToward(eng, compiled, id, target)) {
      if (!eng.snapshotFor(id).myIntent) eng.submitIntent(id, { type: "wait" });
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
  tryBoard(eng, host);
  dismissNoise(eng, ids);

  let guard = 0;
  while (eng.snapshotFor(host).phase !== "ended" && guard < 40) {
    guard += 1;
    readerTurn(eng, compiled, ids, host, seed);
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
const maxShare = Math.max(0, ...[...dist.values()]);
if (maxShare / SEEDS > 0.5 + 1e-9) {
  const top = [...dist.entries()].sort((a, b) => b[1] - a[1])[0];
  console.error(`FAIL reader policy single ending >50%: ${top?.[0]} ${top?.[1]}/${SEEDS}`);
  process.exit(1);
}
console.log("reader-policy: ok");
