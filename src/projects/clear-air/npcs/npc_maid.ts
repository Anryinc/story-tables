import { CLUES } from "../clues";
import { itemOf } from "../items";
import { node, place, type Part } from "../build";

export const npc_maid: Part = {
  nodes: [
    node(
      "npc_maid",
      "npc",
      {
        title: "Бетти Коллинз (горничная в особняке Мерроу)",
        npcName: "Бетти Коллинз (горничная в особняке Мерроу)",
        npcKey: "npc_maid",
        portraitUrl: "/clear-air/npc/npc_maid.png",
        defaultAttitude: "timid",
        npcIntro: "Бетти Коллинз (горничная в особняке Мерроу)",
        attitudes: {
          "timid": {
            intro: "Бетти Коллинз (горничная в особняке Мерроу)",
            portraitUrl: "/clear-air/npc/npc_maid.png",
            talkOptions: [
              {
                id: "timid_1",
                label: "Бетти, что творится в доме хозяина?",
                reply: "«Ой, сэр, я ничегошеньки не знаю, мне только пыль велено стирать... Хозяин сам не свой всю неделю — ходит по ночам в кабинете и ругается с портретом покойного отца».",
                once: true,
              },
              {
                id: "timid_leave",
                label: "Отойти",
                reply: "Собеседник кивает и возвращается к своему делу.",
                once: false,
              },
            ],
          },
          "confiding": {
            intro: "Бетти Коллинз (горничная в особняке Мерроу)",
            portraitUrl: "/clear-air/npc/npc_maid.png",
            talkOptions: [
              {
                id: "confiding_1",
                label: "Вы что-то видели на прошлой неделе?",
                reply: "(Оглядывается на коридор, шепчет быстро.) «Только не выдайте дворецкому! В прошлый вторник сюда приезжала та добрая докторша из Св. Иуды. Хозяин кричал на неё про каких-то \"двоих в котельной\", а она так ласково ответила: *\"Они не мучаются, Осберт, они отдыхают\"* — у меня аж спина заледенела А запасной ключ от его кабинета он прячет в синей баламской фарфоровой вазе у камина».",
                once: true,
                grantClue: CLUES.clue_main_overheard_quarrel,
            grantItem: itemOf("item_study_key"),
              },
              {
                id: "confiding_leave",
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
  edges: [place("upp_merrow_mansion", "npc_maid")],
};
