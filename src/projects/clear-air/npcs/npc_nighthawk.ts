import { CLUES } from "../clues";
import { itemOf } from "../items";
import { node, place, type Part } from "../build";

export const npc_nighthawk: Part = {
  nodes: [
    node(
      "npc_nighthawk",
      "npc",
      {
        title: "Капитан Дункан Вейл (Ночной ястреб)",
        npcName: "Капитан Дункан Вейл (Ночной ястреб)",
        npcKey: "npc_nighthawk",
        portraitUrl: "/clear-air/npc/npc_nighthawk.png",
        defaultAttitude: "watching",
        npcIntro: "Капитан Дункан Вейл (Ночной ястреб)",
        attitudes: {
          "watching": {
            intro: "Капитан Дункан Вейл (Ночной ястреб)",
            portraitUrl: "/clear-air/npc/npc_nighthawk.png",
            talkOptions: [
              {
                id: "watching_1",
                label: "К Мартину / группе",
                reply: "«Хейл. Я не зря оставил за тобой право стучаться в эту арку. Не заставь меня пожалеть. На рынке опять клеят листовки с перевёрнутым глазом — это настоящий Орден Авроры или чья-то дешёвая ширма?»",
                once: true,
              },
              {
                id: "watching_leave",
                label: "Отойти",
                reply: "Собеседник кивает и возвращается к своему делу.",
                once: false,
              },
            ],
          },
          "distracted_false_lead": {
            intro: "Капитан Дункан Вейл (Ночной ястреб)",
            portraitUrl: "/clear-air/npc/npc_nighthawk.png",
            talkOptions: [
              {
                id: "distracted_false_lead_1",
                label: "Капитан, на рынке снова листовки",
                reply: "«Орден Авроры в Восточном районе? Тогда разговоры окончены — мои люди оцепляют рынок и типографию. Уходите с дороги и не мешайте зачистке».",
                once: true,
                setFlags: ["false_aurora_active"],
              },
              {
                id: "distracted_false_lead_leave",
                label: "Отойти",
                reply: "Собеседник кивает и возвращается к своему делу.",
                once: false,
              },
            ],
          },
          "allied": {
            intro: "Капитан Дункан Вейл (Ночной ястреб)",
            portraitUrl: "/clear-air/npc/npc_nighthawk.png",
            talkOptions: [
              {
                id: "allied_1",
                label: "Капитан, под Червудом не Орден",
                reply: "«Остаток Зрителя Четвёртой эпохи под Червудом... Тогда споры о юрисдикции кончились. Возьми эту серебряную пластину Тишины — удержит рассудок в камере на два раунда. Если Холт не успеет с саркофагом, я подведу наш резервный. Одно помни, Хейл: не отдавай стекло MI9. Корона всегда верит, что сумеет приручить ангела — и каждый раз платит за это городом».",
                once: true,
                grantItem: itemOf("item_evernight_charm"),
                grantClue: CLUES.clue_side3_press_risk,
              },
              {
                id: "allied_leave",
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
  edges: [place("east_market", "npc_nighthawk")],
};
