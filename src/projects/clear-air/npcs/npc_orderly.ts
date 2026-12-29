import { CLUES } from "../clues";
import { itemOf } from "../items";
import { node, place, type Part } from "../build";

export const npc_orderly: Part = {
  nodes: [
    node(
      "npc_orderly",
      "npc",
      {
        title: "Ганс Мюллер (санитар закрытой палаты)",
        npcName: "Ганс Мюллер (санитар закрытой палаты)",
        npcKey: "npc_orderly",
        portraitUrl: "/clear-air/npc/npc_orderly.png",
        defaultAttitude: "clinic_guard",
        npcIntro: "Ганс Мюллер (санитар закрытой палаты)",
        attitudes: {
          "clinic_guard": {
            intro: "Ганс Мюллер (санитар закрытой палаты)",
            portraitUrl: "/clear-air/npc/npc_orderly.png",
            talkOptions: [
              {
                id: "clinic_guard_1",
                label: "Можно пройти к пациентам?",
                reply: "(Улыбается одними губами, поправляя манжет с запахом карболки.) «Тише, пожалуйста. Пациентам нужен сон. Доктор Крейн просила никого не беспокоить — а я очень не люблю огорчать доктора Крейн».",
                once: true,
              },
              {
                id: "clinic_guard_leave",
                label: "Отойти",
                reply: "Собеседник кивает и возвращается к своему делу.",
                once: false,
              },
            ],
          },
          "waiter_assassin": {
            intro: "Ганс Мюллер (санитар закрытой палаты)",
            portraitUrl: "/clear-air/npc/npc_orderly_waiter.png",
            talkOptions: [
              {
                id: "waiter_assassin_1",
                label: "Что вы несёте сэру Осберту?",
                reply: "(Наклоняется к сэру Осберту с серебряным подносом, тихо, с мягким ленбургским выговором.) «Портвейн от доктора Крейн, сэр Осберт. Она просила напомнить: *на балконе сегодня очень тихий ветер*...»",
                once: true,
              },
              {
                id: "waiter_assassin_2",
                label: "Отойдите от сэра Осберта, Ганс",
                reply: "«Отойдите. У вас в головах слишком много лишнего шума. Один укол — и станет тихо, как в снегу».",
                once: true,
              },
              {
                id: "waiter_assassin_leave",
                label: "Отойти",
                reply: "Собеседник кивает и возвращается к своему делу.",
                once: false,
              },
            ],
          },
          "chamber_guard": {
            intro: "Ганс Мюллер (санитар закрытой палаты)",
            portraitUrl: "/clear-air/npc/npc_orderly.png",
            talkOptions: [
              {
                id: "chamber_guard_1",
                label: "Ганс, она стёрла вам память о доме",
                reply: "«Она спасла меня! Я больше не вижу, как горит мой дом под Ленбургом, не слышу криков! А вы пришли вернуть всему городу его проклятые кошмары?! Только через мой труп!»",
                once: true,
                grantClue: CLUES.clue_side4_muller_past,
              },
              {
                id: "chamber_guard_leave",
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
  edges: [place("upp_clinic_lobby", "npc_orderly")],
};
