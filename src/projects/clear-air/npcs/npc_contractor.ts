import { CLUES } from "../clues";
import { itemOf } from "../items";
import { node, place, type Part } from "../build";

export const npc_contractor: Part = {
  nodes: [
    node(
      "npc_contractor",
      "npc",
      {
        title: "Хьюго Брент (подрядчик канализационных работ)",
        npcName: "Хьюго Брент (подрядчик канализационных работ)",
        npcKey: "npc_contractor",
        portraitUrl: "/clear-air/npc/npc_contractor.png",
        defaultAttitude: "wharf_foreman",
        npcIntro: "Хьюго Брент (подрядчик канализационных работ)",
        attitudes: {
          "wharf_foreman": {
            intro: "Хьюго Брент (подрядчик канализационных работ)",
            portraitUrl: "/clear-air/npc/npc_contractor.png",
            talkOptions: [
              {
                id: "wharf_foreman_1",
                label: "Что лежит под насосной, мастер?",
                reply: "(Выбивает трубку о каблук, щурится в туман.) «Под Бэклундом, милок, три города друг на друге гниют. Сверху — медная игрушка Мерроу, под ней — наш кирпич, а ниже — чёрный камень такой, что кирка искрит. Вайс туда год назад пробился, вылез белый как известка и велел забить лаз досками. Мои ребята туда больше за двойную ставку не суются».",
                once: true,
              },
              {
                id: "wharf_foreman_2",
                label: "Про старый коллектор",
                reply: "«Если всё-таки полезете в старый свод — купите на рынке кусок сырого мяса и горсть крупной соли Сидит там наш бывший чистильщик, царствие ему... да только помирать он передумал. Покормите — пропустит и ключи отдаст. Полезете с револьвером в одиночку — сапоги только найдём».",
                once: true,
                grantClue: CLUES.clue_main_sewer_rule,
              },
              {
                id: "wharf_foreman_leave",
                label: "Отойти",
                reply: "Собеседник кивает и возвращается к своему делу.",
                once: false,
              },
            ],
          },
          "pump_watcher": {
            intro: "Хьюго Брент (подрядчик канализационных работ)",
            portraitUrl: "/clear-air/npc/npc_contractor.png",
            talkOptions: [
              {
                id: "pump_watcher_1",
                label: "Трубы снова поют?",
                reply: "(Кричит с верхнего мостика, перекрывая гул поршней.) «Вы слышите, как трубы тянут?! Четыре ноты, мать их! Если эта железная дура из котельной опять приползёт сюда по тоннелю — я спускаться не стану, сами с ней договаривайтесь! Вон там, у левой колонны, паровой вентиль — крутанёте, если начнёт шипеть!»",
                once: true,
              },
              {
                id: "pump_watcher_leave",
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
  edges: [place("riv_coal_wharf", "npc_contractor")],
};
