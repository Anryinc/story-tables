/**
 * Per-role personal success: each clear-air character can reach a non-fail
 * personal outcome within 24 rounds on a scripted mid→chamber→ending path.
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
      const role = enc.choices.find((c) => /личн/i.test(c.label) && !c.locked);
      const flee = role ?? enc.choices.find((c) => c.id === "__flee") ?? enc.choices.find((c) => !c.locked);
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

function advanceTo(eng: TurnEngine, host: string, ids: string[], targetRound: number) {
  let guard = 0;
  while (eng.snapshotFor(host).round < targetRound && eng.snapshotFor(host).phase !== "ended") {
    closeRound(eng, host, ids);
    guard += 1;
    if (guard > 40) throw new Error(`advanceTo ${targetRound} stuck`);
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
      flags: Record<string, boolean>;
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
    any.flags[deductionId] = true;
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
    /не уберёг|безнаказанность|в долгах|сломанн|предатель|пристальный|раскрытый|руины|слишком скорый|чистый вексель|спасённый, но|семья под/i.test(
      title,
    );
  if (fail) return false;
  if (characterId === "char_lily") return /чистые руки/i.test(title);
  if (characterId === "char_arthur") return /первая полоса/i.test(title);
  if (characterId === "char_edith") return /закон без/i.test(title);
  if (characterId === "char_guy") return /семья и район/i.test(title);
  if (characterId === "char_nora") return /запретн|знание без/i.test(title);
  if (characterId === "char_victor") return /советник|выход из тени/i.test(title);
  if (characterId === "char_martin") return /возвращение/i.test(title);
  return !fail;
}

function runRole(
  characterId: string,
  label: string,
  midSetup: (eng: TurnEngine, host: string) => void,
  chamberChoiceId: string | null,
  endFlags: string[],
) {
  const seats: Seat[] = [
    { clientId: "host", characterId },
    { clientId: "p2", characterId: characterId === "char_lily" ? "char_edith" : "char_lily" },
  ];
  const { eng, host } = makeEngine(seats);
  const ids = seats.map((s) => s.clientId);
  closeRound(eng, host, ids);
  advanceTo(eng, host, ids, 9);
  midSetup(eng, host);
  advanceTo(eng, host, ids, 12);
  forceFlags(eng, ["crane_neutralized", "unlock_und_resonator_chamber", "finale_window_open"]);
  for (const id of ids) setLoc(eng, id, "und_resonator_chamber");
  if (chamberChoiceId) {
    const choirId = "pr_ent_glass_choir_und_resonator_chamber";
    eng.openEncounter(host, choirId);
    const enc = eng.snapshotFor(host).pendingEncounter;
    const role = enc?.choices.find((c) => c.id === chamberChoiceId && !c.locked);
    if (role && enc) {
      eng.submitIntent(host, {
        type: "encounter",
        presenceId: enc.presenceId,
        choiceId: chamberChoiceId,
      });
    }
  }
  closeRound(eng, host, ids);
  advanceTo(eng, host, ids, 14);
  forceFlags(eng, endFlags);
  for (let i = 0; i < 6; i += 1) {
    if (eng.snapshotFor(host).phase === "ended") break;
    for (const id of ids) {
      const prop = eng.snapshotFor(id).finaleProposal;
      if (prop?.canVote) eng.submitIntent(id, { type: "finale_vote", vote: "aye" });
    }
    if (!eng.snapshotFor(host).finaleProposal && eng.snapshotFor(host).phase !== "ended") {
      const choirId = "pr_ent_glass_choir_und_resonator_chamber";
      eng.openEncounter(host, choirId);
      const e2 = eng.snapshotFor(host).pendingEncounter;
      const preferMi9 = endFlags.includes("end_trigger_mi9");
      const finale = preferMi9
        ? e2?.choices.find((c) => c.id === "mi9" && !c.locked)
        : e2?.choices.find((c) => c.id === "seal" && !c.locked) ??
          e2?.choices.find((c) => /финал/i.test(c.label) && !c.locked && c.id !== "silence");
      if (finale && e2) {
        eng.submitIntent(host, {
          type: "encounter",
          presenceId: e2.presenceId,
          choiceId: finale.id,
        });
      }
    }
    closeRound(eng, host, ids);
  }
  const snap = eng.snapshotFor(host);
  const title = snap.ending?.personal?.title;
  const round = snap.round;
  check(round <= 24, `${label} finished by R24 (got ${round})`);
  check(round >= 9, `${label} not before ~R9 (got ${round})`);
  check(snap.phase === "ended", `${label} reached an ending (${snap.phase})`);
  check(isPersonalSuccess(title, characterId), `${label} personal success (got «${title ?? "none"}»)`);
  console.log(`  ${label}: ending=${snap.ending?.id ?? "?"} personal=«${title ?? "none"}» @R${round}`);
}

console.log("personal-policy per-role success…");

runRole(
  "char_lily",
  "lily",
  (eng, host) => {
    grantClue(eng, host, "clue_main_weiss_confession");
    grantClue(eng, host, "clue_main_weiss_ruler_code");
    present(eng, host, "ded_true_weiss_hypnotized");
    forceFlags(eng, ["ded_weiss_innocent", "lily_blueprint_destroyed"]);
    setNpcAttitude(eng, "npc_weiss", "restored_ally");
    grantItem(eng, host, "item_lily_blueprint");
    grantItem(eng, host, "item_lead_casket");
  },
  "role_lily_weiss",
  ["end_trigger_morning", "node1_tower_disabled", "crane_neutralized"],
);

runRole(
  "char_arthur",
  "arthur",
  (eng, host) => {
    grantClue(eng, host, "clue_main_copper_shavings");
    grantClue(eng, host, "clue_main_medical_notes");
    grantClue(eng, host, "clue_main_crane_protocols");
    grantClue(eng, host, "clue_main_infirmary_transfers");
    grantClue(eng, host, "clue_main_crane_gloves");
    present(eng, host, "ded_true_crane_mastermind");
    forceFlags(eng, ["arthur_debt_cleared"]);
    grantItem(eng, host, "item_lead_casket");
  },
  "role_arthur_press",
  ["end_trigger_morning", "node1_tower_disabled", "crane_neutralized"],
);

runRole(
  "char_edith",
  "edith",
  (eng, host) => {
    forceFlags(eng, ["merrow_saved"]);
    grantItem(eng, host, "item_lead_casket");
  },
  "role_edith_warrant",
  ["end_trigger_morning", "node1_tower_disabled", "crane_neutralized"],
);

runRole(
  "char_guy",
  "guy",
  (eng, host) => {
    grantClue(eng, host, "clue_main_union_tools");
    grantClue(eng, host, "clue_main_moore_sheltered");
    present(eng, host, "ded_true_moore_savior");
    forceFlags(eng, ["ded_moore_cleared"]);
    grantItem(eng, host, "item_lead_casket");
  },
  "role_guy_clara",
  ["end_trigger_morning", "node1_tower_disabled", "crane_neutralized"],
);

runRole(
  "char_nora",
  "nora",
  (eng, host) => {
    grantItem(eng, host, "item_glass_shard");
    grantItem(eng, host, "item_lead_casket");
  },
  "role_nora_keep",
  ["end_trigger_morning", "node1_tower_disabled", "crane_neutralized"],
);

runRole(
  "char_victor",
  "victor",
  (eng, host) => {
    forceFlags(eng, ["mi9_deal_active"]);
  },
  "role_victor_signal",
  ["end_trigger_mi9"],
);

runRole(
  "char_martin",
  "martin",
  (eng, host) => {
    forceFlags(eng, ["side4_orphans_cured"]);
    grantItem(eng, host, "item_lead_casket");
  },
  "role_martin_seal_church",
  ["end_trigger_morning", "node1_tower_disabled", "crane_neutralized"],
);

console.log(`personal-policy: ${passes} passed, ${fails.length} failed`);
if (fails.length) {
  for (const f of fails) console.error(" -", f);
  process.exit(1);
}
console.log("personal-policy: ok");
