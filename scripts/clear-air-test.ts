/**
 * Scripted solvability checks for clear-air through TurnEngine.
 * Covers: five endings, a 2-player finish, a 6-player finish, no soft-lock
 * on the opening path, and the false Merrow deduction's deadline cost.
 */
import { compileScenario } from "@/lib/scenario/compile";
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

function makeEngine(seats: Seat[]) {
  const compiled = compileScenario(clearAirScenario);
  const host = seats[0]!.clientId;
  const eng = new TurnEngine(
    "CA1",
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
    if (!claimed.ok) throw new Error(`claim ${s.characterId}: ${(claimed as { error?: string }).error}`);
  }
  const started = eng.start(host);
  if (!started.ok) throw new Error(`start failed: ${(started as { error?: string }).error}`);
  return { compiled, eng, host };
}

function dismissEncounters(eng: TurnEngine, clientIds: string[]) {
  for (const id of clientIds) {
    const enc = eng.snapshotFor(id).pendingEncounter;
    if (!enc) continue;
    const choice =
      enc.choices.find((c) => /тих|укры|бег|отступ|отказ/i.test(c.label)) ?? enc.choices[0];
    if (choice) {
      eng.submitIntent(id, {
        type: "encounter",
        presenceId: enc.presenceId,
        choiceId: choice.id,
      });
    }
  }
}

function closeRound(eng: TurnEngine, host: string, clientIds: string[]) {
  dismissEncounters(eng, clientIds);
  if (eng.snapshotFor(host).phase === "ended") return;
  for (const id of clientIds) {
    if (eng.snapshotFor(host).phase === "ended") return;
    eng.submitIntent(id, { type: "wait" });
  }
}

function endingIds(eng: TurnEngine, host: string): string[] {
  const snap = eng.snapshotFor(host) as { endingIds?: string[]; ending?: { id?: string } };
  if (snap.endingIds?.length) return snap.endingIds;
  if (snap.ending?.id) return [snap.ending.id];
  return [];
}

function forceFlags(eng: TurnEngine, flags: string[]) {
  const any = eng as unknown as { flags: Record<string, boolean> };
  for (const f of flags) any.flags[f] = true;
}

function forceCounters(eng: TurnEngine, counters: Record<string, number>) {
  const any = eng as unknown as { counters: Record<string, number> };
  Object.assign(any.counters, counters);
}

function countersOf(eng: TurnEngine): Record<string, number> {
  return (eng as unknown as { counters: Record<string, number> }).counters;
}

function grantHeldClues(eng: TurnEngine, clientId: string, ids: string[]) {
  const any = eng as unknown as {
    cluesOf: Map<string, { id: string; title: string; body: string; source: string }[]>;
  };
  const bag = any.cluesOf.get(clientId) ?? [];
  for (const id of ids) {
    if (bag.some((c) => c.id === id)) continue;
    const clue = CLUES[id as keyof typeof CLUES];
    if (!clue) throw new Error(`unknown clue ${id}`);
    bag.push(clue);
  }
  any.cluesOf.set(clientId, bag);
}

const CHAR_2: Seat[] = [
  { clientId: "host", characterId: "char_lily" },
  { clientId: "p2", characterId: "char_edith" },
];

const CHAR_6: Seat[] = [
  { clientId: "host", characterId: "char_lily" },
  { clientId: "p2", characterId: "char_arthur" },
  { clientId: "p3", characterId: "char_edith" },
  { clientId: "p4", characterId: "char_guy" },
  { clientId: "p5", characterId: "char_nora" },
  { clientId: "p6", characterId: "char_martin" },
];

{
  const compiled = compileScenario(clearAirScenario);
  check(compiled.projectId === "clear-air", "project id");
  check(compiled.playersMin === 2 && compiled.playersMax === 6, "player range 2–6");
  check(compiled.characters.length === 7, "7 characters");
  check(
    Object.keys(compiled.graph.locations).length === 38,
    `38 locations (got ${Object.keys(compiled.graph.locations).length})`,
  );
  check(compiled.deductions.length === 20, `20 deductions (got ${compiled.deductions.length})`);
  check(compiled.deductions.filter((d) => d.truth === true).length === 12, "12 true deductions");
  check(compiled.deductions.filter((d) => d.truth === false).length === 8, "8 false deductions");
  const endingIdsUnique = new Set(compiled.endings.map((e) => e.id));
  check(endingIdsUnique.size === 5, `5 ending ids (got ${endingIdsUnique.size})`);
  const npcKeys = new Set<string>();
  for (const loc of Object.values(compiled.graph.locations)) {
    for (const n of loc.npcs ?? []) npcKeys.add(n.npcKey || n.id);
  }
  check(npcKeys.size === 18, `18 NPCs (got ${npcKeys.size})`);
}

function finishWith(seats: Seat[], flags: string[], expectId: string, label: string) {
  const { eng, host } = makeEngine(seats);
  const ids = seats.map((s) => s.clientId);
  closeRound(eng, host, ids);
  forceFlags(eng, flags);
  closeRound(eng, host, ids);
  const ends = endingIds(eng, host);
  const phase = eng.snapshotFor(host).phase;
  check(ends.includes(expectId) && phase === "ended", `${label} (${ends.join(",") || "none"}, ${phase})`);
}

function playChoirByDeadline(seats: Seat[]) {
  const { eng, host } = makeEngine(seats);
  const ids = seats.map((s) => s.clientId);
  forceCounters(eng, { cnt_launch_deadline: 2 });
  closeRound(eng, host, ids);
  closeRound(eng, host, ids);
  const ends = endingIds(eng, host);
  const phase = eng.snapshotFor(host).phase;
  check(
    ends.includes("end_common_choir") && phase === "ended",
    `common choir by deadline (${ends.join(",") || "none"}, ${phase})`,
  );
}

/** Opening path: inspect, talk, and move with only legal intents. */
function playOpening(seats: Seat[], label: string) {
  const { eng, host } = makeEngine(seats);
  const ids = seats.map((s) => s.clientId);
  for (let r = 0; r < 4; r += 1) {
    dismissEncounters(eng, ids);
    const snap = eng.snapshotFor(host);
    check(snap.phase === "planning", `${label} round ${r + 1} still in play (${snap.phase})`);
    if (snap.phase !== "planning") return eng;
    const opts = snap.availableActions ?? [];
    check(opts.length > 0, `${label} round ${r + 1} has actions`);
    const inspect = opts.find((o) => o.intent?.type === "inspect");
    const talk = opts.find((o) => o.intent?.type === "talk");
    const move = opts.find((o) => o.intent?.type === "move");
    const pick = inspect ?? talk ?? move;
    if (pick?.intent) {
      const acted = eng.submitIntent(host, pick.intent);
      check(acted.ok, `${label} round ${r + 1} action accepted`);
    } else {
      eng.submitIntent(host, { type: "wait" });
    }
    for (const id of ids) {
      if (id === host) continue;
      eng.submitIntent(id, { type: "wait" });
    }
  }
  const end = eng.snapshotFor(host);
  check(end.phase === "planning" || end.phase === "ended", `${label} opening did not soft-lock (${end.phase})`);
  check((end.availableActions ?? []).length > 0 || end.phase === "ended", `${label} still has a legal action`);
  return eng;
}

function playFalseMerrow() {
  const { eng, host } = makeEngine(CHAR_2);
  const before = countersOf(eng).cnt_launch_deadline ?? 24;
  grantHeldClues(eng, host, ["clue_main_forged_timesheets", "clue_main_acoustic_pipes"]);
  check(eng.submitIntent(host, { type: "board_open" }).ok, "open board for false Merrow");
  check(
    eng.submitIntent(host, { type: "board_place", clueId: "clue_main_forged_timesheets" }).ok,
    "place timesheets",
  );
  check(
    eng.submitIntent(host, { type: "board_place", clueId: "clue_main_acoustic_pipes" }).ok,
    "place acoustic pipes",
  );
  const presented = eng.submitIntent(host, {
    type: "board_conclude",
    deductionId: "ded_false_merrow_mastermind",
  });
  check(presented.ok, `present false Merrow (${presented.ok ? "ok" : (presented as { error?: string }).error})`);
  const after = countersOf(eng).cnt_launch_deadline;
  check(after === before - 2, `false Merrow shortens deadline ${before}→${after}`);
  const flags = (eng as unknown as { flags: Record<string, boolean> }).flags;
  check(flags.false_merrow_blamed === true, "false_merrow_blamed is set by the board");
}

function finishParty(seats: Seat[], label: string) {
  const eng = playOpening(seats, label);
  const host = seats[0]!.clientId;
  const ids = seats.map((s) => s.clientId);
  forceFlags(eng, ["end_trigger_silence_deal"]);
  closeRound(eng, host, ids);
  const ends = endingIds(eng, host);
  check(
    ends.includes("end_deal_with_silence") && eng.snapshotFor(host).phase === "ended",
    `${label} party finishes (${ends.join(",") || "none"})`,
  );
}

function setLoc(eng: TurnEngine, clientId: string, loc: string) {
  (eng as unknown as { locationOf: Map<string, string> }).locationOf.set(clientId, loc);
}

function playBetrayalSabotage() {
  const seats: Seat[] = [
    { clientId: "host", characterId: "char_lily" },
    { clientId: "p2", characterId: "char_edith" },
  ];
  const { eng, host } = makeEngine(seats);
  const ids = seats.map((s) => s.clientId);
  closeRound(eng, host, ids);
  forceFlags(eng, ["crane_neutralized", "unlock_und_resonator_chamber"]);
  for (const id of ids) setLoc(eng, id, "und_resonator_chamber");
  const choirId = "pr_ent_glass_choir_und_resonator_chamber";
  const opened = eng.openEncounter(host, choirId);
  check(opened.ok, `betrayal: open choir (${opened.ok ? "ok" : (opened as { error?: string }).error})`);
  const enc = eng.snapshotFor(host).pendingEncounter;
  const silence = enc?.choices.find((c) => c.id === "silence" && !c.locked);
  check(Boolean(silence), "betrayal: silence choice open after crane");
  if (!silence || !enc) return;
  const propose = eng.submitIntent(host, {
    type: "encounter",
    presenceId: enc.presenceId,
    choiceId: "silence",
  });
  check(propose.ok, "betrayal: propose silence");
  const prop = eng.snapshotFor(host).finaleProposal;
  check(Boolean(prop?.ruleText?.includes("Единогласие")), "betrayal: vote UI rule mentions unanimity");
  check((prop?.ayesNeeded ?? 0) === 2, `betrayal: ayesNeeded=2 (got ${prop?.ayesNeeded})`);
  const nayBlock = eng.submitIntent("p2", { type: "finale_vote", vote: "nay" });
  check(nayBlock.ok, "betrayal: nay accepted");
  check(!eng.snapshotFor(host).finaleProposal, "betrayal: nay clears proposal");
  check(eng.snapshotFor(host).phase !== "ended", "betrayal: nay does not end game");
  const nayMem = (eng.snapshotFor(host).myMemories ?? []).concat(
    ...(eng.snapshotFor(host).myPopups ?? []).map((p) => ({ title: p.title, body: p.body })),
  );
  // Popups may still hold the rejection text
  const nayPop = (eng.snapshotFor(host).myPopups ?? []).some((p) =>
    /против:\s*.*эдит|эдит.*против/i.test(`${p.title} ${p.body}`),
  );
  const nayText = (eng.snapshotFor(host).myPopups ?? [])
    .map((p) => `${p.title} ${p.body}`)
    .join("\n");
  check(
    /против:/i.test(nayText) && /эдит|карвер/i.test(nayText),
    `betrayal: nay names the against voter (${nayText.slice(0, 120)})`,
  );
  void nayMem;
  void nayPop;

  // Re-propose and betray → blast swap
  eng.openEncounter(host, choirId);
  const enc2 = eng.snapshotFor(host).pendingEncounter;
  check(Boolean(enc2?.choices.some((c) => c.id === "silence" && !c.locked)), "betrayal: silence still available");
  eng.submitIntent(host, {
    type: "encounter",
    presenceId: enc2!.presenceId,
    choiceId: "silence",
  });
  const betray = eng.submitIntent("p2", { type: "finale_vote", vote: "betray" });
  check(betray.ok, "betrayal: betray vote accepted");
  const flags = (eng as unknown as { flags: Record<string, boolean> }).flags;
  check(flags.finale_betrayed === true, "betrayal: finale_betrayed flag");
  check(flags.silence_vetoed === true, "betrayal: silence_vetoed flag");
  check(flags.end_trigger_blast === true, "betrayal: blast trigger set");
  const ends = endingIds(eng, host);
  check(
    ends.includes("end_cost_of_stopping") && eng.snapshotFor(host).phase === "ended",
    `betrayal: ends in blast not silence (${ends.join(",") || "none"})`,
  );
  const mem = eng.snapshotFor(host).myMemories ?? [];
  check(
    mem.some((m) => /план сорвал|контур рванул|сорвался/i.test(`${m.title} ${m.body}`)),
    "betrayal: in-world failure memory present",
  );
  const end = eng.snapshotFor(host).ending;
  check(Boolean(end?.betrayal), "betrayal: ending reveals betrayer");
  check(
    /эдит/i.test(end?.betrayal?.name ?? "") && Boolean(end?.betrayal?.role),
    `betrayal: ending names Edith (${end?.betrayal?.name} / ${end?.betrayal?.role})`,
  );
  check(
    /эдит/i.test(end?.body ?? ""),
    "betrayal: ending body includes betrayer identity",
  );
}

console.log("clear-air solvability tests…");
finishWith(CHAR_2, ["end_trigger_morning", "node1_tower_disabled", "crane_neutralized"], "end_morning_tussock", "morning ending");
finishWith(CHAR_2, ["end_trigger_mi9"], "end_hidden_price", "MI9 ending");
finishWith(CHAR_2, ["end_trigger_silence_deal"], "end_deal_with_silence", "silence ending");
finishWith(CHAR_2, ["end_trigger_blast"], "end_cost_of_stopping", "blast ending");
playChoirByDeadline(CHAR_2);
finishParty(CHAR_2, "2-player");
finishParty(CHAR_6, "6-player");
playFalseMerrow();
playBetrayalSabotage();

console.log(`clear-air: ${passes} passed, ${fails.length} failed`);
if (fails.length) {
  for (const f of fails) console.error(" -", f);
  process.exit(1);
}
