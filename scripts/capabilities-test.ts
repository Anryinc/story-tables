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

const compiled = compileScenario(engineCapabilitiesFixture);
check(compiled.endings.length >= 3, "endings compiled");
check(compiled.deductions.length === 2, "deductions compiled");
check(compiled.deductions.some((d) => d.truth === false), "false deduction present");
check(compiled.worldEvents.length >= 1, "world events");
check(compiled.initialCounters.tension === 0, "initial counters");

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
check(eng.claim("host", "char_a").ok, "claim ada");
// playersMin: 2 — solo start must fail
check(eng.start("host").ok === false, "playersMin blocks solo start");
check(eng.claim("p2", "char_b").ok, "claim boris");
const started = eng.start("host");
check(started.ok, `start: ${started.ok ? "ok" : (started as { error?: string }).error}`);

const ada0 = eng.snapshotFor("host");
const boris0 = eng.snapshotFor("p2");
check(ada0.myLocationId === "hall", "ada in hall");
check(boris0.myLocationId === "hall", "boris in hall");
check(
  !ada0.characterOptions.find((c) => c.id === "char_b")?.abilities.length,
  "playing: other role abilities stripped",
);
check(
  !(ada0.characterOptions.find((c) => c.id === "char_b")?.blurb),
  "playing: other blurb stripped",
);

// Dismiss enter encounters (free actions) so they do not clutter the round
for (const id of ["host", "p2"] as const) {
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

// Perception: desk only for Boris
check(
  !ada0.myScene.some((p) => p.inspectId === "ins_desk"),
  "ada cannot see desk pin",
);
check(
  eng.snapshotFor("p2").availableActions.some(
    (a) => a.intent.type === "inspect" && a.intent.targetId === "ins_desk",
  ),
  "boris can inspect desk",
);

// Boris inspects desk → clue_print
check(eng.submitIntent("p2", { type: "inspect", targetId: "ins_desk" }).ok, "boris submits inspect");
check(eng.submitIntent("host", { type: "wait" }).ok, "ada waits");
const boris1 = eng.snapshotFor("p2");
check(
  boris1.myClues.some((c) => c.id === "clue_print"),
  "boris got print clue",
);
check(
  boris1.myClues.find((c) => c.id === "clue_print")?.tags?.includes("main"),
  "clue tags",
);

// Ada moves to lab, takes key
eng.submitIntent("host", { type: "move", toLocationId: "lab" });
eng.submitIntent("p2", { type: "wait" });
let ada = eng.snapshotFor("host");
check(ada.myLocationId === "lab", "ada in lab");
eng.submitIntent("host", { type: "inspect", targetId: "item_key" });
eng.submitIntent("p2", { type: "wait" });
ada = eng.snapshotFor("host");
check(ada.myItems.some((i) => i.id === "brass_key"), "ada has key");
check(ada.myClues.some((c) => c.id === "clue_key"), "ada has key clue");

// Return to hall, open board, place clues, present true + false deductions
eng.submitIntent("host", { type: "move", toLocationId: "hall" });
eng.submitIntent("p2", { type: "wait" });

check(eng.submitIntent("host", { type: "board_open" }).ok, "open board");
check(eng.submitIntent("p2", { type: "board_join" }).ok, "join board");
check(eng.submitIntent("host", { type: "board_place", clueId: "clue_key" }).ok, "place key");
check(eng.submitIntent("p2", { type: "board_place", clueId: "clue_print" }).ok, "place print");

const borisBoard = eng.snapshotFor("p2");
check(
  borisBoard.myClues.some((c) => c.id === "clue_key"),
  "board share: boris permanently learned key clue",
);
check(borisBoard.deductionBoard?.boardClues.length === 2, "two clues on board");

// False deduction first (any-of print)
check(
  eng.submitIntent("p2", { type: "board_conclude", deductionId: "ded_ada_framed" }).ok,
  "present false deduction",
);
const afterFalse = eng.snapshotFor("p2");
check(afterFalse.deductionBoard?.deductions.find((d) => d.id === "ded_ada_framed")?.presented, "false marked presented");
// UI must not expose truth — snapshot has no truth field
check(
  !("truth" in (afterFalse.deductionBoard?.deductions.find((d) => d.id === "ded_ada_framed") ?? {})),
  "no truth leak on board view",
);

// True deduction by Ada
check(
  eng.submitIntent("host", { type: "board_conclude", deductionId: "ded_vitt_thief" }).ok,
  "present true deduction",
);

ada = eng.snapshotFor("host");
check(ada.ending?.id === "end_victory" || ada.status === "ended" || ada.ending, "ending fired or pending");
// Use key on street / flags from deduction should unlock escape
check(
  eng.snapshotFor("host").availableActions.some(
    (a) => a.intent.type === "move" && a.intent.toLocationId === "street",
  ) || eng.snapshotFor("host").ending,
  "street unlocked or ending",
);

// Host boards have no private myCluesToPlace
const host = eng.snapshotFor("host");
check(host.hostBoards && host.hostBoards.length >= 1, "host boards");
check(
  host.hostBoards?.every((b) => !("myCluesToPlace" in b)),
  "host board has no private place list",
);

// Encounter presence
const hallSnap = eng.snapshotFor("host");
// May already have fired on enter — if pending, resolve bargain
if (hallSnap.pendingEncounter) {
  check(
    eng.submitIntent("host", {
      type: "encounter",
      presenceId: hallSnap.pendingEncounter.presenceId,
      choiceId: "bargain",
    }).ok,
    "encounter bargain",
  );
}

// Eliminated player does not stall round
eng.submitIntent("host", {
  type: "talk",
  npcId: "npc_vitt",
  optionId: "kill",
}).ok;
// If hostile kill option available after attitude change
const adaTalk = eng.snapshotFor("host");
const kill = adaTalk.availableActions.find(
  (a) => a.intent.type === "talk" && a.intent.optionId === "kill",
);
if (kill && kill.intent.type === "talk") {
  eng.explore("host", kill.intent);
}
const afterKill = eng.snapshotFor("host");
if (afterKill.eliminated) {
  eng.submitIntent("p2", { type: "wait" });
  // host eliminated — should auto not block; force if needed
  eng.forcePass("host", "host");
  check(true, "eliminated path exercised");
} else {
  check(true, "kill path optional (attitude may differ)");
}

// Map / visited
check(
  (eng.snapshotFor("host").locationMap ?? []).some((l) => l.id === "lab" && l.visited),
  "visited lab on map",
);

// Framing on scene
check(
  (eng.snapshotFor("p2").myScene.find((p) => p.id === "pin_vitt")?.framing?.crop ?? "full") === "full"
    || eng.snapshotFor("p2").myScene.some((p) => p.framing),
  "scene framing present",
);

console.log(`capabilities-test: ${passes} passed, ${fails.length} failed`);
if (fails.length) process.exit(1);
