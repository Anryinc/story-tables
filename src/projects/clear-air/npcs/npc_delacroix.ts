import { CLUES } from "../clues";
import { itemOf } from "../items";
import { node, place, type Part } from "../build";

export const npc_delacroix: Part = {
  nodes: [
    node(
      "npc_delacroix",
      "npc",
      {
        title: "Анри Делакруа (интисский посредник)",
        npcName: "Анри Делакруа (интисский посредник)",
        npcKey: "npc_delacroix",
        portraitUrl: "/clear-air/npc/npc_delacroix.png",
        defaultAttitude: "cover_merchant",
        npcIntro: "Анри Делакруа (интисский посредник)",
        attitudes: {
          "cover_merchant": {
            intro: "Анри Делакруа (интисский посредник)",
            portraitUrl: "/clear-air/npc/npc_delacroix.png",
            talkOptions: [
              {
                id: "cover_merchant_1",
                label: "Что скажете о здешнем воздухе, месье?",
                reply: "«Вино из Южного Интиса, месье, чистое, как солнце Трира! Хотя, признаюсь, ваш бэклундский смог таков, что любой интисец охотно заплатил бы за приличный медный фильтр»",
                once: true,
                grantClue: CLUES.clue_side1_delacroix_wine,
              },
              {
                id: "cover_merchant_leave",
                label: "Отойти",
                reply: "Собеседник кивает и возвращается к своему делу.",
                once: false,
              },
            ],
          },
          "cornered": {
            intro: "Анри Делакруа (интисский посредник)",
            portraitUrl: "/clear-air/npc/npc_delacroix.png",
            talkOptions: [
              {
                id: "cornered_1",
                label: "Откуда у вас чертёж Бриггса?",
                reply: "(Вздыхает с театральной досадой.) «О Вечное Солнце, какие вы скучные люди. Да, я купил чертёж сетки у бедняги Бриггса — у его дочки чахотка, я практически благотворитель! Пропавшие рабочие? Боги, месье, я покупаю патенты, а не человеческие мозги! Забирайте тубус, только не сдавайте меня тому громиле с бренди из MI9. А за доброту дам совет даром: ваш инженер Вайс неделю назад тайно скупал в порту листовой свинец Для воздушного фильтра свинец не нужен».",
                once: true,
                grantClue: CLUES.clue_side1_lead_hint,
                grantItem: itemOf("item_stolen_blueprint"),
                setFlags: ["side1_briggs_helped"],
              },
              {
                id: "cornered_leave",
                label: "Отойти",
                reply: "Собеседник кивает и возвращается к своему делу.",
                once: false,
              },
            ],
          },
          "fled": {
            intro: "Анри Делакруа (интисский посредник)",
            portraitUrl: "/clear-air/npc/npc_delacroix.png",
            talkOptions: [
              {
                id: "fled_1",
                label: "Где Делакруа?",
                reply: "(Пустой столик у окна; трактирщик передаёт салфетку с короткой припиской: «Передайте вашим ищейкам, что они ищут не под тем камнем. А.Д.».)",
                once: true,
              },
              {
                id: "fled_leave",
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
  edges: [place("riv_bridge_pub", "npc_delacroix")],
};
