import { CLUES } from "../clues";
import { node, place, type Part } from "../build";

export const npc_orderly: Part = {
  nodes: [
    node(
      "npc_orderly",
      "npc",
      {
        title: "Ганс Мюллер",
        npcName: "Ганс Мюллер",
        npcKey: "npc_orderly",
        portraitUrl: "/clear-air/npc/npc_orderly.png",
        defaultAttitude: "clinic_guard",
        npcIntro:
          "(Улыбается одними губами и поправляет манжет; от него пахнет карболкой)\n«Тише, пожалуйста. Пациентам нужен сон. Доктор Крейн просила никого не беспокоить, а я очень не люблю её огорчать».",
        attitudes: {
          clinic_guard: {
            intro:
              "(Улыбается одними губами и поправляет манжет; от него пахнет карболкой)\n«Тише, пожалуйста. Пациентам нужен сон. Доктор Крейн просила никого не беспокоить, а я очень не люблю её огорчать».",
            portraitUrl: "/clear-air/npc/npc_orderly.png",
            talkOptions: [
              {
                id: "clinic_guard_greet",
                label: "Добрый вечер. Вы здесь дежурный?",
                reply:
                  "«Добрый вечер. Меня зовут Ганс, я берегу тишину. Пожалуйста, говорите шёпотом».",
                once: true,
                setFlags: ["met_orderly"],
              },
              {
                id: "clinic_guard_1",
                label: "Можно пройти к пациентам?",
                reply:
                  "«Нет, пожалуйста. Пациенты спят. Доктор не разрешала, а я делаю только то, что разрешает доктор».",
                once: true,
                requiresFlag: "met_orderly",
              },
              {
                id: "clinic_guard_2",
                label: "Мы от доктора Крейн. Она оставляла пропуск?",
                reply:
                  "«Доктор сама решает, кого пускать, а мне она ничего не говорила. Подождите в холле, чай принесут. Кричать не нужно — у нас от хлопка двери падают в обморок».",
                once: true,
                requiresFlag: "met_orderly",
              },
              {
                id: "clinic_guard_3",
                label: "Почему там так тихо? Дети тоже спят?",
                reply:
                  "(Улыбка не меняется) «Тишина лечит. Кто шумит, тому дают капли. Вы ведь не хотите мешать лечению, правда?»",
                once: true,
                requiresFlag: "met_orderly",
              },
              {
                id: "clinic_guard_pass",
                label: "Вот пропуск с подписью доктора. Пропустите?",
                reply:
                  "(Разглядывает синюю печать чуть дольше, чем нужно) «Подпись доктора. Хорошо. Не больше двоих и без свистков, а проснётся кто — уйдёте сразу».",
                once: true,
                requiresFlag: "met_orderly",
                requiresItemId: "item_clinic_pass",
              },
            ],
          },
          waiter_assassin: {
            intro:
              "(В ливрее официанта, с серебряным подносом; глаза холодные, выговор мягкий, ленбургский)\n«Портвейн, господа? Сегодня очень тихий ветер. Прошу не загораживать проход к колонне».",
            portraitUrl: "/clear-air/npc/npc_orderly_waiter.png",
            talkOptions: [
              {
                id: "waiter_assassin_greet",
                label: "Официант, на минуту",
                reply:
                  "«Добрый вечер. Я занят, у меня заказ. Доктор просила не опоздать».",
                once: true,
                setFlags: ["met_orderly"],
              },
              {
                id: "waiter_assassin_1",
                label: "Что вы несёте сэру Осберту?",
                reply:
                  "(Склоняется над подносом, говорит тихо и мягко) «Портвейн от доктора Крейн для сэра Осберта. Она просила напомнить: на балконе сегодня очень тихий ветер».",
                once: true,
                requiresFlag: "met_orderly",
              },
              {
                id: "waiter_assassin_2",
                label: "Отойдите от сэра Осберта, Ганс",
                reply:
                  "«Отойдите вы. У вас в головах слишком много шума. Один укол — и станет тихо, как в снегу».",
                once: true,
                requiresFlag: "met_orderly",
              },
              {
                id: "waiter_assassin_3",
                label: "Вы же санитар из Св. Иуды. Что вы тут делаете?",
                reply:
                  "«Сегодня я подаю вино. Доктор просила не беспокоить гостей. Отойдите от подноса, шум здесь никому не нужен».",
                once: true,
                requiresFlag: "met_orderly",
              },
            ],
          },
          chamber_guard: {
            intro:
              "(Стоит у медных скоб, руки за спиной; улыбка та же, а больничной мягкости в голосе нет)\n«Дальше нельзя. Доктор работает. Будете шуметь — я сделаю тихо».",
            portraitUrl: "/clear-air/npc/npc_orderly.png",
            talkOptions: [
              {
                id: "chamber_guard_greet",
                label: "Ганс, мы только поговорить",
                reply:
                  "«Говорить можно. Тихо. Пройти нельзя».",
                once: true,
                setFlags: ["met_orderly"],
              },
              {
                id: "chamber_guard_1",
                label: "Ганс, она стёрла вам память о доме",
                reply:
                  "«Она спасла меня! Я больше не вижу, как горит мой дом под Ленбургом, и не слышу криков. А вы хотите вернуть всему городу его кошмары?! Только через мой труп!»",
                once: true,
                requiresFlag: "met_orderly",
                grantClue: CLUES.clue_side4_muller_past,
              },
              {
                id: "chamber_guard_2",
                label: "Вы помните Ленбург? Семью?",
                reply:
                  "(На миг взгляд пустеет, потом снова твердеет) «Помню покой. Доктор дала покой. Остальное — лишний шум, отойдите от пульта».",
                once: true,
                requiresFlag: "met_orderly",
              },
              {
                id: "chamber_guard_3",
                label: "Ганс, вы же сами себя в клетку сажаете",
                reply:
                  "«Клетка лучше огня. Вы на том мосту не стояли — и не вам решать, что мне помнить. Ещё шаг — и я закрою вам рот навсегда».",
                once: true,
                requiresFlag: "met_orderly",
              },
            ],
          },
        },
      },
    ),
  ],
  edges: [place("upp_clinic_lobby", "npc_orderly")],
};
