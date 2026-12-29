import { CLUES } from "../clues";
import { itemOf } from "../items";
import { node, place, type Part } from "../build";

export const npc_pike: Part = {
  nodes: [
    node(
      "npc_pike",
      "npc",
      {
        title: "Эзра Пайк (ростовщик)",
        npcName: "Эзра Пайк (ростовщик)",
        npcKey: "npc_pike",
        portraitUrl: "/clear-air/npc/npc_pike.png",
        defaultAttitude: "smug",
        npcIntro: "Эзра Пайк (ростовщик)",
        attitudes: {
          "smug": {
            intro: "Эзра Пайк (ростовщик)",
            portraitUrl: "/clear-air/npc/npc_pike.png",
            talkOptions: [
              {
                id: "smug_1",
                label: "К Артуру / группе",
                reply: "«Долг — не грех, мистер Белл, а изящное обязательство. Вашу бумажку на четыреста пятьдесят фунтов, к слову, на прошлой неделе выкупил весьма солидный господин Имени просил не называть, но от него пахло дорогими сигарами и угольной пылью».",
                once: true,
                grantClue: CLUES.clue_side2_arthur_note,
              },
              {
                id: "smug_2",
                label: "Про закладную Барнаби",
                reply: "«Лодка старика Барнаби? Надёжная бумага. Хотите выкупить — сто фунтов на стол. Или услуга, от которой мне будет так же тепло».",
                once: true,
              },
              {
                id: "smug_leave",
                label: "Отойти",
                reply: "Собеседник кивает и возвращается к своему делу.",
                once: false,
              },
            ],
          },
          "pressured": {
            intro: "Эзра Пайк (ростовщик)",
            portraitUrl: "/clear-air/npc/npc_pike.png",
            talkOptions: [
              {
                id: "pressured_1",
                label: "Пайк, нам нужна закладная Барнаби",
                reply: "(Поспешно снимает пенсне, бледнея.) «Ах, вы с бумагой от юриста... и с вопросами про переводы в фонд Св. Иуды? Ну зачем же портить репутацию приличной конторе! Забирайте закладную на эту гнилую посудину, и вот копия платёжек — только меня в суд не тащите!»",
                once: true,
                grantClue: CLUES.clue_side2_pike_books,
            grantItem: itemOf("item_ferry_deed"),
              },
              {
                id: "pressured_leave",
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
  edges: [place("upp_moneylender", "npc_pike")],
};
