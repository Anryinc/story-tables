import { CLUES } from "../clues";
import { itemOf } from "../items";
import { node, place, type Part } from "../build";

export const npc_alice: Part = {
  nodes: [
    node(
      "npc_alice",
      "npc",
      {
        title: "Элис Шоу (жена Питера Шоу)",
        npcName: "Элис Шоу (жена Питера Шоу)",
        npcKey: "npc_alice",
        portraitUrl: "/clear-air/npc/npc_alice.png",
        defaultAttitude: "desperate",
        npcIntro: "«Восемь лет вместе, двое детей — а он на меня посмотрел, как на хозяйку лавки, и сказал \"простите, миссис\"! Забирайте его проклятую куртку, смотрите, что он там таскал (clue_main_shaw_jacket) — только мужа мне верните!»",
        attitudes: {
          "desperate": {
            intro: "«Восемь лет вместе, двое детей — а он на меня посмотрел, как на хозяйку лавки, и сказал \"простите, миссис\"! Забирайте его проклятую куртку, смотрите, что он там таскал (clue_main_shaw_jacket) — только мужа мне верните!»",
            portraitUrl: "/clear-air/npc/npc_alice.png",
            talkOptions: [
              {
                id: "desperate_1",
                label: "Про Крейн и Бёрка",
                reply: "«Доктор Крейн? Дай ей Богиня здоровья, микстуру даром принесла... правда, после её капель Питер ещё громче мычать стал. А про старого Бёрка — бабья брехня! Не травил он никого, это сосед Билл весной руки щёлочью обжёг, когда трубы чистил».",
                once: true,
                grantClue: CLUES.clue_false2_burn_report,
              },
              {
                id: "desperate_leave",
                label: "Отойти",
                reply: "Собеседник кивает и возвращается к своему делу.",
                once: false,
              },
            ],
          },
          "relieved": {
            intro: "«Восемь лет вместе, двое детей — а он на меня посмотрел, как на хозяйку лавки, и сказал \"простите, миссис\"! Забирайте его проклятую куртку, смотрите, что он там таскал (clue_main_shaw_jacket) — только мужа мне верните!»",
            portraitUrl: "/clear-air/npc/npc_alice.png",
            talkOptions: [
              {
                id: "relieved_1",
                label: "Элис, он назвал вас по имени?",
                reply: "(Вытирает глаза фартуком, сжимая ладонь Питера.) «Вспомнил... он назвал Мэгги по имени! Если вам нужно свидетельство для суда — я приду, хоть в Червуд, хоть к самому лорду-мэру».",
                once: true,
              },
              {
                id: "relieved_leave",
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
  edges: [place("east_shaw_home", "npc_alice")],
};
