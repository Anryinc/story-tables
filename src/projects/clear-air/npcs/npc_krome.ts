import { CLUES } from "../clues";
import { itemOf } from "../items";
import { node, place, type Part } from "../build";

export const npc_krome: Part = {
  nodes: [
    node(
      "npc_krome",
      "npc",
      {
        title: "Сайлас Кром (управляющий заводом Мерроу)",
        npcName: "Сайлас Кром (управляющий заводом Мерроу)",
        npcKey: "npc_krome",
        portraitUrl: "/clear-air/npc/npc_krome.png",
        defaultAttitude: "accounting",
        npcIntro: "«Посторонним в табельную вход воспрещён! У меня письменный приказ сэра Осберта — каждый, кто тронет книги ночных смен, поедет в участок!»",
        attitudes: {
          "accounting": {
            intro: "«Посторонним в табельную вход воспрещён! У меня письменный приказ сэра Осберта — каждый, кто тронет книги ночных смен, поедет в участок!»",
            portraitUrl: "/clear-air/npc/npc_krome.png",
            talkOptions: [
              {
                id: "accounting_1",
                label: "Кром, кто гонял ночные смены?",
                reply: "«Тише, чёрт вас дери, за дверью конторщики! Я всего лишь подписывал наряды по \"Статье Б-4\"! Откуда мне было знать, что парень в котельной... что его в трубы втянет?! Если вы ищете, кто гонял ночные смены — спрашивайте с этой мягенькой докторши из Св. Иуды!»",
                once: true,
                setFlags: ["unlock_fac_weiss_office"],
            grantClue: CLUES.clue_main_krome_confession,
            grantItem: itemOf("item_pump_key"),
            unlockLocationId: "fac_weiss_office",
              },
              {
                id: "accounting_leave",
                label: "Отойти",
                reply: "Собеседник кивает и возвращается к своему делу.",
                once: false,
              },
            ],
          },
          "fleeing_barge": {
            intro: "«Посторонним в табельную вход воспрещён! У меня письменный приказ сэра Осберта — каждый, кто тронет книги ночных смен, поедет в участок!»",
            portraitUrl: "/clear-air/npc/npc_krome.png",
            talkOptions: [
              {
                id: "fleeing_barge_1",
                label: "Загнанный в каюту с саквояжем",
                reply: "«Не подходите! У меня в кармане не пистолет, а билет до Притса, и я никому зла не желаю! Забирайте ключ от насосной, забирайте всё — только не отдавайте меня её санитару, он вчера приходил к моему дому!»",
                once: true,
                setFlags: ["flipped"],
            grantClue: CLUES.clue_main_krome_confession,
            grantItem: itemOf("item_pump_key"),
              },
              {
                id: "fleeing_barge_leave",
                label: "Отойти",
                reply: "Собеседник кивает и возвращается к своему делу.",
                once: false,
              },
            ],
          },
          "flipped": {
            intro: "«Посторонним в табельную вход воспрещён! У меня письменный приказ сэра Осберта — каждый, кто тронет книги ночных смен, поедет в участок!»",
            portraitUrl: "/clear-air/npc/npc_krome.png",
            talkOptions: [
              {
                id: "flipped_1",
                label: "Кром, вы готовы дать показания?",
                reply: "«Я всё подпишу, мисс инспектор, клянусь Богиней — и про замурованную стену в котельной, и про деньги из счёта сэра Осберта. Только посадите меня под замок, где не слышно труб».",
                once: true,
              },
              {
                id: "flipped_leave",
                label: "Отойти",
                reply: "Собеседник кивает и возвращается к своему делу.",
                once: false,
              },
            ],
          },
          "silenced": {
            intro: "«Посторонним в табельную вход воспрещён! У меня письменный приказ сэра Осберта — каждый, кто тронет книги ночных смен, поедет в участок!»",
            portraitUrl: "/clear-air/npc/npc_krome.png",
            talkOptions: [
              {
                id: "silenced_1",
                label: "Мистер Кром, вы меня слышите?",
                reply: "(Смотрит пусто, аккуратно перекладывает пустые бланки.) «Всё по уставу. Нарушений нет. Ночная смена закрыта. Освободите помещение».",
                once: true,
              },
              {
                id: "silenced_leave",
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
  edges: [place("fac_accounting", "npc_krome")],
};
