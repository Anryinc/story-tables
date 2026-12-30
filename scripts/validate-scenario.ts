/**
 * Static validation of ScenarioDocument(s): dangling ids, unreachable locations,
 * unobtainable clues/items, unreachable endings, scene pins without percent coords,
 * missing image paths under public/.
 *
 * Usage:
 *   npx tsx scripts/validate-scenario.ts
 *   npx tsx scripts/validate-scenario.ts --fixture
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { compileScenario } from "@/lib/scenario/compile";
import type { ScenarioDocument, ScenarioNode, ScenarioTalkOption } from "@/lib/scenario/types";
import type { GrantClueSpec, GrantItemSpec } from "@/lib/scenario/effects";
import { listBundledScenarios } from "@/projects/bundled";
import { engineCapabilitiesFixture } from "@/projects/_fixtures/engine-capabilities";
import {
  isWhitelistedNpc,
  supernaturalAllowed,
  SUPERNATURAL_NPC_WHITELIST,
  type GateLike,
} from "@/projects/clear-air/supernatural-lexicon";

type Issue = { level: "error" | "warn"; msg: string };

const ID_TOKEN = /\b(clue|ded|npc|ev|cnt|item|loc|flag|ent|pr_ent)_[a-z0-9_]+/;
const PERCEPTION_TAG = /\[[^\]]+\([^)]+\)\]/;
const AUTHOR_PAREN_STEM =
  /ловушк|приманк|подсказк|опровергает|связывает|Намеренно|Выглядит безупречно|Удобная полуправда/i;
const AUTHOR_PAREN = /\*\([^)]*\)\*|\([^)]*\)!?/g;
const FILLER_REPLY = "Собеседник кивает и возвращается к своему делу.";

function isClearAirDoc(doc: ScenarioDocument): boolean {
  const id = doc.manifest?.id ?? "";
  const title = doc.manifest?.title ?? "";
  return id === "clear-air" || /clear-air/i.test(id) || /clear-air/i.test(title);
}

function lintPlayerText(text: string | undefined, where: string, issues: Issue[]) {
  if (!text) return;
  const idHit = text.match(ID_TOKEN);
  if (idHit) {
    issues.push({ level: "error", msg: `${where}: player text contains id-like token "${idHit[0]}"` });
  }
  if (text.includes("Игрок:")) {
    issues.push({ level: "error", msg: `${where}: player text contains "Игрок:"` });
  }
  if (text.includes("Если есть")) {
    issues.push({ level: "error", msg: `${where}: player text contains "Если есть"` });
  }
  const perc = text.match(PERCEPTION_TAG);
  if (perc) {
    issues.push({ level: "error", msg: `${where}: player text contains perception tag ${perc[0]}` });
  }
  if (text.includes(FILLER_REPLY)) {
    issues.push({ level: "error", msg: `${where}: player text contains filler "${FILLER_REPLY}"` });
  }
  for (const paren of text.match(AUTHOR_PAREN) ?? []) {
    if (AUTHOR_PAREN_STEM.test(paren)) {
      issues.push({
        level: "error",
        msg: `${where}: player text contains author parenthetical ${paren}`,
      });
    }
  }
}

function lintSupernatural(
  text: string | undefined,
  where: string,
  issues: Issue[],
  opts: {
    gate?: GateLike;
    clueId?: string;
    itemId?: string;
    npcKey?: string;
    privatePc?: boolean;
  } = {},
) {
  if (!text) return;
  const check = supernaturalAllowed(text, opts);
  if (!check.ok) {
    issues.push({
      level: "error",
      msg: `${where}: supernatural term «${check.hit.label}» («${check.hit.match}») without Beyonder/learned gate. Whitelist NPCs: ${[...SUPERNATURAL_NPC_WHITELIST].join(", ")}`,
    });
  }
}

function asGate(o: GateLike | undefined): GateLike | undefined {
  if (!o) return undefined;
  if (
    o.requiresCharacterId ||
    o.requiresPathwayId ||
    o.requiresFlag ||
    (o.requiresAnyFlags && o.requiresAnyFlags.length) ||
    (o.requiresAllFlags && o.requiresAllFlags.length)
  ) {
    return o;
  }
  return undefined;
}

function lintGrantClue(clue: GrantClueSpec | undefined, where: string, issues: Issue[], gate?: GateLike) {
  if (!clue) return;
  lintPlayerText(clue.title, `${where}.grantClue.title`, issues);
  lintPlayerText(clue.body, `${where}.grantClue.body`, issues);
  lintPlayerText(clue.source, `${where}.grantClue.source`, issues);
  const g = asGate(gate);
  lintSupernatural(clue.title, `${where}.grantClue.title`, issues, { clueId: clue.id, gate: g });
  lintSupernatural(clue.body, `${where}.grantClue.body`, issues, { clueId: clue.id, gate: g });
  lintSupernatural(clue.source, `${where}.grantClue.source`, issues, { clueId: clue.id, gate: g });
}

function lintGrantItem(item: GrantItemSpec | undefined, where: string, issues: Issue[], gate?: GateLike) {
  if (!item) return;
  const g = asGate(gate);
  lintPlayerText(item.title, `${where}.grantItem.title`, issues);
  lintPlayerText(item.body, `${where}.grantItem.body`, issues);
  lintPlayerText(item.inspectText, `${where}.grantItem.inspectText`, issues);
  lintSupernatural(item.title, `${where}.grantItem.title`, issues, { itemId: item.id, gate: g });
  lintSupernatural(item.body, `${where}.grantItem.body`, issues, { itemId: item.id, gate: g });
  lintSupernatural(item.inspectText, `${where}.grantItem.inspectText`, issues, { itemId: item.id, gate: g });
  for (const use of item.useOn ?? []) {
    const ug = asGate(use as GateLike) ?? g;
    lintPlayerText(use.label, `${where}.grantItem.useOn.${use.id}.label`, issues);
    lintPlayerText(use.outcomeTitle, `${where}.grantItem.useOn.${use.id}.outcomeTitle`, issues);
    lintPlayerText(use.outcomeBody, `${where}.grantItem.useOn.${use.id}.outcomeBody`, issues);
    lintSupernatural(use.label, `${where}.grantItem.useOn.${use.id}.label`, issues, { itemId: item.id, gate: ug });
    lintSupernatural(use.outcomeTitle, `${where}.grantItem.useOn.${use.id}.outcomeTitle`, issues, {
      itemId: item.id,
      gate: ug,
    });
    lintSupernatural(use.outcomeBody, `${where}.grantItem.useOn.${use.id}.outcomeBody`, issues, {
      itemId: item.id,
      gate: ug,
    });
    lintGrantClue(use.grantClue, `${where}.grantItem.useOn.${use.id}`, issues, ug);
    lintGrantItem(use.grantItem, `${where}.grantItem.useOn.${use.id}`, issues, ug);
  }
  if (item.onHeldRounds) {
    lintPlayerText(item.onHeldRounds.title, `${where}.grantItem.onHeldRounds.title`, issues);
    lintPlayerText(item.onHeldRounds.body, `${where}.grantItem.onHeldRounds.body`, issues);
    lintSupernatural(item.onHeldRounds.title, `${where}.grantItem.onHeldRounds.title`, issues, {
      itemId: item.id,
      gate: g,
    });
    lintSupernatural(item.onHeldRounds.body, `${where}.grantItem.onHeldRounds.body`, issues, {
      itemId: item.id,
      gate: g,
    });
    lintGrantClue(item.onHeldRounds.grantClue, `${where}.grantItem.onHeldRounds`, issues, g);
  }
}

function lintTalkOptions(
  opts: ScenarioTalkOption[] | undefined,
  where: string,
  issues: Issue[],
  npcKey?: string,
) {
  for (const opt of opts ?? []) {
    const gate = asGate(opt);
    lintPlayerText(opt.label, `${where}.${opt.id}.label`, issues);
    lintPlayerText(opt.reply, `${where}.${opt.id}.reply`, issues);
    // Ordinary NPC replies must not use Beyonder jargon (player labels may — PCs are Beyonders).
    if (npcKey && !isWhitelistedNpc(npcKey)) {
      lintSupernatural(opt.reply, `${where}.${opt.id}.reply`, issues, { npcKey, gate });
    }
    lintGrantClue(opt.grantClue, `${where}.${opt.id}`, issues, gate);
    lintGrantItem(opt.grantItem, `${where}.${opt.id}`, issues, gate);
  }
}

function lintClearAirPlayerText(doc: ScenarioDocument, issues: Issue[]) {
  if (!isClearAirDoc(doc)) return;

  for (const n of doc.nodes) {
    lintNodePlayerText(n, issues);
  }

  for (const e of doc.edges ?? []) {
    const gate = asGate(e as GateLike);
    lintPlayerText(e.label, `edge ${e.id}.label`, issues);
    lintSupernatural(e.label, `edge ${e.id}.label`, issues, { gate });
  }

  for (const c of doc.characters ?? []) {
    // PC briefings are private Beyonder texts.
    lintPlayerText(c.briefing, `character ${c.id}.briefing`, issues);
    lintPlayerText(c.blurb, `character ${c.id}.blurb`, issues);
    lintSupernatural(c.briefing, `character ${c.id}.briefing`, issues, { privatePc: true });
    lintSupernatural(c.blurb, `character ${c.id}.blurb`, issues, { privatePc: true });
    for (const mem of c.memories ?? []) {
      lintPlayerText(mem.title, `character ${c.id}.memory ${mem.id}.title`, issues);
      lintPlayerText(mem.body, `character ${c.id}.memory ${mem.id}.body`, issues);
      lintPlayerText(mem.source, `character ${c.id}.memory ${mem.id}.source`, issues);
      lintSupernatural(mem.body, `character ${c.id}.memory ${mem.id}.body`, issues, { privatePc: true });
    }
    const secret = c.secretObjective;
    if (secret) {
      lintPlayerText(secret.title, `character ${c.id}.secret.title`, issues);
      lintPlayerText(secret.body, `character ${c.id}.secret.body`, issues);
      lintPlayerText(secret.progressHint, `character ${c.id}.secret.progressHint`, issues);
      lintPlayerText(secret.successTitle, `character ${c.id}.secret.successTitle`, issues);
      lintPlayerText(secret.successBody, `character ${c.id}.secret.successBody`, issues);
      lintPlayerText(secret.failTitle, `character ${c.id}.secret.failTitle`, issues);
      lintPlayerText(secret.failBody, `character ${c.id}.secret.failBody`, issues);
      lintSupernatural(secret.body, `character ${c.id}.secret.body`, issues, { privatePc: true });
      lintSupernatural(secret.progressHint, `character ${c.id}.secret.progressHint`, issues, {
        privatePc: true,
      });
    }
  }

  for (const t of doc.timeline ?? []) {
    const gate = asGate(t as GateLike);
    lintPlayerText(t.title, `timeline ${t.id}.title`, issues);
    lintPlayerText(t.body, `timeline ${t.id}.body`, issues);
    lintSupernatural(t.title, `timeline ${t.id}.title`, issues, { gate });
    lintSupernatural(t.body, `timeline ${t.id}.body`, issues, { gate });
    lintGrantClue(t.grantClue, `timeline ${t.id}`, issues, gate);
    lintGrantItem(t.grantItem, `timeline ${t.id}`, issues, gate);
  }
  for (const e of doc.worldEvents ?? []) {
    const gate = asGate(e as GateLike);
    lintPlayerText(e.title, `worldEvent ${e.id}.title`, issues);
    lintPlayerText(e.body, `worldEvent ${e.id}.body`, issues);
    lintSupernatural(e.title, `worldEvent ${e.id}.title`, issues, { gate });
    lintSupernatural(e.body, `worldEvent ${e.id}.body`, issues, { gate });
    lintGrantClue(e.grantClue, `worldEvent ${e.id}`, issues, gate);
    lintGrantItem(e.grantItem, `worldEvent ${e.id}`, issues, gate);
  }

  for (const d of doc.deductions ?? []) {
    const gate = asGate(d as GateLike);
    lintPlayerText(d.title, `deduction ${d.id}.title`, issues);
    lintPlayerText(d.result, `deduction ${d.id}.result`, issues);
    lintPlayerText((d as { description?: string }).description, `deduction ${d.id}.description`, issues);
    lintPlayerText(d.refutationResult, `deduction ${d.id}.refutationResult`, issues);
    lintPlayerText(d.progressHint, `deduction ${d.id}.progressHint`, issues);
    lintPlayerText(d.playerConsequence, `deduction ${d.id}.playerConsequence`, issues);
    for (const field of [
      "title",
      "result",
      "description",
      "refutationResult",
      "progressHint",
      "playerConsequence",
    ] as const) {
      const text = (d as Record<string, unknown>)[field];
      if (typeof text === "string") {
        lintSupernatural(text, `deduction ${d.id}.${field}`, issues, { gate });
      }
    }
  }

  for (const ending of doc.endings ?? []) {
    const gate = asGate(ending as GateLike);
    lintPlayerText(ending.title, `ending ${ending.id}.title`, issues);
    lintPlayerText(ending.body, `ending ${ending.id}.body`, issues);
    // Finale prose may name the sealed object once the city has lived it; HARD
    // pathway jargon still fails unless gated.
    lintSupernatural(ending.title, `ending ${ending.id}.title`, issues, { gate });
    lintSupernatural(ending.body, `ending ${ending.id}.body`, issues, { gate });
    for (const pp of ending.perPlayer ?? []) {
      const pg = asGate(pp as GateLike) ?? gate;
      lintPlayerText(pp.title, `ending ${ending.id}.perPlayer ${pp.id}.title`, issues);
      lintPlayerText(pp.body, `ending ${ending.id}.perPlayer ${pp.id}.body`, issues);
      lintSupernatural(pp.title, `ending ${ending.id}.perPlayer ${pp.id}.title`, issues, {
        gate: pg,
        privatePc: Boolean(pp.requiresCharacterId),
      });
      lintSupernatural(pp.body, `ending ${ending.id}.perPlayer ${pp.id}.body`, issues, {
        gate: pg,
        privatePc: Boolean(pp.requiresCharacterId),
      });
    }
  }
}

function lintNodePlayerText(n: ScenarioNode, issues: Issue[]) {
  const d = n.data;
  const nodeGate = asGate(d as GateLike);
  if (n.kind === "location") {
    lintPlayerText(d.title, `${n.id}.title`, issues);
    lintPlayerText(d.description, `${n.id}.description`, issues);
    lintSupernatural(d.title, `${n.id}.title`, issues, { gate: nodeGate });
    lintSupernatural(d.description, `${n.id}.description`, issues, { gate: nodeGate });
    for (const pin of d.sceneObjects ?? []) {
      const pg = asGate(pin as GateLike) ?? nodeGate;
      lintPlayerText(pin.label, `${n.id} pin ${pin.id}.label`, issues);
      lintPlayerText(pin.text, `${n.id} pin ${pin.id}.text`, issues);
      lintSupernatural(pin.label, `${n.id} pin ${pin.id}.label`, issues, { gate: pg });
      lintSupernatural(pin.text, `${n.id} pin ${pin.id}.text`, issues, { gate: pg });
    }
  }
  if (n.kind === "npc") {
    const npcKey = d.npcKey || n.id;
    lintPlayerText(d.title, `${n.id}.title`, issues);
    lintPlayerText(d.npcIntro, `${n.id}.npcIntro`, issues);
    if (!isWhitelistedNpc(npcKey)) {
      lintSupernatural(d.npcIntro, `${n.id}.npcIntro`, issues, { npcKey, gate: nodeGate });
    }
    lintTalkOptions(d.talkOptions, `${n.id}.talkOptions`, issues, npcKey);
    for (const [att, view] of Object.entries(d.attitudes ?? {})) {
      lintPlayerText(view.intro, `${n.id}.attitudes.${att}.intro`, issues);
      if (!isWhitelistedNpc(npcKey)) {
        lintSupernatural(view.intro, `${n.id}.attitudes.${att}.intro`, issues, { npcKey });
      }
      lintTalkOptions(view.talkOptions, `${n.id}.attitudes.${att}.talkOptions`, issues, npcKey);
    }
  }
  if (n.kind === "inspect" || n.kind === "item") {
    lintPlayerText(d.title, `${n.id}.title`, issues);
    lintPlayerText(d.inspectLabel, `${n.id}.inspectLabel`, issues);
    lintPlayerText(d.inspectResult, `${n.id}.inspectResult`, issues);
    lintSupernatural(d.title, `${n.id}.title`, issues, { gate: nodeGate, itemId: d.grantItem?.id });
    lintSupernatural(d.inspectLabel, `${n.id}.inspectLabel`, issues, { gate: nodeGate });
    lintSupernatural(d.inspectResult, `${n.id}.inspectResult`, issues, {
      gate: nodeGate,
      clueId: d.grantClue?.id,
      itemId: d.grantItem?.id,
    });
    for (const [i, v] of (d.inspectResultVariants ?? []).entries()) {
      const vg = asGate(v) ?? nodeGate;
      lintPlayerText(v.result, `${n.id}.inspectResultVariants[${i}].result`, issues);
      lintSupernatural(v.result, `${n.id}.inspectResultVariants[${i}].result`, issues, {
        gate: vg,
        clueId: d.grantClue?.id,
      });
    }
  }
  if (n.kind === "presence" || n.kind === "event") {
    lintPlayerText(d.title, `${n.id}.title`, issues);
    lintPlayerText(d.body, `${n.id}.body`, issues);
    lintPlayerText(d.description, `${n.id}.description`, issues);
    lintSupernatural(d.title, `${n.id}.title`, issues, { gate: nodeGate });
    lintSupernatural(d.body, `${n.id}.body`, issues, { gate: nodeGate });
    lintSupernatural(d.description, `${n.id}.description`, issues, { gate: nodeGate });
    for (const choice of d.encounterChoices ?? []) {
      const cg = asGate(choice as GateLike) ?? nodeGate;
      lintPlayerText(choice.label, `${n.id}.encounter.${choice.id}.label`, issues);
      lintPlayerText(choice.reply, `${n.id}.encounter.${choice.id}.reply`, issues);
      lintSupernatural(choice.label, `${n.id}.encounter.${choice.id}.label`, issues, { gate: cg });
      lintSupernatural(choice.reply, `${n.id}.encounter.${choice.id}.reply`, issues, { gate: cg });
    }
  }
  lintGrantClue(d.grantClue, n.id, issues, nodeGate);
  lintGrantItem(d.grantItem, n.id, issues, nodeGate);
}

function validateDoc(doc: ScenarioDocument, root = process.cwd()): Issue[] {
  const issues: Issue[] = [];
  const nodeIds = new Set(doc.nodes.map((n) => n.id));
  const locIds = new Set(
    doc.nodes.filter((n) => n.kind === "location").map((n) => n.data.locationId || n.id),
  );
  const charIds = new Set((doc.characters ?? []).map((c) => c.id));

  for (const e of doc.edges) {
    if (!nodeIds.has(e.from)) issues.push({ level: "error", msg: `edge ${e.id}: missing from ${e.from}` });
    if (!nodeIds.has(e.to)) issues.push({ level: "error", msg: `edge ${e.id}: missing to ${e.to}` });
  }

  for (const n of doc.nodes) {
    if (n.kind === "location") {
      for (const pin of n.data.sceneObjects ?? []) {
        if (!pin.percent) {
          issues.push({
            level: "error",
            msg: `${n.id} pin ${pin.id}: missing percent:true (will be dropped at compile)`,
          });
        }
        if (pin.linkNodeId && !nodeIds.has(pin.linkNodeId)) {
          issues.push({ level: "error", msg: `${n.id} pin ${pin.id}: dangling linkNodeId ${pin.linkNodeId}` });
        }
        checkImage(pin.url, `${n.id}/${pin.id}`, root, issues);
        for (const v of pin.variants ?? []) checkImage(v.url, `${n.id}/${pin.id} variant`, root, issues);
      }
      checkImage(n.data.background, `${n.id} background`, root, issues);
      for (const b of n.data.backgrounds ?? []) checkImage(b.url, `${n.id} bg ${b.id}`, root, issues);
    }
    if (n.kind === "npc") {
      checkImage(n.data.portraitUrl, `${n.id} portrait`, root, issues);
      for (const [att, view] of Object.entries(n.data.attitudes ?? {})) {
        checkImage(view.portraitUrl, `${n.id} ${att} portrait`, root, issues);
      }
    }
    checkImage(n.data.imageUrl, `${n.id} image`, root, issues);
    checkImage(n.data.grantItem?.imageUrl, `${n.id} item`, root, issues);
    checkImage(n.data.grantClue?.imageUrl, `${n.id} clue`, root, issues);
    if (n.data.startLocationId && !locIds.has(n.data.startLocationId)) {
      issues.push({ level: "error", msg: `${n.id}: bad startLocationId` });
    }
    for (const v of n.data.inspectResultVariants ?? []) {
      if (v.requiresCharacterId && !charIds.has(v.requiresCharacterId)) {
        issues.push({ level: "warn", msg: `${n.id}: variant character ${v.requiresCharacterId} unknown` });
      }
    }
  }

  for (const c of doc.characters ?? []) {
    checkImage(c.portraitUrl, `char ${c.id}`, root, issues);
    if (c.startLocationId && !locIds.has(c.startLocationId)) {
      issues.push({ level: "error", msg: `character ${c.id}: unknown startLocationId ${c.startLocationId}` });
    }
  }

  checkImage(doc.manifest.coverImage, "cover", root, issues);

  const walkImages = (obj: unknown, label: string) => {
    if (!obj || typeof obj !== "object") return;
    const o = obj as Record<string, unknown>;
    if (typeof o.imageUrl === "string") checkImage(o.imageUrl, label, root, issues);
    if (typeof o.portraitUrl === "string") checkImage(o.portraitUrl, label, root, issues);
    if (typeof o.url === "string" && (o.url.startsWith("/") || o.url.startsWith("public/"))) {
      checkImage(o.url, label, root, issues);
    }
    for (const v of Object.values(o)) {
      if (Array.isArray(v)) v.forEach((item) => walkImages(item, label));
      else if (v && typeof v === "object") walkImages(v, label);
    }
  };
  walkImages(doc.characters, "character");
  walkImages(doc.timeline, "timeline");
  walkImages(doc.worldEvents, "world event");
  walkImages(doc.deductions, "deduction");
  walkImages(doc.endings, "ending");

  // Reachability from start
  const compiled = compileScenario(doc);
  const start = compiled.graph.startLocationId;
  const reachable = new Set<string>();
  const queue = [start];
  while (queue.length) {
    const id = queue.shift()!;
    if (reachable.has(id)) continue;
    reachable.add(id);
    const loc = compiled.graph.locations[id];
    if (!loc) continue;
    for (const e of loc.exits) {
      if (!reachable.has(e.to)) queue.push(e.to);
    }
    // unlockLocationId from timeline/world can open locked rooms — treat as potentially reachable
  }
  for (const unlock of [
    ...compiled.timeline.map((t) => t.unlockLocationId),
    ...compiled.worldEvents.map((e) => e.unlockLocationId),
    ...(doc.deductions ?? []).map((d) => d.unlockLocationId),
  ]) {
    if (unlock) reachable.add(unlock);
  }
  // Effects that teleport players also count as reachability
  const markMove = (obj: unknown) => {
    if (!obj || typeof obj !== "object") return;
    const o = obj as Record<string, unknown>;
    if (typeof o.movePlayerTo === "string") reachable.add(o.movePlayerTo);
    if (o.moveNpcTo && typeof o.moveNpcTo === "object") {
      const loc = (o.moveNpcTo as { locationId?: string | null }).locationId;
      if (typeof loc === "string") reachable.add(loc);
    }
    for (const v of Object.values(o)) {
      if (Array.isArray(v)) v.forEach(markMove);
      else if (v && typeof v === "object") markMove(v);
    }
  };
  markMove(doc);
  for (const id of Object.keys(compiled.graph.locations)) {
    if (!reachable.has(id)) {
      issues.push({ level: "warn", msg: `location ${id} unreachable from start (no exit path / unlock)` });
    }
  }

  // Clues / items referenced
  const grantClueIds = new Set<string>();
  const grantItemIds = new Set<string>();
  const walkEffects = (obj: unknown) => {
    if (!obj || typeof obj !== "object") return;
    const o = obj as Record<string, unknown>;
    if (o.grantClue && typeof o.grantClue === "object") {
      const c = o.grantClue as { id?: string };
      if (c.id) grantClueIds.add(c.id);
    }
    if (o.clue && typeof o.clue === "object") {
      const c = o.clue as { id?: string };
      if (c.id) grantClueIds.add(c.id);
    }
    if (o.grantItem && typeof o.grantItem === "object") {
      const it = o.grantItem as { id?: string };
      if (it.id) grantItemIds.add(it.id);
    }
    if (o.item && typeof o.item === "object") {
      const it = o.item as { id?: string };
      if (it.id) grantItemIds.add(it.id);
    }
    for (const v of Object.values(o)) {
      if (Array.isArray(v)) v.forEach(walkEffects);
      else if (v && typeof v === "object") walkEffects(v);
    }
  };
  walkEffects(doc);
  walkEffects(compiled.graph);

  if (grantClueIds.size === 0 && (doc.nodes.some((n) => n.kind === "inspect") || (doc.endings?.length ?? 0) > 2)) {
    // soft — many scenarios have clues
  }

  // Endings that can never trigger: empty when with impossible character refs
  for (const ending of doc.endings ?? []) {
    const w = ending.when ?? {};
    if (w.requiresFlag && doc.initialFlags?.includes(w.requiresFlag)) continue;
    if (w.allPlayersIn && !locIds.has(w.allPlayersIn)) {
      issues.push({ level: "error", msg: `ending ${ending.id}: allPlayersIn unknown location ${w.allPlayersIn}` });
    }
    if (w.anyPlayerIn && !locIds.has(w.anyPlayerIn)) {
      issues.push({ level: "error", msg: `ending ${ending.id}: anyPlayerIn unknown location ${w.anyPlayerIn}` });
    }
    if (ending.moveAllTo && !locIds.has(ending.moveAllTo)) {
      issues.push({ level: "error", msg: `ending ${ending.id}: moveAllTo unknown ${ending.moveAllTo}` });
    }
    for (const pp of ending.perPlayer ?? []) {
      if (pp.characterId && !charIds.has(pp.characterId)) {
        issues.push({ level: "warn", msg: `ending ${ending.id}: perPlayer character ${pp.characterId} unknown` });
      }
    }
    // Heuristic: ending requires a flag that is never set anywhere
    if (w.requiresFlag || w.requiresAllFlags?.length) {
      const needed = [...(w.requiresFlag ? [w.requiresFlag] : []), ...(w.requiresAllFlags ?? [])];
      const settable = new Set<string>(doc.initialFlags ?? []);
      const collectFlags = (obj: unknown) => {
        if (!obj || typeof obj !== "object") return;
        const o = obj as Record<string, unknown>;
        if (Array.isArray(o.setFlags)) for (const f of o.setFlags) settable.add(String(f));
        for (const v of Object.values(o)) {
          if (Array.isArray(v)) v.forEach(collectFlags);
          else if (v && typeof v === "object") collectFlags(v);
        }
      };
      collectFlags(doc);
      for (const f of needed) {
        if (!settable.has(f) && !f.startsWith("unlock_") && !f.startsWith("ability_used:")) {
          issues.push({
            level: "warn",
            msg: `ending ${ending.id}: flag "${f}" is never set in scenario data`,
          });
        }
      }
    }
  }

  // Deductions must reference obtainable clues
  const obtainableClues = new Set<string>(grantClueIds);
  for (const d of doc.deductions ?? []) {
    if (d.locationId && !locIds.has(d.locationId)) {
      issues.push({ level: "error", msg: `deduction ${d.id}: unknown locationId ${d.locationId}` });
    }
    for (const cid of [
      ...(d.requiresClueIds ?? []),
      ...(d.requiresAnyClueIds ?? []),
      ...(d.refutedByClueIds ?? []),
    ]) {
      if (!obtainableClues.has(cid)) {
        issues.push({
          level: "error",
          msg: `deduction ${d.id}: clue "${cid}" is never granted in scenario data`,
        });
      }
    }
    if (d.requiresClueCount != null && d.requiresClueCount < 1) {
      issues.push({ level: "error", msg: `deduction ${d.id}: requiresClueCount must be >= 1` });
    }
    if (d.requiresClueCount != null && (d.requiresAnyClueIds?.length ?? 0) > 0) {
      if (d.requiresClueCount > (d.requiresAnyClueIds?.length ?? 0)) {
        issues.push({
          level: "error",
          msg: `deduction ${d.id}: requiresClueCount exceeds requiresAnyClueIds length`,
        });
      }
    }
    if ((d.requiresClueIds?.length ?? 0) === 0 && (d.requiresAnyClueIds?.length ?? 0) === 0) {
      issues.push({ level: "warn", msg: `deduction ${d.id}: no required clues` });
    }
  }

  // Compile sanity
  if (!compiled.graph.locations[start]) {
    issues.push({ level: "error", msg: `missing start location ${start}` });
  }

  lintClearAirPlayerText(doc, issues);

  return issues;
}

function checkImage(url: string | undefined, label: string, root: string, issues: Issue[]) {
  if (!url) return;
  if (url.startsWith("blob:") || url.startsWith("data:") || url.startsWith("http")) return;
  const path = url.startsWith("/") ? resolve(root, "public", url.slice(1)) : resolve(root, "public", url);
  if (!existsSync(path)) {
    issues.push({ level: "error", msg: `missing image for ${label}: ${url}` });
  }
}

function main() {
  const withFixture = process.argv.includes("--fixture");
  const docs = [...listBundledScenarios()];
  if (withFixture) docs.push(engineCapabilitiesFixture);

  let errors = 0;
  let warns = 0;
  for (const doc of docs) {
    const issues = validateDoc(doc);
    const head = `[${doc.manifest.id} v${doc.manifest.version}]`;
    if (!issues.length) {
      console.log(`OK ${head}`);
      continue;
    }
    for (const i of issues) {
      console.log(`${i.level.toUpperCase()} ${head} ${i.msg}`);
      if (i.level === "error") errors += 1;
      else warns += 1;
    }
  }
  console.log(`Done. ${errors} error(s), ${warns} warning(s).`);
  if (errors > 0) process.exit(1);
}

main();
