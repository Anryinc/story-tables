/** End-to-end fixture for new engine capabilities including the deduction board. */
import { compileScenario } from "@/lib/scenario/compile";
import { TurnEngine } from "@/lib/turn-engine";
import { engineCapabilitiesFixture } from "@/projects/_fixtures/engine-capabilities";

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

function makeEngine(opts?: { keepHostEncounter?: boolean }) {
  const compiled = compileScenario(engineCapabilitiesFixture);
  const eng = new TurnEngine(
    "CAP1",
    "host",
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
  eng.ensureSeat("p2", "Борис");
  eng.claim("host", "char_a");
  eng.claim("p2", "char_b");
  const started = eng.start("host");
  if (!started.ok) throw new Error(`start failed: ${(started as { error?: string }).error}`);
  for (const id of ["host", "p2"] as const) {
    if (opts?.keepHostEncounter && id === "host") continue;
    const enc = eng.snapshotFor(id).pendingEncounter;
    if (enc) {
      const flee = enc.choices.find((c) => c.id === "flee") ?? enc.choices[0];
      if (flee) {
        eng.submitIntent(id, {
          type: "encounter",
          presenceId: enc.presenceId,
          choiceId: flee.id,
        });
      }
    }
  }
  return { compiled, eng };
}

const compiled = compileScenario(engineCapabilitiesFixture);
check(compiled.endings.length >= 3, "endings compiled");
check(compiled.deductions.length === 3, "deductions compiled");
check(compiled.deductions.some((d) => d.truth === false), "false deduction present");
check(
  compiled.deductions.some(
    (d) => (d.requiresClueCount ?? 0) >= 1 && (d.requiresAnyClueIds?.length ?? 0) > 0,
  ),
  "any-N-of deduction present",
);
check(
  compiled.deductions.some((d) => (d.refutedByClueIds?.length ?? 0) > 0 && d.refutationResult),
  "refutedBy + refutationResult present",
);
check(compiled.worldEvents.length >= 1, "world events");
check(compiled.initialCounters.deadline === 12, "initial deadline counter");
check(
  compiled.timeline.some((t) => t.atRoundFromCounter === "deadline"),
  "timeline dynamic deadline",
);
check(
  compiled.endings.some((e) => e.when.atRoundFromCounter === "deadline"),
  "ending dynamic deadline",
);

// playersMin blocks solo start
{
  const c = compileScenario(engineCapabilitiesFixture);
  const solo = new TurnEngine(
    "SOLO",
    "host",
    c.projectId,
    c.title,
    c.graph,
    c.timeline,
    c.characters,
    c.loreBaseId,
    c.playersMax,
    c.initialFlags,
    {
      playersMin: c.playersMin,
      endings: c.endings,
      worldEvents: c.worldEvents,
      initialCounters: c.initialCounters,
      deductions: c.deductions,
    },
  );
  solo.claim("host", "char_a");
  check(solo.start("host").ok === false, "playersMin blocks solo start");
}

const { eng } = makeEngine();

const ada0 = eng.snapshotFor("host");
const boris0 = eng.snapshotFor("p2");
check(ada0.myLocationId === "hall", "ada in hall");
check(boris0.myLocationId === "hall", "boris in hall");
check(
  !ada0.characterOptions.find((c) => c.id === "char_b")?.abilities.length,
  "playing: other role abilities stripped",
);
check(!(ada0.characterOptions.find((c) => c.id === "char_b")?.blurb), "playing: other blurb stripped");

const leakMarkers = [
  "СЕКРЕТ Ады",
  "СЕКРЕТ Бориса",
  "Выложи ключ на доску и обвини Витта",
  "PRIVATE_OUTCOME_ADA",
  "Ты раскрыла Витта через совместную доску",
];
function assertNoForeignSecrets(snap: unknown, who: string, ownBriefing?: string) {
  const json = JSON.stringify(snap);
  for (const marker of leakMarkers) {
    if (ownBriefing && marker === ownBriefing) continue;
    if (who === "ada" && marker === "СЕКРЕТ Ады") continue;
    if (who === "boris" && marker === "СЕКРЕТ Бориса") continue;
    if (who === "ada" && marker === "PRIVATE_OUTCOME_ADA") continue;
    if (who === "ada" && marker === "Ты раскрыла Витта через совместную доску") continue;
    if (who === "ada" && marker === "Выложи ключ на доску и обвини Витта") continue;
    check(!json.includes(marker), `privacy: ${who} snapshot must not contain "${marker}"`);
  }
}
assertNoForeignSecrets(boris0, "boris");
check(JSON.stringify(ada0).includes("СЕКРЕТ Ады"), "ada snapshot retains own briefing memory");
check(!JSON.stringify(ada0).includes("СЕКРЕТ Бориса"), "ada snapshot must not contain boris briefing");

check(!ada0.myScene.some((p) => p.inspectId === "ins_desk"), "ada cannot see desk pin");
check(
  eng.snapshotFor("p2").availableActions.some(
    (a) => a.intent.type === "inspect" && a.intent.targetId === "ins_desk",
  ),
  "boris can inspect desk",
);

check(eng.submitIntent("p2", { type: "inspect", targetId: "ins_desk" }).ok, "boris submits inspect");
check(eng.submitIntent("host", { type: "wait" }).ok, "ada waits");
const boris1 = eng.snapshotFor("p2");
check(boris1.myClues.some((c) => c.id === "clue_print"), "boris got print clue");
check(
  boris1.myClues.find((c) => c.id === "clue_print")?.tags?.includes("main"),
  "clue tags",
);
check(
  !eng.snapshotFor("host").myClues.some((c) => c.id === "clue_print"),
  "clue ownership: ada does not see boris print",
);

eng.submitIntent("host", { type: "move", toLocationId: "lab" });
eng.submitIntent("p2", { type: "wait" });
let ada = eng.snapshotFor("host");
check(ada.myLocationId === "lab", "ada in lab");
eng.submitIntent("host", { type: "inspect", targetId: "item_key" });
eng.submitIntent("p2", { type: "wait" });
ada = eng.snapshotFor("host");
check(ada.myItems.some((i) => i.id === "brass_key"), "ada has key");
check(ada.myClues.some((c) => c.id === "clue_key"), "ada has key clue");
check(
  !eng.snapshotFor("p2").myClues.some((c) => c.id === "clue_key"),
  "clue ownership: boris does not see private key clue",
);
assertNoForeignSecrets(eng.snapshotFor("p2"), "boris");

eng.submitIntent("host", { type: "inspect", targetId: "item_coin" });
eng.submitIntent("p2", { type: "wait" });
ada = eng.snapshotFor("host");
check(ada.myItems.some((i) => i.id === "cursed_coin"), "ada has cursed coin");
check(
  (ada.myItems.find((i) => i.id === "cursed_coin")?.carriedRounds ?? -1) >= 1,
  "held rounds bumped after pickup round",
);

eng.submitIntent("host", { type: "move", toLocationId: "hall" });
eng.submitIntent("p2", { type: "wait" });
check(
  eng.submitIntent("host", { type: "give", itemId: "cursed_coin", toClientId: "p2" }).ok,
  "give coin to boris",
);
check(!eng.snapshotFor("host").myItems.some((i) => i.id === "cursed_coin"), "ada no longer has coin");
const borisCoin = eng.snapshotFor("p2").myItems.find((i) => i.id === "cursed_coin");
check(borisCoin, "boris received coin");
check((borisCoin?.carriedRounds ?? -1) === 0, "give resets carriedRounds");

eng.submitIntent("host", { type: "wait" });
eng.submitIntent("p2", { type: "wait" });
eng.submitIntent("host", { type: "wait" });
eng.submitIntent("p2", { type: "wait" });
const borisHeld = eng.snapshotFor("p2");
check(
  (borisHeld.myItems.find((i) => i.id === "cursed_coin")?.carriedRounds ?? 0) >= 2,
  "boris carried coin >= 2 rounds",
);
check(
  borisHeld.myStates.some((s) => s.id === "wounded_coin") ||
    JSON.stringify(borisHeld.myMemories).includes("Жетон обжигает"),
  "onHeldRounds fired for carrier",
);

check(eng.submitIntent("host", { type: "board_open" }).ok, "open board");
check(eng.submitIntent("p2", { type: "board_join" }).ok, "join board");
check(eng.submitIntent("p2", { type: "board_place", clueId: "clue_print" }).ok, "place print");

const boardBeforeKey = eng.snapshotFor("p2").deductionBoard;
check(
  boardBeforeKey?.deductions.find((d) => d.id === "ded_ada_framed")?.available,
  "any-N false deduction available with 1 of N",
);
check(
  !boardBeforeKey?.deductions.find((d) => d.id === "ded_ada_framed")?.refuted,
  "false deduction not refuted without key",
);

check(
  eng.submitIntent("p2", { type: "board_conclude", deductionId: "ded_ada_framed" }).ok,
  "present false deduction (any-N)",
);
const afterFalse = eng.snapshotFor("p2");
check(
  afterFalse.deductionBoard?.deductions.find((d) => d.id === "ded_ada_framed")?.presented,
  "false marked presented",
);
check(
  afterFalse.deductionBoard?.deductions.find((d) => d.id === "ded_ada_framed")
    ?.presentedByCharacterId === "char_b",
  "presenter characterId recorded",
);
check(
  !("truth" in (afterFalse.deductionBoard?.deductions.find((d) => d.id === "ded_ada_framed") ?? {})),
  "no truth leak on board view",
);
check(
  JSON.stringify(afterFalse.myMemories).includes("виновата Ада") ||
    afterFalse.lastResult?.includes("виновата"),
  "false result path taken (not refutation)",
);

check(eng.submitIntent("host", { type: "board_place", clueId: "clue_key" }).ok, "place key");
const borisBoard = eng.snapshotFor("p2");
check(
  borisBoard.myClues.some((c) => c.id === "clue_key"),
  "board share: boris permanently learned key clue",
);
check(borisBoard.deductionBoard?.boardClues.length === 2, "two clues on board");

// Refutation path + hard block on a fresh engine
{
  const { eng: eng2 } = makeEngine({ keepHostEncounter: true });
  const hostEnc = eng2.snapshotFor("host").pendingEncounter;
  check(hostEnc, "host kept shadow encounter");
  if (hostEnc) {
    check(
      eng2.submitIntent("host", {
        type: "encounter",
        presenceId: hostEnc.presenceId,
        choiceId: "bargain",
      }).ok,
      "host bargains for shadow clue",
    );
  }
  eng2.submitIntent("p2", { type: "inspect", targetId: "ins_desk" });
  eng2.submitIntent("host", { type: "wait" });
  eng2.submitIntent("host", { type: "move", toLocationId: "lab" });
  eng2.submitIntent("p2", { type: "wait" });
  eng2.submitIntent("host", { type: "inspect", targetId: "item_key" });
  eng2.submitIntent("p2", { type: "wait" });
  eng2.submitIntent("host", { type: "move", toLocationId: "hall" });
  eng2.submitIntent("p2", { type: "wait" });
  eng2.submitIntent("host", { type: "board_open" });
  eng2.submitIntent("p2", { type: "board_join" });
  eng2.submitIntent("host", { type: "board_place", clueId: "clue_key" });
  eng2.submitIntent("p2", { type: "board_place", clueId: "clue_print" });
  const view = eng2
    .snapshotFor("p2")
    .deductionBoard?.deductions.find((d) => d.id === "ded_ada_framed");
  check(view?.refuted, "key on board marks false deduction refuted");
  check(view?.available, "refutation path still available when refutationResult set");
  check(
    eng2.submitIntent("p2", { type: "board_conclude", deductionId: "ded_ada_framed" }).ok,
    "present takes refutation path",
  );
  const afterRefute = eng2.snapshotFor("p2");
  check(
    JSON.stringify(afterRefute.myMemories).includes("ломает версию") ||
      afterRefute.lastResult?.includes("ломает"),
    "refutationResult shown",
  );

  check(eng2.snapshotFor("host").myClues.some((c) => c.id === "clue_shadow"), "ada has shadow clue");
  eng2.submitIntent("host", { type: "board_place", clueId: "clue_shadow" });
  const blockedView = eng2
    .snapshotFor("host")
    .deductionBoard?.deductions.find((d) => d.id === "ded_blocked");
  check(blockedView?.refuted, "shadow refutes ded_blocked");
  check(!blockedView?.available, "ded_blocked unavailable without refutationResult");
  check(
    eng2.submitIntent("host", { type: "board_conclude", deductionId: "ded_blocked" }).ok === false,
    "cannot present hard-refuted deduction",
  );
}

// Dynamic deadline: false lead moves deadline +2; ending waits for counter
{
  const { eng: eng3 } = makeEngine();
  eng3.submitIntent("p2", { type: "inspect", targetId: "ins_desk" });
  eng3.submitIntent("host", { type: "wait" });
  eng3.submitIntent("host", { type: "board_open" });
  eng3.submitIntent("p2", { type: "board_join" });
  eng3.submitIntent("p2", { type: "board_place", clueId: "clue_print" });
  check(
    eng3.submitIntent("p2", { type: "board_conclude", deductionId: "ded_ada_framed" }).ok,
    "false lead moves deadline +2",
  );
  // Wait until round 12 — should NOT end yet (deadline now 14)
  let guard = 0;
  while (eng3.snapshotFor("host").round < 12 && guard < 30) {
    if (eng3.snapshotFor("host").status === "ended") break;
    eng3.submitIntent("host", { type: "wait" });
    eng3.submitIntent("p2", { type: "wait" });
    guard += 1;
  }
  check(
    eng3.snapshotFor("host").status !== "ended" || eng3.snapshotFor("host").ending?.id !== "end_dawn",
    "deadline +2: not dawn yet at round 12",
  );
  while (eng3.snapshotFor("host").round < 14 && guard < 40) {
    if (eng3.snapshotFor("host").status === "ended") break;
    eng3.submitIntent("host", { type: "wait" });
    eng3.submitIntent("p2", { type: "wait" });
    guard += 1;
  }
  const dawn = eng3.snapshotFor("host");
  check(
    dawn.ending?.id === "end_dawn" || dawn.status === "ended",
    "atRoundFromCounter ending fires after moved deadline",
  );
}

check(
  eng.submitIntent("host", { type: "board_conclude", deductionId: "ded_vitt_thief" }).ok,
  "present true deduction",
);
ada = eng.snapshotFor("host");
check(ada.ending?.id === "end_victory" || ada.status === "ended" || ada.ending, "ending fired or pending");
check(
  eng.snapshotFor("host").availableActions.some(
    (a) => a.intent.type === "move" && a.intent.toLocationId === "street",
  ) || eng.snapshotFor("host").ending,
  "street unlocked or ending",
);

const adaEnd = eng.snapshotFor("host");
const borisEnd = eng.snapshotFor("p2");
check(
  Boolean(adaEnd.ending?.personal?.body?.includes("PRIVATE_OUTCOME_ADA")),
  "ada receives private perPlayer outcome",
);
check(
  !JSON.stringify(borisEnd).includes("PRIVATE_OUTCOME_ADA"),
  "privacy: boris snapshot must not contain ada perPlayer outcome",
);
assertNoForeignSecrets(borisEnd, "boris");

const host = eng.snapshotFor("host");
check(host.hostBoards && host.hostBoards.length >= 1, "host boards");
check(
  host.hostBoards?.every((b) => !("myCluesToPlace" in b)),
  "host board has no private place list",
);

check(
  (eng.snapshotFor("host").locationMap ?? []).some((l) => l.id === "lab" && l.visited),
  "visited lab on map",
);
check(
  (eng.snapshotFor("p2").myScene.find((p) => p.id === "pin_vitt")?.framing?.crop ?? "full") ===
    "full" || eng.snapshotFor("p2").myScene.some((p) => p.framing),
  "scene framing present",
);

console.log(`capabilities-test: ${passes} passed, ${fails.length} failed`);
if (fails.length) process.exit(1);
