/**
 * Ensures every encounterChoice in clear-air (and fixture) can resolve when
 * gated open, and that leaving the room no longer yields «Нет выбора».
 */
import { compileScenario } from "@/lib/scenario/compile";
import { TurnEngine } from "@/lib/turn-engine";
import { clearAirScenario } from "@/projects/clear-air";
import { engineCapabilitiesFixture } from "@/projects/_fixtures/engine-capabilities";
import { isIdLikeClueTag, playerFacingClueTag } from "@/lib/clue-tags";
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

function makeClearAir(characterId = "char_lily") {
  const compiled = compileScenario(clearAirScenario);
  const eng = new TurnEngine(
    "ENC1",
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
  eng.ensureSeat("p2", "p2");
  eng.claim("host", characterId);
  eng.claim("p2", characterId === "char_arthur" ? "char_lily" : "char_arthur");
  const started = eng.start("host");
  if (!started.ok) throw new Error(`start: ${(started as { error?: string }).error}`);
  return { compiled, eng };
}

console.log("encounter resolve + clue tag lint…");

{
  const { compiled, eng } = makeClearAir();
  const any = eng as unknown as {
    flags: Record<string, boolean>;
    counters: Record<string, number>;
    locationOf: Map<string, string>;
    itemsOf: Map<string, { id: string }[]>;
    pendingEncounter: Map<string, { presenceId: string; choices: { id: string }[] }>;
  };

  // Force boiler encounter in fac_boiler.
  any.flags.ent_boiler_active = true;
  any.counters.cnt_boiler_step = 0;
  any.locationOf.set("host", "fac_boiler");
  any.pendingEncounter.delete("host");

  const opened = eng.openEncounter("host", "pr_ent_boiler_collector_fac_boiler");
  check(opened.ok, `open boiler encounter (${opened.ok ? "ok" : (opened as { error?: string }).error})`);
  const enc = eng.snapshotFor("host").pendingEncounter;
  check(enc?.presenceId === "pr_ent_boiler_collector_fac_boiler", "pending boiler presence");
  check(
    (enc?.choices ?? []).some((c) => c.id === "hide"),
    "hide choice listed",
  );
  check(
    (enc?.choices ?? []).some((c) => c.id === "__flee"),
    "flee always listed",
  );

  // Leave the room while encounter is pending — choice must still resolve.
  any.locationOf.set("host", "fac_gates");
  const hide = eng.submitIntent("host", {
    type: "encounter",
    presenceId: "pr_ent_boiler_collector_fac_boiler",
    choiceId: "hide",
  });
  check(hide.ok, `hide resolves after leave (${hide.ok ? "ok" : (hide as { error?: string }).error})`);
  check(!eng.snapshotFor("host").pendingEncounter, "pending cleared after hide");

  // Audit: every presence choice id resolves when forced open (via __flee at minimum).
  let choiceCount = 0;
  for (const [locId, loc] of Object.entries(compiled.graph.locations)) {
    for (const p of loc.presences ?? []) {
      if (!p.choices?.length && p.trigger !== "choice") continue;
      any.flags = { ...any.flags };
      // Open common gates loosely.
      if (p.requiresFlag) any.flags[p.requiresFlag] = true;
      for (const f of p.requiresAnyFlags ?? []) any.flags[f] = true;
      for (const f of p.requiresAllFlags ?? []) any.flags[f] = true;
      for (const c of p.requiresCounters ?? []) {
        if (c.eq != null) any.counters[c.id] = c.eq;
        else if (c.gte != null) any.counters[c.id] = c.gte;
      }
      any.locationOf.set("host", locId);
      any.pendingEncounter.delete("host");
      const r = eng.openEncounter("host", p.id);
      if (!r.ok) {
        // Presence may still be gated by character/item — force pending manually.
        any.pendingEncounter.set("host", {
          presenceId: p.id,
          choices: [...(p.choices ?? []).map((c) => ({ id: c.id })), { id: "__flee" }],
        });
      }
      const snap = eng.snapshotFor("host").pendingEncounter;
      check(snap?.presenceId === p.id, `pending set for ${p.id}`);
      const flee = eng.submitIntent("host", {
        type: "encounter",
        presenceId: p.id,
        choiceId: "__flee",
      });
      check(flee.ok, `__flee resolves for ${p.id} (${flee.ok ? "ok" : (flee as { error?: string }).error})`);
      choiceCount += 1;
      for (const choice of p.choices ?? []) {
        // Re-open and try each authored choice with items/role forced when needed.
        any.locationOf.set("host", locId);
        any.pendingEncounter.set("host", {
          presenceId: p.id,
          choices: [{ id: choice.id }, { id: "__flee" }],
        });
        if (choice.requiresItemId) {
          const bag = any.itemsOf.get("host") ?? [];
          if (!bag.some((i) => i.id === choice.requiresItemId)) {
            bag.push({ id: choice.requiresItemId });
            any.itemsOf.set("host", bag);
          }
        }
        if (choice.requiresFlag) any.flags[choice.requiresFlag] = true;
        const res = eng.submitIntent("host", {
          type: "encounter",
          presenceId: p.id,
          choiceId: choice.id,
        });
        check(
          res.ok || (res as { error?: string }).error !== "Нет выбора",
          `${p.id}/${choice.id} must not be «Нет выбора» (got ${(res as { error?: string }).error ?? "ok"})`,
        );
        choiceCount += 1;
        any.pendingEncounter.delete("host");
      }
    }
  }
  check(choiceCount > 0, `audited encounter choices (${choiceCount})`);
}

{
  // Clue tag lint: no id-like tags leak through playerFacingClueTag.
  for (const clue of Object.values(CLUES)) {
    for (const tag of clue.tags ?? []) {
      const label = playerFacingClueTag(tag);
      check(label != null, `tag ${tag} on ${clue.id} maps to a player label`);
      check(label !== tag || !isIdLikeClueTag(tag), `UI label for ${tag} is not id-like (got ${label})`);
      check(!/false\d*/i.test(label ?? ""), `label for ${tag} must not contain false*`);
      check(!/^(main|side\d+)$/i.test(label ?? ""), `label for ${tag} must not be raw main/side*`);
    }
  }
}

{
  // Fixture still boots and flee works.
  const compiled = compileScenario(engineCapabilitiesFixture);
  const eng = new TurnEngine(
    "CAPE",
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
  eng.ensureSeat("p2", "p2");
  eng.claim("host", "char_a");
  eng.claim("p2", "char_b");
  eng.start("host");
  const enc = eng.snapshotFor("host").pendingEncounter;
  if (enc) {
    const choice = enc.choices[0]!;
    const r = eng.submitIntent("host", {
      type: "encounter",
      presenceId: enc.presenceId,
      choiceId: choice.id,
    });
    check(r.ok, `fixture encounter choice resolves`);
  } else {
    check(true, "fixture has no start encounter");
  }
}

console.log(`encounter-resolve: ${passes} passed, ${fails.length} failed`);
if (fails.length) {
  for (const f of fails) console.error(" -", f);
  process.exit(1);
}
