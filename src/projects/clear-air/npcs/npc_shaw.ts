import { CLUES } from "../clues";
import { itemOf } from "../items";
import { node, place, type Part } from "../build";

export const npc_shaw: Part = {
  nodes: [
    node(
      "npc_shaw",
      "npc",
      {
        title: "Питер Шоу (вернувшийся рабочий с амнезией)",
        npcName: "Питер Шоу (вернувшийся рабочий с амнезией)",
        npcKey: "npc_shaw",
        portraitUrl: "/clear-air/npc/npc_shaw.png",
        defaultAttitude: "amnesiac",
        npcIntro: "Питер Шоу (вернувшийся рабочий с амнезией)",
        attitudes: {
          "amnesiac": {
            intro: "Питер Шоу (вернувшийся рабочий с амнезией)",
            portraitUrl: "/clear-air/npc/npc_shaw.png",
            talkOptions: [
              {
                id: "amnesiac_1",
                label: "В ночлежке",
                reply: "«Простите, сэр, я, верно, задремал после смены... Не подскажете, который час? Жена ругаться станет... э-э... как её зовут, не напомните?.. М-м-м... та-да-да-дам...»",
                once: true,
              },
              {
                id: "amnesiac_2",
                label: "Про насосную",
                reply: "«Не больно, нет. Там было светло и очень тихо, как под водой в тёплый день. Стекло сказало: отдай усталость, Питер, тебе станет легко...»",
                once: true,
              },
              {
                id: "amnesiac_leave",
                label: "Отойти",
                reply: "Собеседник кивает и возвращается к своему делу.",
                once: false,
              },
            ],
          },
          "remembering": {
            intro: "Питер Шоу (вернувшийся рабочий с амнезией)",
            portraitUrl: "/clear-air/npc/npc_shaw.png",
            talkOptions: [
              {
                id: "remembering_1",
                label: "Питер, как зовут вашу жену?",
                reply: "(Вздрагивает, сжимает голову руками, потом резко поднимает глаза.) «Элис! Её зовут Элис, а старшую — Мэгги! Богиня, я чуть не забыл... Слушайте! Клара, сестра Гая — она не пошла к стеклу! Она швырнула фонарь в санитара и побежала к старому кирпичному своду за углём!»",
                once: true,
              },
              {
                id: "remembering_leave",
                label: "Отойти",
                reply: "Собеседник кивает и возвращается к своему делу.",
                once: false,
              },
            ],
          },
        },
      },
    ),
  ],
  edges: [place("east_flophouse", "npc_shaw")],
};
