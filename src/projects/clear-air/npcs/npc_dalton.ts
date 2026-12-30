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
          "(Строчит, не поднимая головы; на столе гранки и двенадцать выписанных фамилий)\n«Пришли просить придержать полосу до среды — дверь за спиной. У меня живой свидетель. Говорите по делу».",
        attitudes: {
          newsroom: {
            intro:
              "(Строчит, не поднимая головы; на столе гранки и двенадцать выписанных фамилий)\n«Пришли просить придержать полосу до среды — дверь за спиной. У меня живой свидетель. Говорите по делу».",
            portraitUrl: "/clear-air/npc/npc_dalton.png",
            talkOptions: [
              {
                id: "newsroom_greet",
                label: "Добрый день, мисс Далтон. Не помешаем?",
                reply:
                  "«Помешаете, конечно, но садитесь. Я Мэри. Только быстро: гранки сами себя не вычитают».",
                once: true,
                setFlags: ["met_dalton"],
              },
              {
                id: "newsroom_1",
                label: "Откуда у вас эти двенадцать фамилий?",
                reply:
                  "«Назвать вам имя, чтобы его утром выловили из-под моста? Скажу одно: он ночной сторож у Мерроу. Своими глазами видел, как санитар из Св. Иуды и какая-то дама несли инженера Вайса в фургон — без сознания, на носилках!»",
                once: true,
                requiresFlag: "met_dalton",
                grantClue: CLUES.clue_side3_guard_brother,
              },
              {
                id: "newsroom_2",
                label: "Не ходите в Св. Иуду одна. Там опасно",
                reply:
                  "«Ладно, не делайте такое лицо! Посижу в редакции до вечера, раз клянётесь, что там опасно. Но вернётесь без материала — всё равно напишу».",
                once: true,
                requiresFlag: "met_dalton",
                setFlags: ["side3_mary_warned"],
              },
              {
                id: "newsroom_arthur_intro",
                label: "Мэри, это я. Есть минута без редактора?",
                reply:
                  "«Артур, если опять просить придержать полосу — катись к своему Пайку! У меня двенадцать фамилий и живой свидетель. Завтра первая страница моя».",
                once: true,
                requiresFlag: "met_dalton",
                requiresCharacterId: "char_arthur",
              },
              {
                id: "newsroom_arthur_warn",
                label: "Не ходи туда одна. Я прикрою",
                reply:
                  "«Ох, Артур, ну и лицо у тебя! Ладно, посижу в редакции до вечера. Но вернёшься без материала — напишу про твой карточный долг».",
                once: true,
                requiresFlag: "met_dalton",
                requiresCharacterId: "char_arthur",
                setFlags: ["side3_mary_warned"],
              },
              {
                id: "newsroom_press_clean",
                label: "Пишите только про табели и лечебницу",
                reply:
                  "«Без всякого \"поющего стекла\", только табели, похищения и палата? Ладно. После той лечебницы я и сама не хочу, чтобы весь город знал, что гудит под мостовой».",
                once: true,
                requiresFlag: "met_dalton",
                requiresAnyFlags: ["ded_crane_exposed", "ded_merrow_complicit_done"],
                setFlags: ["press_clean_truth"],
              },
              {
                id: "newsroom_press_open",
                label: "Печатайте всё. И про гул под городом тоже",
                reply:
                  "«Всё? И про стекло, и про то, что гудит под мостовой? Редактор меня убьёт — или сделает знаменитой. Завтра первая полоса будет моя».",
                once: true,
                requiresFlag: "met_dalton",
                requiresAnyFlags: ["ded_crane_exposed", "ded_merrow_complicit_done"],
                setFlags: ["press_uncensored", "arthur_debt_cleared"],
              },
              {
                id: "newsroom_press_buried",
                label: "Статью придётся похоронить",
                reply:
                  "«Похоронить?! Продать это воякам из разведки?! Да вы хуже ростовщика. Вон из кабинета — найду типографию хоть в Тингене!»",
                once: true,
                requiresFlag: "met_dalton",
                requiresAnyFlags: ["ded_crane_exposed", "ded_merrow_complicit_done"],
                setFlags: ["press_buried", "arthur_debt_cleared"],
              },
            ],
          },
          abducted: {
            intro:
              "(Сидит на койке со связанными руками; кляп съехал набок, глаза злые, живые)\n«М-м-м!.. Наконец-то люди. Развяжите — всё расскажу, хоть горло сорву».",
            portraitUrl: "/clear-air/npc/npc_dalton.png",
            talkOptions: [
              {
                id: "abducted_greet",
                label: "Мэри, тише. Это мы",
                reply:
                  "(Выплёвывает обрывок кляпа) «Господи, живые лица! Я уж думала, больше не увижу. Только тише — он где-то рядом».",
                once: true,
                setFlags: ["met_dalton"],
              },
              {
                id: "abducted_1",
                label: "Мы вытащим вас отсюда",
                reply:
                  "(Рвётся из верёвок) «Этот санитар улыбался, когда вязал мне руки, а глаза как у дохлой рыбы! Докторша говорила про какой-то люк за прачечной. Вытащите меня — я переверну весь город!»",
                once: true,
                requiresFlag: "met_dalton",
                setFlags: ["side3_mary_saved"],
                setNpcAttitude: { npcId: "npc_dalton", attitude: "saved" },
                moveNpcTo: { npcId: "npc_dalton", locationId: "east_newspaper" },
              },
              {
                id: "abducted_2",
                label: "Кто вас схватил? Что вы видели?",
                reply:
                  "«Санитар. Улыбался и тащил меня не в палату для гостей, а в эту клетку. Докторша за дверью говорила про люк за прачечной. Снимите верёвки, ради всех святых».",
                once: true,
                requiresFlag: "met_dalton",
              },
            ],
          },
          saved: {
            intro:
              "(Снова за столом, блокнот мнётся в кулаке; голос ещё хриплый)\n«Жива. И полоса всё ещё моя. Говорите, что печатать, — только не просите молчать».",
            portraitUrl: "/clear-air/npc/npc_dalton.png",
            talkOptions: [
              {
                id: "saved_greet",
                label: "Мэри, рады видеть вас за столом",
                reply:
                  "«А уж как я рада этому столу! Садитесь. Чай остыл, зато чернила свежие».",
                once: true,
                setFlags: ["met_dalton"],
              },
              {
                id: "saved_1",
                label: "Пишите только про табели и лечебницу",
                reply:
                  "«Без всякого \"поющего стекла\", только табели, похищения и палата? Ладно. После той лечебницы я и сама не хочу, чтобы весь город знал, что гудит под мостовой».",
                once: true,
                requiresFlag: "met_dalton",
                requiresAnyFlags: ["ded_crane_exposed", "ded_merrow_complicit_done"],
                setFlags: ["press_clean_truth"],
              },
              {
                id: "saved_open",
                label: "Печатайте всё. И про гул под городом тоже",
                reply:
                  "«Всё? И про стекло, и про то, что гудит под мостовой? Редактор меня убьёт — или сделает знаменитой. Завтра первая полоса будет моя».",
                once: true,
                requiresFlag: "met_dalton",
                requiresAnyFlags: ["ded_crane_exposed", "ded_merrow_complicit_done"],
                setFlags: ["press_uncensored", "arthur_debt_cleared"],
              },
              {
                id: "saved_2",
                label: "Статью придётся похоронить",
                reply:
                  "«Похоронить?! Продать это воякам из разведки?! Да вы хуже ростовщика. Вон из кабинета — найду типографию хоть в Тингене!»",
                once: true,
                requiresFlag: "met_dalton",
                requiresAnyFlags: ["ded_crane_exposed", "ded_merrow_complicit_done"],
                setFlags: ["press_buried", "arthur_debt_cleared"],
              },
              {
                id: "saved_arthur_buried",
                label: "Мэри, прошу: похорони статью",
                reply:
                  "«Продать это разведке?! Артур, да ты хуже своего ростовщика. Вон из кабинета — найду типографию хоть в Тингене!»",
                once: true,
                requiresFlag: "met_dalton",
                requiresCharacterId: "char_arthur",
                requiresAnyFlags: ["ded_crane_exposed", "ded_merrow_complicit_done"],
                setFlags: ["press_buried", "arthur_debt_cleared"],
              },
              {
                id: "saved_3",
                label: "Как вы после палаты? Сможете писать?",
                reply:
                  "«Запястья горят, а перед глазами всё та улыбка. Писать смогу, молчать — нет. Принесите имена и табели, и я сяду за гранки».",
                once: true,
                requiresFlag: "met_dalton",
              },
            ],
          },
        },
      },
    ),
  ],
  edges: [place("east_newspaper", "npc_dalton")],
};
