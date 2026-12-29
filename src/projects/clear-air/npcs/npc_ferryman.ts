import { CLUES } from "../clues";
import { itemOf } from "../items";
import { node, place, type Part } from "../build";

export const npc_ferryman: Part = {
  nodes: [
    node(
      "npc_ferryman",
      "npc",
      {
        title: "Старый Барнаби (паромщик на Тассоке)",
        npcName: "Старый Барнаби (паромщик на Тассоке)",
        npcKey: "npc_ferryman",
        portraitUrl: "/clear-air/npc/npc_ferryman.png",
        defaultAttitude: "indebted",
        npcIntro: "«Туман как каша, вёсла тяжёлые, а речная полиция нынче злая. Два соли с носа — и перевезу хоть к барже Мерроу, хоть на тот берег. Дорого? Так идите по мосту, умники!»",
        attitudes: {
          "indebted": {
            intro: "«Туман как каша, вёсла тяжёлые, а речная полиция нынче злая. Два соли с носа — и перевезу хоть к барже Мерроу, хоть на тот берег. Дорого? Так идите по мосту, умники!»",
            portraitUrl: "/clear-air/npc/npc_ferryman.png",
            talkOptions: [
              {
                id: "indebted_1",
                label: "Про долг и грузчиков",
                reply: "«Не я живодёр, а Пайк-ростовщик! У него закладная на мою лодку — просрочу в пятницу, и по миру пойду А грузчики у моста никуда не пропадали — мы с ними по ночам контрабандный уголь таскаем Скинете с меня Пайка — возить вас буду даром, да ещё покажу речной лаз под насосную».",
                once: true,
                grantClue: CLUES.clue_side2_ferry_debt,
              },
              {
                id: "indebted_leave",
                label: "Отойти",
                reply: "Собеседник кивает и возвращается к своему делу.",
                once: false,
              },
            ],
          },
          "freed": {
            intro: "«Туман как каша, вёсла тяжёлые, а речная полиция нынче злая. Два соли с носа — и перевезу хоть к барже Мерроу, хоть на тот берег. Дорого? Так идите по мосту, умники!»",
            portraitUrl: "/clear-air/npc/npc_ferryman.png",
            talkOptions: [
              {
                id: "freed_1",
                label: "Закладную мы закрыли. Перевезёте?",
                reply: "(Рвёт закладную на клочки и кидает в жёлтую воду.) «Вот это по-человечески! Залезайте, только фонари прикрутите — за третьей сваей Бэклундского моста решётка подпилена, аккурат в старую канализацию выведет. И Дэнни Муру я уже шепнул, что вам можно верить».",
                once: true,
                grantClue: CLUES.clue_side2_river_grate,
              },
              {
                id: "freed_leave",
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
  edges: [place("riv_ferry_pier", "npc_ferryman")],
};
