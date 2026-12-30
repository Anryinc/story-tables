import { CLUES } from "../clues";
import { node, place, type Part } from "../build";

export const npc_contractor: Part = {
  nodes: [
    node(
      "npc_contractor",
      "npc",
      {
        title: "Хьюго Брент",
        npcName: "Хьюго Брент",
        npcKey: "npc_contractor",
        portraitUrl: "/clear-air/npc/npc_contractor.png",
        defaultAttitude: "wharf_foreman",
        npcIntro:
          "(Прислонился к штабелю балок и выбивает трубку о каблук.)\n«Чего потеряли на причале? Коли спросить надо — спрашивайте, пока кран не заорал».",
        attitudes: {
          wharf_foreman: {
            intro:
              "(Прислонился к штабелю балок и выбивает трубку о каблук.)\n«Чего потеряли на причале? Коли спросить надо — спрашивайте, пока кран не заорал».",
            portraitUrl: "/clear-air/npc/npc_contractor.png",
            talkOptions: [
              {
                id: "wharf_foreman_greet",
                label: "Доброго дня. Вы тут за старшего?",
                reply:
                  "«Вроде того. Брент, Хьюго Брент, артельщик. Под ноги гляньте, тут гвоздей, что комков в каше».",
                once: true,
                setFlags: ["met_contractor"],
              },
              {
                id: "wharf_foreman_1",
                label: "Что там, под насосной?",
                reply:
                  "«Под Бэклундом три города друг на друге гниют: трубы Мерроу, под ними наш кирпич, а ниже чёрный камень, кирка об него искрит. Инженер Вайс туда год назад пробился. Вылез белый как извёстка и велел лаз досками забить».",
                once: true,
                requiresFlag: "met_contractor",
              },
              {
                id: "wharf_foreman_2",
                label: "Как пройти старый коллектор и не пропасть?",
                reply:
                  "«Там чертовщина сидит: наш бывший чистильщик, вроде помер, да передумал. Возьмите на рынке у Старой Мельницы сырого мяса и крупной соли, положите на сухой уступ. Огня и пальбы он не терпит, и в одиночку не суйтесь. Накормите — сам ключи отдаст».",
                once: true,
                requiresFlag: "met_contractor",
                grantClue: CLUES.clue_main_sewer_rule,
              },
              {
                id: "wharf_foreman_3",
                label: "Ваши люди ещё ходят к тому люку?",
                reply:
                  "«Не-а. Люк заперт, доски свежие — после Вайса я туда и за двойную ставку никого не пущу. Кто ночами шастал, не мои. Мои уголь таскают и домой идут, пока голова на плечах».",
                once: true,
                requiresFlag: "met_contractor",
              },
              {
                id: "wharf_foreman_meat",
                label: "Мясо и соль купили. Этого хватит?",
                reply:
                  "«А ну, покажите... Соль крупная, мясо сырое — годится. Кладите на сухой уступ и огнём не машите. Сытый отдаст ключи, а коли нет — я вас не видал».",
                once: true,
                requiresFlag: "met_contractor",
                requiresItemId: "item_raw_meat_salt",
              },
            ],
          },
          pump_watcher: {
            intro:
              "(Орёт с верхнего мостика, перекрывая стук поршней.)\n«Слышите, как трубы тянут?! Громче говорите! И вниз без нужды не лезьте!»",
            portraitUrl: "/clear-air/npc/npc_contractor.png",
            talkOptions: [
              {
                id: "pump_watcher_greet",
                label: "Эй! Добрый вечер! Можно к вам?",
                reply:
                  "«Кому добрый, а у кого трубы воют! Брент я, Хьюго Брент, артельщик! Стойте тут и за перила держитесь!»",
                once: true,
                setFlags: ["met_contractor"],
              },
              {
                id: "pump_watcher_1",
                label: "Трубы опять поют?",
                reply:
                  "«Ещё как, все четыре ноты, мать их! Приползёт по тоннелю та железная дрянь из котельной — я вниз не полезу, сами с ней толкуйте. Зашипит — крутите вентиль, вон, у левой колонны!»",
                once: true,
                requiresFlag: "met_contractor",
              },
              {
                id: "pump_watcher_2",
                label: "Где вентиль, если зашипит?",
                reply:
                  "«У левой колонны, красный маховик! Крутите от себя, а то паром морду обварит. Я на мостике побуду — мне за геройство не платят».",
                once: true,
                requiresFlag: "met_contractor",
              },
              {
                id: "pump_watcher_3",
                label: "Инженер Вайс говорил, что там внизу?",
                reply:
                  "«Говорил: забей и забудь. Сам вылез белый, руки ходуном. А теперь трубы без всякого приказа поют... не нравится мне это, ох не нравится».",
                once: true,
                requiresFlag: "met_contractor",
              },
            ],
          },
        },
      },
    ),
  ],
  edges: [place("riv_coal_wharf", "npc_contractor")],
};
