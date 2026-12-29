import { CLUES } from "../clues";
import { node, place, type Part } from "../build";

export const npc_dalton: Part = {
  nodes: [
    node(
      "npc_dalton",
      "npc",
      {
        title: "Мэри Далтон",
        npcName: "Мэри Далтон",
        npcKey: "npc_dalton",
        portraitUrl: "/clear-air/npc/npc_dalton.png",
        defaultAttitude: "newsroom",
        npcIntro:
          "(Строчит в блокнот, даже не поднимая головы; на столе гранки и двенадцать выписанных фамилий.)\n«Если пришли просить \"придержать полосу до среды\" — дверь за спиной. У меня живой свидетель, редактор завтра отдаст первую страницу. Говорите по делу».",
        attitudes: {
          newsroom: {
            intro:
              "(Строчит в блокнот, даже не поднимая головы; на столе гранки и двенадцать выписанных фамилий.)\n«Если пришли просить \"придержать полосу до среды\" — дверь за спиной. У меня живой свидетель, редактор завтра отдаст первую страницу. Говорите по делу».",
            portraitUrl: "/clear-air/npc/npc_dalton.png",
            talkOptions: [
              {
                id: "newsroom_1",
                label: "Мэри, кто ваш источник? Откуда двенадцать фамилий?",
                reply:
                  "«Назвать фамилию? Ага, чтобы его утром выловили под Бэклундским мостом? Скажу одно: он ночной сторож у Мерроу, и он своими глазами видел, как в Св. Иуду вносили Вайса без сознания — не пешком, а на носилках!»",
                once: true,
                grantClue: CLUES.clue_side3_guard_brother,
              },
              {
                id: "newsroom_2",
                label: "Мэри, не ходите в Св. Иуду одна. Там опасно.",
                reply:
                  "«Ладно, ладно, не делайте такое лицо! Посижу в редакции до вечера, раз клянётесь, что там опасно. Но если вернётесь без материала — я всё равно напишу, и редактор меня не остановит».",
                once: true,
                setFlags: ["side3_mary_warned"],
              },
              {
                id: "newsroom_arthur_intro",
                label: "Мэри, это я. Можно на минуту, без редактора?",
                reply:
                  "«Артур, если ты снова пришёл просить меня \"придержать полосу до среды\" — катись к своему Пайку! У меня двенадцать фамилий и живой свидетель, редактор завтра отдаст мне первую страницу!»",
                once: true,
                requiresCharacterId: "char_arthur",
              },
              {
                id: "newsroom_arthur_warn",
                label: "Мэри, не ходи в Св. Иуду одна. Я тебя прикрою.",
                reply:
                  "«Ладно, ладно, не делай такое лицо, Артур! Посижу в редакции до вечера, раз ты клянёшься, что там опасно. Но если вернёшься без материала — я напишу про твой карточный долг!»",
                once: true,
                requiresCharacterId: "char_arthur",
                setFlags: ["side3_mary_warned"],
              },
              {
                id: "newsroom_press_clean",
                label: "Пишите про табели и лечебницу, без стекла",
                reply:
                  "«Без \"поющего стекла\", только табели, похищения и лечебница? Ладно... честно говоря, после той палаты я сама не хочу, чтобы весь Бэклунд знал, что гудит под мостовой. Договорились».",
                once: true,
                requiresAnyFlags: ["ded_crane_exposed", "ded_merrow_complicit_done"],
                setFlags: ["press_clean_truth"],
              },
              {
                id: "newsroom_press_open",
                label: "Печатайте всё, и про стекло тоже",
                reply:
                  "«Всё? И про стекло, и про то, что гудит под мостовой? Редактор меня убьёт — или сделает знаменитой. Ладно. Завтра первая полоса будет моя».",
                once: true,
                requiresAnyFlags: ["ded_crane_exposed", "ded_merrow_complicit_done"],
                setFlags: ["press_uncensored", "arthur_debt_cleared"],
              },
              {
                id: "newsroom_press_buried",
                label: "Статью придётся похоронить",
                reply:
                  "«Продать это военной разведке?! Вы хуже Пайка. Убирайтесь из моего кабинета — я сама найду типографию, хоть в Тингене!»",
                once: true,
                requiresAnyFlags: ["ded_crane_exposed", "ded_merrow_complicit_done"],
                setFlags: ["press_buried", "arthur_debt_cleared"],
              },
            ],
          },
          abducted: {
            intro:
              "(Сидит на койке со связанными руками; кляп сбит набок, глаза злые, не пустые.)\n«М-м-м!.. Наконец-то живые люди. Развяжите — я говорить буду, даже если горло сорву».",
            portraitUrl: "/clear-air/npc/npc_dalton.png",
            talkOptions: [
              {
                id: "abducted_1",
                label: "Мэри, мы вытащим тебя отсюда",
                reply:
                  "(Срывает кляп.) «Наконец-то! Этот бугай-санитар... он улыбался, когда вязал мне запястья, у него глаза как у дохлой рыбы! Я слышала, как докторша говорила про какой-то люк за прачечной — вытащите меня отсюда, и я переверну весь город!»",
                once: true,
                setFlags: ["side3_mary_saved"],
                setNpcAttitude: { npcId: "npc_dalton", attitude: "saved" },
                moveNpcTo: { npcId: "npc_dalton", locationId: "east_newspaper" },
              },
              {
                id: "abducted_2",
                label: "Кто тебя схватил? Что ты успела увидеть?",
                reply:
                  "«Санитар. Улыбался. Вёз не в палату для гостей — в эту клетку. Докторша за дверью говорила про люк за прачечной. Я всё запомнила. Только верёвки снимите, ради всех святых».",
                once: true,
              },
            ],
          },
          saved: {
            intro:
              "(Снова за своим столом, но блокнот сжат так, что бумага мнётся; голос хриплый после кляпа.)\n«Я жива. Полоса ещё моя. Говорите, что печатать — только не просите меня молчать».",
            portraitUrl: "/clear-air/npc/npc_dalton.png",
            talkOptions: [
              {
                id: "saved_1",
                label: "Пишите про табели и лечебницу, без стекла",
                reply:
                  "«Без \"поющего стекла\", только табели, похищения и лечебница? Ладно... честно говоря, после той палаты я сама не хочу, чтобы весь Бэклунд знал, что гудит под мостовой. Договорились».",
                once: true,
                requiresAnyFlags: ["ded_crane_exposed", "ded_merrow_complicit_done"],
                setFlags: ["press_clean_truth"],
              },
              {
                id: "saved_open",
                label: "Печатайте всё, и про стекло тоже",
                reply:
                  "«Всё? И про стекло, и про то, что гудит под мостовой? Редактор меня убьёт — или сделает знаменитой. Ладно. Завтра первая полоса будет моя».",
                once: true,
                requiresAnyFlags: ["ded_crane_exposed", "ded_merrow_complicit_done"],
                setFlags: ["press_uncensored", "arthur_debt_cleared"],
              },
              {
                id: "saved_2",
                label: "Статью придётся похоронить",
                reply:
                  "«Продать это военной разведке?! Вы хуже Пайка. Убирайтесь из моего кабинета — я сама найду типографию, хоть в Тингене!»",
                once: true,
                requiresAnyFlags: ["ded_crane_exposed", "ded_merrow_complicit_done"],
                setFlags: ["press_buried", "arthur_debt_cleared"],
              },
              {
                id: "saved_arthur_buried",
                label: "Артур просит похоронить статью",
                reply:
                  "«Продать это MI9?! Артур, ты хуже Пайка. Убирайся из моего кабинета — я сама найду типографию, хоть в Тингене!»",
                once: true,
                requiresCharacterId: "char_arthur",
                requiresAnyFlags: ["ded_crane_exposed", "ded_merrow_complicit_done"],
                setFlags: ["press_buried", "arthur_debt_cleared"],
              },
              {
                id: "saved_3",
                label: "Как ты после палаты? Сможешь писать сегодня?",
                reply:
                  "«Запястья ещё горят, а в ушах та улыбка санитара. Писать смогу. Молчать — нет. Принесите имена, табели, что угодно настоящее — и я сяду за гранки».",
                once: true,
              },
            ],
          },
        },
      },
    ),
  ],
  edges: [place("east_newspaper", "npc_dalton")],
};
