import { CLUES } from "../clues";
import { itemOf } from "../items";
import { node, place, type Part } from "../build";

export const npc_dalton: Part = {
  nodes: [
    node(
      "npc_dalton",
      "npc",
      {
        title: "Мэри Далтон (журналистка «Бэклундского вестника»)",
        npcName: "Мэри Далтон (журналистка «Бэклундского вестника»)",
        npcKey: "npc_dalton",
        portraitUrl: "/clear-air/npc/npc_dalton.png",
        defaultAttitude: "newsroom",
        npcIntro: "«Артур, если ты снова пришёл просить меня \"придержать полосу до среды\" — катись к своему Пайку! У меня двенадцать фамилий и живой свидетель, редактор завтра отдаст мне первую страницу!»",
        attitudes: {
          "newsroom": {
            intro: "«Артур, если ты снова пришёл просить меня \"придержать полосу до среды\" — катись к своему Пайку! У меня двенадцать фамилий и живой свидетель, редактор завтра отдаст мне первую страницу!»",
            portraitUrl: "/clear-air/npc/npc_dalton.png",
            talkOptions: [
              {
                id: "newsroom_1",
                label: "Про источник",
                reply: "«Назвать фамилию? Ага, чтобы его утром выловили под Бэклундским мостом? Скажу одно: он ночной сторож у Мерроу, и он своими глазами видел, как в Св. Иуду вносили Вайса без сознания — не пешком, а на носилках!»",
                once: true,
                grantClue: CLUES.clue_side3_guard_brother,
              },
              {
                id: "newsroom_2",
                label: "Мэри, не ходи в Св. Иуду одна",
                reply: "«Ладно, ладно, не делай такое лицо, Артур! Посижу в редакции до вечера, раз ты клянёшься, что там опасно. Но если вернёшься без материала — я напишу про твой карточный долг!»",
                once: true,
                setFlags: ["side3_mary_warned"],
              },
              {
                id: "newsroom_press_clean",
                label: "Пиши про табели и лечебницу, без стекла",
                reply: "«Без \"поющего стекла\", только табели, похищения и лечебница? Ладно... честно говоря, после той палаты я сама не хочу, чтобы весь Бэклунд знал, что гудит под мостовой. Договорились».",
                once: true,
                requiresAnyFlags: ["ded_crane_exposed", "ded_merrow_complicit_done"],
                setFlags: ["press_clean_truth"],
              },
              {
                id: "newsroom_press_open",
                label: "Печатай всё, и про стекло тоже",
                reply: "«Всё? И про стекло, и про то, что гудит под мостовой? Редактор меня убьёт — или сделает знаменитой. Ладно, Артур. Завтра первая полоса будет моя».",
                once: true,
                requiresAnyFlags: ["ded_crane_exposed", "ded_merrow_complicit_done"],
                setFlags: ["press_uncensored", "arthur_debt_cleared"],
              },
              {
                id: "newsroom_press_buried",
                label: "Статью придётся похоронить",
                reply: "«Продать это MI9?! Артур, ты хуже Пайка. Убирайся из моего кабинета — я сама найду типографию, хоть в Тингене!»",
                once: true,
                requiresAnyFlags: ["ded_crane_exposed", "ded_merrow_complicit_done"],
                setFlags: ["press_buried", "arthur_debt_cleared"],
              },
              {
                id: "newsroom_leave",
                label: "Отойти",
                reply: "Собеседник кивает и возвращается к своему делу.",
                once: false,
              },
            ],
          },
          "abducted": {
            intro: "«Артур, если ты снова пришёл просить меня \"придержать полосу до среды\" — катись к своему Пайку! У меня двенадцать фамилий и живой свидетель, редактор завтра отдаст мне первую страницу!»",
            portraitUrl: "/clear-air/npc/npc_dalton.png",
            talkOptions: [
              {
                id: "abducted_1",
                label: "Мэри, мы вытащим тебя отсюда",
                reply: "«М-м-м!.. (срывает кляп) ...наконец-то! Этот бугай-санитар... он улыбался, когда вязал мне запястья, у него глаза как у дохлой рыбы! Я слышала, как докторша говорила про какой-то люк за прачечной — вытащите меня отсюда, и я переверну весь город!»",
                once: true,
                setFlags: ["side3_mary_saved"],
                setNpcAttitude: { npcId: "npc_dalton", attitude: "saved" },
                moveNpcTo: { npcId: "npc_dalton", locationId: "east_newspaper" },
              },
              {
                id: "abducted_leave",
                label: "Отойти",
                reply: "Собеседник кивает и возвращается к своему делу.",
                once: false,
              },
            ],
          },
          "saved": {
            intro: "«Артур, если ты снова пришёл просить меня \"придержать полосу до среды\" — катись к своему Пайку! У меня двенадцать фамилий и живой свидетель, редактор завтра отдаст мне первую страницу!»",
            portraitUrl: "/clear-air/npc/npc_dalton.png",
            talkOptions: [
              {
                id: "saved_1",
                label: "Пиши про табели и лечебницу, без стекла",
                reply: "«Без \"поющего стекла\", только табели, похищения и лечебница? Ладно... честно говоря, после той палаты я сама не хочу, чтобы весь Бэклунд знал, что гудит под мостовой. Договорились».",
                once: true,
                requiresAnyFlags: ["ded_crane_exposed", "ded_merrow_complicit_done"],
                setFlags: ["press_clean_truth"],
              },
              {
                id: "saved_open",
                label: "Печатай всё, и про стекло тоже",
                reply: "«Всё? И про стекло, и про то, что гудит под мостовой? Редактор меня убьёт — или сделает знаменитой. Ладно, Артур. Завтра первая полоса будет моя».",
                once: true,
                requiresAnyFlags: ["ded_crane_exposed", "ded_merrow_complicit_done"],
                setFlags: ["press_uncensored", "arthur_debt_cleared"],
              },
              {
                id: "saved_2",
                label: "Статью придётся похоронить",
                reply: "«Продать это MI9?! Артур, ты хуже Пайка. Убирайся из моего кабинета — я сама найду типографию, хоть в Тингене!»",
                once: true,
                requiresAnyFlags: ["ded_crane_exposed", "ded_merrow_complicit_done"],
                setFlags: ["press_buried", "arthur_debt_cleared"],
              },
              {
                id: "saved_leave",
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
  edges: [place("east_newspaper", "npc_dalton")],
};
