import { CLUES } from "../clues";
import { itemOf } from "../items";
import { node, place, type Part } from "../build";

export const npc_toby: Part = {
  nodes: [
    node(
      "npc_toby",
      "npc",
      {
        title: "Тоби (12-летний старший из сирот лечебницы)",
        npcName: "Тоби (12-летний старший из сирот лечебницы)",
        npcKey: "npc_toby",
        portraitUrl: "/clear-air/npc/npc_toby.png",
        defaultAttitude: "frightened",
        npcIntro: "Тоби (12-летний старший из сирот лечебницы)",
        attitudes: {
          "frightened": {
            intro: "Тоби (12-летний старший из сирот лечебницы)",
            portraitUrl: "/clear-air/npc/npc_toby.png",
            talkOptions: [
              {
                id: "frightened_1",
                label: "Тише, мальчик. Что ты напеваешь?",
                reply: "«Тссс! Санитар в коридоре! Услышит, что мы не спим — опять вольёт горькую воду... та-да-да-дам... Ой, я опять запел, да? Щипните меня за ухо, мистер, не хочу забывать, как мою сестрёнку зовут!»",
                once: true,
                grantClue: CLUES.clue_side4_toby_humming,
              },
              {
                id: "frightened_leave",
                label: "Отойти",
                reply: "Собеседник кивает и возвращается к своему делу.",
                once: false,
              },
            ],
          },
          "cured": {
            intro: "Тоби (12-летний старший из сирот лечебницы)",
            portraitUrl: "/clear-air/npc/npc_toby.png",
            talkOptions: [
              {
                id: "cured_1",
                label: "Тоби, что вы видели в прачечной?",
                reply: "(Трёт глаза, голос становится звонким и злым.) «Тихо в голове! Больше не звенит! Слушайте: тётя-доктор врёт! Мы с Джимми подсмотрели, когда она забыла запереть прачечную в подвале — там за корытом железная дверца, а за ней чёрный каменный ход прямо к поющему стеклу! Я покажу засов — только вытащите нас к дяде Дэнни в фонд!»",
                once: true,
                grantClue: CLUES.clue_side4_laundry_door,
              },
              {
                id: "cured_leave",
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
  edges: [place("upp_clinic_ward", "npc_toby")],
};
