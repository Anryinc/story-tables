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
      "За сорок восемь часов до торжественного запуска паровой вентиляционной сети «Чистое дыхание», обещающей очистить Бэклунд от угольного смога, с завода промышленника сэра Осберта Мерроу пропадают двенадцать рабочих и главный инженер Теодор Вайс. Трое рабочих возвращаются со смен внешне здоровыми, но без единого воспоминания о последней неделе — и все трое непроизвольно напевают одну и ту же четырёхнотную колыбельную. Разным людям с разными интересами предстоит пройти от ночлежек Восточного района и затопленных коллекторов под рекой Тассок до светского банкета в Червуде, собирая личные улики и решая на общей Доске выводов, что выложить перед группой, а что придержать при себе — ведь за каждым верным выводом прячется ложный, а в трубах уже просыпается то, что ждёт открытия главного клапана.",
    coverImage: "/clear-air/cover.jpg",
    playersMin: 2,
    playersMax: 6,
    status: "playable",
    version: "1.0.0",
    updatedAt: "2026-12-29T00:00:00.000Z",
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
