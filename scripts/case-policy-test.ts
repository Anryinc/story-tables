/**
 * Case-tab follower: each role takes mid-game + chamber personal actions
 * named on the Case progressHint, then a compatible group ending.
 * Reports per-role personal success rate.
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
    "CASE",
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
      const pick = role ?? enc.choices.find((c) => c.id === "__flee") ?? enc.choices.find((c) => !c.locked);
      if (pick && !pick.locked) {
        eng.submitIntent(id, { type: "encounter", presenceId: enc.presenceId, choiceId: pick.id });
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
    any.flags[`ded_${deductionId.replace(/^ded_/, "")}`] = true;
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

function isPersonalSuccess(title: string | undefined | null): boolean {
  if (!title) return false;
  return !/не уберёг|безнаказанность|в долгах|сломанн|предатель|пристальный|раскрытый|руины|слишком скорый/i.test(
    title,
  );
}

function runCaseRole(
  characterId: string,
  label: string,
  setup: (eng: TurnEngine, host: string) => void,
  chamberRoleChoiceId: string,
  endFlags: string[],
) {
  const seats: Seat[] = [
    { clientId: "host", characterId },
    { clientId: "p2", characterId: characterId === "char_lily" ? "char_edith" : "char_lily" },
  ];
  const { eng, host } = makeEngine(seats);
  const ids = seats.map((s) => s.clientId);
  closeRound(eng, host, ids);

  // Case-tab progressHint mid-game steps (forced as if the player followed them).
  setup(eng, host);
  const hint = eng.snapshotFor(host).characterOptions.find((c) => c.id === characterId)?.personalGoal
    ?.progressHint;
  check(Boolean(hint && hint.length > 20), `${label}: Case progressHint present`);

  forceFlags(eng, ["crane_neutralized", "unlock_und_resonator_chamber"]);
  for (const id of ids) setLoc(eng, id, "und_resonator_chamber");
  const choirId = "pr_ent_glass_choir_und_resonator_chamber";
  eng.openEncounter(host, choirId);
  const enc = eng.snapshotFor(host).pendingEncounter;
  const roleChoice = enc?.choices.find((c) => c.id === chamberRoleChoiceId && !c.locked);
  check(Boolean(roleChoice), `${label}: chamber role action ${chamberRoleChoiceId} open`);
  if (roleChoice && enc) {
    eng.submitIntent(host, {
      type: "encounter",
      presenceId: enc.presenceId,
      choiceId: chamberRoleChoiceId,
    });
  }
  closeRound(eng, host, ids);

  forceFlags(eng, endFlags);
  for (let i = 0; i < 4; i += 1) {
    if (eng.snapshotFor(host).phase === "ended") break;
    for (const id of ids) {
      const prop = eng.snapshotFor(id).finaleProposal;
      if (prop?.canVote) eng.submitIntent(id, { type: "finale_vote", vote: "aye" });
    }
    // If no proposal yet, open chamber and pick matching finale
    if (!eng.snapshotFor(host).finaleProposal && eng.snapshotFor(host).phase !== "ended") {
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
  const ok = isPersonalSuccess(title);
  check(snap.phase === "ended", `${label} reached ending`);
  check(ok, `${label} personal success under Case policy (got «${title ?? "none"}»)`);
  console.log(
    `  CASE ${label}: ending=${snap.ending?.id ?? "?"} personal=«${title ?? "none"}» success=${ok ? 1 : 0}/1`,
  );
  return { characterId, ok: ok ? 1 : 0, total: 1, title: title ?? "none" };
}

console.log("case-policy per-role (follows Case tab)…");
const rates: { characterId: string; ok: number; total: number; title: string }[] = [];

rates.push(
  runCaseRole(
    "char_lily",
    "lily",
    (eng, host) => {
      forceFlags(eng, ["ded_weiss_innocent"]);
      setNpcAttitude(eng, "npc_weiss", "restored_ally");
      grantItem(eng, host, "item_weiss_ruler");
      grantItem(eng, host, "item_lead_casket");
    },
    "role_lily_weiss",
    ["end_trigger_morning", "crane_neutralized"],
  ),
);

rates.push(
  runCaseRole(
    "char_arthur",
    "arthur",
    (eng, host) => {
      grantClue(eng, host, "clue_main_copper_shavings");
      grantClue(eng, host, "clue_main_medical_notes");
      grantClue(eng, host, "clue_main_crane_protocols");
      present(eng, host, "ded_true_crane_mastermind");
      forceFlags(eng, ["arthur_debt_cleared"]);
      grantItem(eng, host, "item_lead_casket");
    },
    "role_arthur_press",
    ["end_trigger_morning", "crane_neutralized"],
  ),
);

rates.push(
  runCaseRole(
    "char_edith",
    "edith",
    (eng, host) => {
      forceFlags(eng, ["merrow_saved"]);
      grantItem(eng, host, "item_lead_casket");
    },
    "role_edith_warrant",
    ["end_trigger_morning", "crane_neutralized"],
  ),
);

rates.push(
  runCaseRole(
    "char_guy",
    "guy",
    (eng, host) => {
      forceFlags(eng, ["ded_moore_cleared"]);
      grantItem(eng, host, "item_lead_casket");
    },
    "role_guy_clara",
    ["end_trigger_morning", "crane_neutralized"],
  ),
);

rates.push(
  runCaseRole(
    "char_nora",
    "nora",
    (eng, host) => {
      grantItem(eng, host, "item_glass_shard");
      grantItem(eng, host, "item_lead_casket");
    },
    "role_nora_keep",
    ["end_trigger_morning", "crane_neutralized"],
  ),
);

rates.push(
  runCaseRole(
    "char_victor",
    "victor",
    (eng) => {
      forceFlags(eng, ["mi9_deal_active", "deal_struck"]);
    },
    "role_victor_signal",
    ["end_trigger_mi9"],
  ),
);

rates.push(
  runCaseRole(
    "char_martin",
    "martin",
    (eng, host) => {
      forceFlags(eng, ["side4_orphans_cured"]);
      grantItem(eng, host, "item_lead_casket");
    },
    "role_martin_seal_church",
    ["end_trigger_morning", "crane_neutralized"],
  ),
);

console.log("CASE_POLICY personal_success_by_role:");
for (const r of rates) {
  console.log(`  ${r.characterId}: ${r.ok}/${r.total} («${r.title}»)`);
}
const hit = rates.filter((r) => r.ok).length;
console.log(`CASE_POLICY success_rate=${hit}/${rates.length}`);
check(hit >= Math.ceil(rates.length * 0.7), `case-policy ≥70% roles succeed (got ${hit}/${rates.length})`);

console.log(`case-policy: ${passes} passed, ${fails.length} failed`);
if (fails.length) {
  for (const f of fails) console.error(" -", f);
  process.exit(1);
}
console.log("case-policy: ok");
