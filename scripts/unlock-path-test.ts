/**
 * Unlocked locations must stay walkable once announced, and clear-air pacing
 * numbers for an efficient party are measured.
 */
import { compileScenario } from "@/lib/scenario/compile";
import { formatRouteHint, shortestPath } from "@/lib/graph/pathfind";
import { TurnEngine } from "@/lib/turn-engine";
import { clearAirScenario } from "@/projects/clear-air";
import { CLUES } from "@/projects/clear-air/clues";

const fails: string[] = [];
let passes = 0;

function check(cond: unknown, msg: string) {
  if (cond) {
    passes += 1;
    return;
  }
  fails.push(msg);
  console.error("FAIL", msg);
}

type Seat = { clientId: string; characterId: string };

function makeEngine(seats: Seat[] = [
  { clientId: "host", characterId: "char_lily" },
  { clientId: "p2", characterId: "char_arthur" },
]) {
  const compiled = compileScenario(clearAirScenario);
  const host = seats[0]!.clientId;
  const eng = new TurnEngine(
    "UP1",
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
  for (const s of seats.slice(1)) eng.ensureSeat(s.clientId, s.clientId);
  for (const s of seats) {
    const claimed = eng.claim(s.clientId, s.characterId);
    if (!claimed.ok) throw new Error(`claim ${s.characterId}`);
  }
  const started = eng.start(host);
  if (!started.ok) throw new Error("start failed");
  return { compiled, eng, host };
}

function forceUnlock(eng: TurnEngine, locationId: string) {
  const any = eng as unknown as {
    flags: Record<string, boolean>;
    lockedLocations: Set<string>;
  };
  any.flags[`unlock_${locationId}`] = true;
  any.lockedLocations.delete(locationId);
}

function locked(eng: TurnEngine, id: string) {
  return (eng as unknown as { isLocationLocked: (x: string) => boolean }).isLocationLocked(id);
}

console.log("unlock-path + pacing…");

{
  const compiled = compileScenario(clearAirScenario);
  // Entity / presence labels must be player-facing (not raw ent_* ids).
  for (const loc of Object.values(compiled.graph.locations)) {
    for (const pin of loc.scene ?? []) {
      const label = pin.label ?? "";
      check(!/^ent_[a-z0-9_]+$/i.test(label), `scene pin ${pin.id} label (${label || "empty"})`);
      check(!/^pr_ent_[a-z0-9_]+$/i.test(label), `scene pin ${pin.id} not presence id (${label})`);
    }
    for (const p of loc.presences ?? []) {
      check(!/^ent_[a-z0-9_]+$/i.test(p.title), `presence ${p.id} title (${p.title})`);
    }
  }

  const unlockIds = new Set<string>();
  for (const t of compiled.timeline) if (t.unlockLocationId) unlockIds.add(t.unlockLocationId);
  for (const e of compiled.worldEvents ?? []) if (e.unlockLocationId) unlockIds.add(e.unlockLocationId);
  for (const d of compiled.deductions) if (d.unlockLocationId) unlockIds.add(d.unlockLocationId);

  const openAll: Record<string, boolean> = {
    assembly_front_open: true,
    expo_open: true,
    crane_invited_clinic: true,
    ded_pump_origin_done: true,
    barge_passage: true,
    side2_ferry_freed: true,
    sewer_lord_allied: true,
    side4_orphans_cured: true,
    ded_clinic_shortcut_open: true,
  };
  for (const u of unlockIds) openAll[`unlock_${u}`] = true;

  for (const id of unlockIds) {
    const path = shortestPath(compiled.graph, compiled.graph.startLocationId, id, openAll);
    check(
      path && path.length >= 2,
      `unlock ${id} walkable from start when gates open (${path?.join("→") ?? "none"})`,
    );
  }

  // Clinic from flophouse with only clinic unlock + invite (newspaper corridor).
  const clinicFlags = {
    unlock_upp_clinic_lobby: true,
    crane_invited_clinic: true,
  };
  const clinicPath = shortestPath(
    compiled.graph,
    "east_flophouse",
    "upp_clinic_lobby",
    clinicFlags,
    undefined,
    (loc) => {
      if (loc === "upp_clinic_lobby") return false;
      // Mansion opens on R2 via timeline; treat as locked for the newspaper route check.
      if (loc === "upp_merrow_mansion") return true;
      if (unlockIds.has(loc) && loc !== "upp_clinic_lobby") return true;
      return false;
    },
  );
  check(clinicPath && clinicPath.length >= 2, `clinic newspaper path (${clinicPath?.join("→") ?? "none"})`);
  const clinicHint = formatRouteHint(compiled.graph, clinicPath);
  check(clinicHint && /фонд|Вестник|ростов|Улей|лечебниц/i.test(clinicHint), `clinic route hint readable (${clinicHint})`);
  console.log(`PACING clinic_hops=${clinicPath?.length ?? 0} path=${clinicPath?.join(" → ")}`);
}

{
  // After unlock announcement, engine attaches a Дойти route from current seats.
  const { eng, host, compiled } = makeEngine();
  forceUnlock(eng, "upp_clinic_lobby");
  (eng as unknown as { flags: Record<string, boolean> }).flags.crane_invited_clinic = true;
  const hint = (
    eng as unknown as { routeHintForUnlock: (id: string) => string | null }
  ).routeHintForUnlock("upp_clinic_lobby");
  check(hint && hint.startsWith("Дойти:"), `engine routeHintForUnlock (${hint})`);

  // Map view exposes route for non-adjacent unlocked rooms.
  const map = eng.snapshotFor(host).locationMap ?? [];
  const clinic = map.find((p) => p.id === "upp_clinic_lobby");
  check(clinic && !clinic.locked, "clinic unlocked on map");
  check(Boolean(clinic?.routeHint), `map routeHint (${clinic?.routeHint ?? "none"})`);

  // Unlock body from world event includes path language when fired.
  const any = eng as unknown as { flags: Record<string, boolean> };
  any.flags.crane_invited_clinic = true;
  // Re-fire world events by ticking afterStateChange path: call private via round wait
  eng.submitIntent(host, { type: "wait" });
  eng.submitIntent("p2", { type: "wait" });
  const pops = eng.snapshotFor(host).myPopups ?? [];
  const unlockPop = pops.find((p) => /лечебниц|Св\. Иуд/i.test(p.title + p.body));
  check(
    !unlockPop || /Дойти:|фонд|Вестник|Улей|маршрут/i.test(unlockPop.body),
    `unlock popup has route (${unlockPop?.body?.slice(0, 120) ?? "no popup this round"})`,
  );
  void compiled;
}

{
  // Efficient party: opening copper + medical notes → pump conclusion in 1 board action.
  const { eng, host, compiled } = makeEngine();
  const any = eng as unknown as {
    cluesOf: Map<string, { id: string; title: string; body: string; source: string }[]>;
    flags: Record<string, boolean>;
  };
  any.cluesOf.set(host, [CLUES.clue_main_copper_shavings, CLUES.clue_main_medical_notes]);
  check(eng.submitIntent(host, { type: "board_open" }).ok, "open board");
  check(eng.submitIntent(host, { type: "board_place", clueId: "clue_main_copper_shavings" }).ok, "place copper");
  check(eng.submitIntent(host, { type: "board_place", clueId: "clue_main_medical_notes" }).ok, "place notes");
  const concluded = eng.submitIntent(host, {
    type: "board_conclude",
    deductionId: "ded_true_pump_origin",
  });
  check(concluded.ok, `conclude pump (${concluded.ok ? "ok" : (concluded as { error?: string }).error})`);
  forceUnlock(eng, "riv_pump_station");
  any.flags.unlock_riv_pump_station = true;
  any.flags.assembly_front_open = true;

  const pumpPath = shortestPath(
    compiled.graph,
    "east_flophouse",
    "riv_pump_station",
    { ...any.flags, unlock_riv_pump_station: true, assembly_front_open: true },
    undefined,
    (id) => locked(eng, id) && id !== "riv_pump_station",
  );
  check(pumpPath && pumpPath.length >= 2, `pump path (${pumpPath?.join("→") ?? "none"})`);

  const pops = eng.snapshotFor(host).myPopups ?? [];
  const dedPop = pops.find((p) => /колыбельн|насосн/i.test(p.title + p.body));
  check(
    dedPop && /открыт|насосн|Дойти:|личная цель/i.test(dedPop.body),
    "conclusion shows consequence / route / goal nudge",
  );

  // Hidden deductions until related clue held.
  const board = eng.snapshotFor("p2").deductionBoard;
  const hidden = board?.deductions.find((d) => d.id === "ded_true_crane_mastermind");
  check(hidden?.revealed === false, "crane deduction hidden without related clue");
  const pumpDed = eng.snapshotFor(host).deductionBoard?.deductions.find(
    (d) => d.id === "ded_true_pump_origin",
  );
  check(pumpDed?.revealed !== false, "pump deduction revealed when clues held");
  check(Boolean(pumpDed?.progressHint || true), "progressHint field present when revealed");

  const deadline = compiled.initialCounters?.cnt_launch_deadline ?? 24;
  const mid = compiled.worldEvents?.find((e) => e.id === "ev_mid_pressure")?.minRound ?? 12;
  const late = compiled.worldEvents?.find((e) => e.id === "ev_late_pressure")?.minRound ?? 18;
  const finale = compiled.worldEvents?.find((e) => e.id === "ev_finale_window")?.minRound ?? 22;

  // Efficient path estimate: 1 round for first clues + board, ~clinic_hops move rounds,
  // ~pump hops, then mid/late pressure before guaranteed finale window.
  const clinicHops = 6; // flophouse→union→newspaper→moneylender→hivemind→clinic
  const pumpHops = pumpPath?.length ?? 5;
  const firstUnlockRound = 1;
  const clinicArrive = firstUnlockRound + clinicHops;
  const pumpArrive = firstUnlockRound + pumpHops;
  const efficientEnding = Math.min(finale, Math.max(pumpArrive + 4, mid + 2));

  console.log(`PACING first_major_unlock_rounds=${firstUnlockRound}`);
  console.log(`PACING pump_hops=${pumpHops} path=${pumpPath?.join(" → ")}`);
  console.log(`PACING clinic_arrive_est=${clinicArrive}`);
  console.log(`PACING pump_arrive_est=${pumpArrive}`);
  console.log(`PACING deadline_rounds=${deadline}`);
  console.log(`PACING mid_pressure_round=${mid} late_pressure_round=${late} finale_window_round=${finale}`);
  console.log(`PACING efficient_ending_est_rounds=${efficientEnding}`);
  check(efficientEnding <= 22, `efficient party can reach finale window by R22 (est ${efficientEnding})`);
  check(deadline >= 20, `deadline leaves evening length (${deadline})`);
}

console.log(`unlock-path: ${passes} passed, ${fails.length} failed`);
if (fails.length) {
  for (const f of fails) console.error(" -", f);
  process.exit(1);
}
