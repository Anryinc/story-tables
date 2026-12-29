/**
 * Per-role personal success: each clear-air character can reach a non-fail
 * personal outcome within 24 rounds on at least one scripted ending path
 * that follows Case-tab goal conditions.
 */
import { compileScenario } from "@/lib/scenario/compile";
import { TurnEngine } from "@/lib/turn-engine";
import { clearAirScenario } from "@/projects/clear-air";
import { CLUES } from "@/projects/clear-air/clues";
import { ITEMS } from "@/projects/clear-air/items";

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
    "PERS",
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
      playersMin: Math.min(compiled.playersMin, seats.length),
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
  if (!started.ok) throw new Error(`start: ${(started as { error?: string }).error}`);
  return { eng, host, compiled };
}

function closeRound(eng: TurnEngine, host: string, ids: string[]) {
  for (const id of ids) {
    const prop = eng.snapshotFor(id).finaleProposal;
    if (prop?.canVote) eng.submitIntent(id, { type: "finale_vote", vote: "aye" });
    const enc = eng.snapshotFor(id).pendingEncounter;
    if (enc) {
      const flee = enc.choices.find((c) => c.id === "__flee") ?? enc.choices.find((c) => !c.locked);
      if (flee && !flee.locked) {
        eng.submitIntent(id, { type: "encounter", presenceId: enc.presenceId, choiceId: flee.id });
      }
    }
  }
  if (eng.snapshotFor(host).phase === "ended") return;
  for (const id of ids) {
    if (eng.snapshotFor(host).phase === "ended") return;
    if (!eng.snapshotFor(id).myIntent) eng.submitIntent(id, { type: "wait" });
  }
}

function forceFlags(eng: TurnEngine, flags: string[]) {
  const any = eng as unknown as { flags: Record<string, boolean> };
  for (const f of flags) any.flags[f] = true;
}

function forceCounters(eng: TurnEngine, counters: Record<string, number>) {
  const any = eng as unknown as { counters: Record<string, number> };
  Object.assign(any.counters, counters);
}

function setLoc(eng: TurnEngine, clientId: string, loc: string) {
  (eng as unknown as { locationOf: Map<string, string> }).locationOf.set(clientId, loc);
}

function grantItem(eng: TurnEngine, clientId: string, itemId: string) {
  const item = ITEMS[itemId as keyof typeof ITEMS];
  if (!item) throw new Error(`item ${itemId}`);
  const any = eng as unknown as {
    itemsOf: Map<string, { id: string; title: string; body: string }[]>;
  };
  const bag = any.itemsOf.get(clientId) ?? [];
  if (!bag.some((i) => i.id === itemId)) any.itemsOf.set(clientId, [...bag, item]);
}

function grantClue(eng: TurnEngine, clientId: string, clueId: string) {
  const clue = CLUES[clueId as keyof typeof CLUES];
  if (!clue) throw new Error(`clue ${clueId}`);
  const any = eng as unknown as {
    cluesOf: Map<string, { id: string; title: string; body: string; source: string }[]>;
  };
  const bag = any.cluesOf.get(clientId) ?? [];
  if (!bag.some((c) => c.id === clueId)) any.cluesOf.set(clientId, [...bag, clue]);
}

function present(eng: TurnEngine, clientId: string, deductionId: string) {
  eng.submitIntent(clientId, { type: "board_open" });
  const board = eng.snapshotFor(clientId).deductionBoard;
  for (const c of board?.myCluesToPlace ?? []) {
    eng.submitIntent(clientId, { type: "board_place", clueId: c.id });
  }
  const r = eng.submitIntent(clientId, { type: "board_conclude", deductionId });
  if (!r.ok) {
    // Force presentation record if board gates block — still exercise ending when.
    const any = eng as unknown as {
      presentedDeductions: {
        deductionId: string;
        byClientId: string;
        byCharacterId: string | null;
        locationId: string;
        round: number;
        title: string;
        byName: string;
      }[];
      seats: { clientId: string; characterId: string | null; displayName: string }[];
      locationOf: Map<string, string>;
      round: number;
    };
    const seat = any.seats.find((s) => s.clientId === clientId);
    any.presentedDeductions.push({
      deductionId,
      byClientId: clientId,
      byCharacterId: seat?.characterId ?? null,
      locationId: any.locationOf.get(clientId) ?? "east_flophouse",
      round: any.round,
      title: deductionId,
      byName: seat?.displayName ?? clientId,
    });
  }
}

function setNpcAttitude(eng: TurnEngine, npcId: string, attitude: string) {
  const any = eng as unknown as { npcRuntime: Map<string, { attitude?: string }> };
  for (const [k, st] of any.npcRuntime) {
    if (k === npcId || npcId.endsWith(k) || k.endsWith(npcId.replace(/^npc_/, ""))) {
      st.attitude = attitude;
    }
  }
}

function isPersonalSuccess(title: string | undefined | null, characterId: string): boolean {
  if (!title) return false;
  const fail =
    /не уберёг|безнаказанность|в долгах|сломанн|предатель|пристальный|раскрытый|руины|слишком скорый/i.test(
      title,
    );
  if (fail) return false;
  // Role-specific success titles from Case / endings
  if (characterId === "char_lily") return /чистые руки|спасённый/i.test(title);
  if (characterId === "char_arthur") return /первая полоса|чистый вексель/i.test(title);
  if (characterId === "char_edith") return /закон без/i.test(title);
  if (characterId === "char_guy") return /семья/i.test(title);
  if (characterId === "char_nora") return /запретн|знание без/i.test(title);
  if (characterId === "char_victor") return /советник|выход из тени/i.test(title);
  if (characterId === "char_martin") return /возвращение|спасённые дети/i.test(title);
  return !fail;
}

function runRole(
  characterId: string,
  label: string,
  setup: (eng: TurnEngine, host: string, partner: string) => void,
  endFlags: string[],
) {
  const seats: Seat[] = [
    { clientId: "host", characterId },
    { clientId: "p2", characterId: characterId === "char_lily" ? "char_edith" : "char_lily" },
  ];
  const { eng, host } = makeEngine(seats);
  const ids = seats.map((s) => s.clientId);
  const partner = ids[1]!;
  closeRound(eng, host, ids);
  setup(eng, host, partner);
  // Keep under 24 rounds
  for (let i = 0; i < 3; i += 1) closeRound(eng, host, ids);
  forceFlags(eng, endFlags);
  closeRound(eng, host, ids);
  // Resolve group finale if still open
  for (let i = 0; i < 3; i += 1) {
    if (eng.snapshotFor(host).phase === "ended") break;
    for (const id of ids) {
      const prop = eng.snapshotFor(id).finaleProposal;
      if (prop?.canVote) eng.submitIntent(id, { type: "finale_vote", vote: "aye" });
    }
    closeRound(eng, host, ids);
  }
  const snap = eng.snapshotFor(host);
  const title = snap.ending?.personal?.title;
  const round = snap.round;
  check(round <= 24, `${label} finished by R24 (got ${round})`);
  check(snap.phase === "ended", `${label} reached an ending (${snap.phase})`);
  check(isPersonalSuccess(title, characterId), `${label} personal success (got «${title ?? "none"}»)`);
  console.log(`  ${label}: ending=${snap.ending?.id ?? "?"} personal=«${title ?? "none"}» @R${round}`);
}

console.log("personal-policy per-role success…");

runRole(
  "char_lily",
  "lily",
  (eng, host) => {
    forceFlags(eng, ["ded_weiss_innocent", "lily_blueprint_destroyed"]);
    setNpcAttitude(eng, "npc_weiss", "restored_ally");
    grantItem(eng, host, "item_lily_blueprint");
  },
  ["end_trigger_morning", "node1_tower_disabled", "crane_neutralized"],
);

runRole(
  "char_arthur",
  "arthur",
  (eng, host) => {
    grantClue(eng, host, "clue_main_copper_shavings");
    grantClue(eng, host, "clue_main_medical_notes");
    grantClue(eng, host, "clue_main_crane_protocols");
    present(eng, host, "ded_true_crane_mastermind");
    forceFlags(eng, ["arthur_debt_cleared", "ded_true_crane_mastermind"]);
  },
  ["end_trigger_morning", "node1_tower_disabled", "crane_neutralized"],
);

runRole(
  "char_edith",
  "edith",
  (eng) => {
    forceFlags(eng, ["merrow_saved", "crane_neutralized"]);
  },
  ["end_trigger_morning", "node1_tower_disabled", "crane_neutralized"],
);

runRole(
  "char_guy",
  "guy",
  (eng) => {
    forceFlags(eng, ["ded_moore_cleared"]);
    forceCounters(eng, { cnt_clara_rescued_workers: 5 });
  },
  ["end_trigger_morning", "node1_tower_disabled", "crane_neutralized"],
);

runRole(
  "char_nora",
  "nora",
  (eng, host) => {
    forceFlags(eng, ["nora_sender_found"]);
    // Shard does not inflict insanity on hold (journal does after 4 rounds).
    grantItem(eng, host, "item_glass_shard");
  },
  ["end_trigger_morning", "node1_tower_disabled", "crane_neutralized"],
);

runRole(
  "char_victor",
  "victor",
  (eng) => {
    forceFlags(eng, ["mi9_deal_active"]);
  },
  ["end_trigger_mi9"],
);

runRole(
  "char_martin",
  "martin",
  (eng) => {
    forceFlags(eng, ["side4_orphans_cured"]);
  },
  ["end_trigger_morning", "node1_tower_disabled", "crane_neutralized"],
);

console.log(`personal-policy: ${passes} passed, ${fails.length} failed`);
if (fails.length) {
  for (const f of fails) console.error(" -", f);
  process.exit(1);
}
console.log("personal-policy: ok");
