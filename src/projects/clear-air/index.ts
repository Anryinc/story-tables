import type { ScenarioDocument } from "@/lib/scenario/types";
import { node, type Part } from "./build";
import { characters } from "./characters";
import { deductions } from "./deductions";
import { endings } from "./endings";
import { timeline, worldEvents } from "./events";
import { east } from "./map/east";
import { exp } from "./map/exp";
import { fac } from "./map/fac";
import { riv } from "./map/riv";
import { und } from "./map/und";
import { upp } from "./map/upp";
import { npc_alice } from "./npcs/npc_alice";
import { npc_contractor } from "./npcs/npc_contractor";
import { npc_crane } from "./npcs/npc_crane";
import { npc_dalton } from "./npcs/npc_dalton";
import { npc_delacroix } from "./npcs/npc_delacroix";
import { npc_ferryman } from "./npcs/npc_ferryman";
import { npc_greave } from "./npcs/npc_greave";
import { npc_holt } from "./npcs/npc_holt";
import { npc_krome } from "./npcs/npc_krome";
import { npc_maid } from "./npcs/npc_maid";
import { npc_merrow } from "./npcs/npc_merrow";
import { npc_moore } from "./npcs/npc_moore";
import { npc_nighthawk } from "./npcs/npc_nighthawk";
import { npc_orderly } from "./npcs/npc_orderly";
import { npc_pike } from "./npcs/npc_pike";
import { npc_shaw } from "./npcs/npc_shaw";
import { npc_toby } from "./npcs/npc_toby";
import { npc_weiss } from "./npcs/npc_weiss";

const START = "east_flophouse";

const parts: Part[] = [
  east, fac, riv, upp, exp, und,
  npc_crane, npc_shaw, npc_alice, npc_moore, npc_holt, npc_greave, npc_dalton, npc_krome,
  npc_ferryman, npc_pike, npc_delacroix, npc_toby, npc_nighthawk, npc_orderly, npc_maid,
  npc_contractor, npc_weiss, npc_merrow,
];

export const clearAirScenario: ScenarioDocument = {
  version: 1,
  manifest: {
    id: "clear-air",
    title: "Бэклунд: Чистое дыхание",
    subtitle: "Backlund: Clear Breath",
    blurb:
      "За сорок восемь часов до запуска сети «Чистое дыхание» с завода Мерроу пропадают рабочие и инженер Вайс. Трое возвращаются без памяти — и напевают одну колыбельную. От ночлежек Восточного края до банкета в Червуде группе предстоит решить, чему верить.",
    prologue:
      "Бэклунд просыпается в молочном тумане, который стирает крыши и делает улицы похожими на дно старого аквариума. С труб Червуда тянется пар, будто город сам выдыхает вчерашний уголь; возле заводских ворот Мерроу копоть оседает на воротничках клерков, и только там, на горизонте, небо кажется чище — будто обещание уже начало сбываться. На афишных тумбах — свежий лак, золотая рамка и обещание: сеть «Чистое дыхание» очистит воздух за сорок восемь часов, гости в перчатках уже покупают места на банкет у выставочного павильона, а Восточный район кашляет в рукав, сплёвывает в канаву и делает вид, что привык дышать чужим дымом.\n\nПод мостами Тассока гудит что-то низкое, почти колыбельное; вагончики конки скрипят, как будто город подстраивает ритм под чужую мелодию. На Коббл-лейн, в сырую ночлежку с облупившейся краской, снова приводят человека, который вежливо улыбается и не помнит имени жены. Соседи шепчут про чертовщину и про доктора, что «творит чудеса» в лечебнице Св. Иуды; газеты пишут о «прогрессе», полиция — «усталость», Церковь молчит громче обычного.\n\nГде-то между заводскими воротами и светскими залами уже собираются люди с разными долгами и разными правдами. Им ещё не сказали, что трубы слушают. Им только дали серое утро, промокшие сапоги и странную песню, которую нельзя развидеть, как только её услышишь.",
    coverImage: "/clear-air/cover.jpg",
    playersMin: 2,
    playersMax: 6,
    status: "playable",
    version: "1.1.2",
    updatedAt: "2026-12-30T00:00:00.000Z",
  },
  loreBaseId: "lotm",
  initialFlags: [],
  initialCounters: {
    cnt_launch_deadline: 24,
    cnt_clara_rescued_workers: 3,
    cnt_boiler_step: 0,
  },
  nodes: [node("start", "start", { title: "Старт" }), ...parts.flatMap((p) => p.nodes)],
  edges: [
    { id: "e_start", from: "start", fromPort: "out", to: `loc_${START}`, toPort: "in" },
    ...parts.flatMap((p) => p.edges),
  ],
  characters,
  timeline,
  worldEvents,
  deductions,
  endings,
};
