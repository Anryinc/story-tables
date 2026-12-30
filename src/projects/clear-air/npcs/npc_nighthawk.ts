import { CLUES } from "../clues";
import { itemOf } from "../items";
import { node, place, type Part } from "../build";

export const npc_nighthawk: Part = {
  nodes: [
    node(
      "npc_nighthawk",
      "npc",
      {
        title: "Капитан Дункан Вейл",
        npcName: "Капитан Дункан Вейл",
        npcKey: "npc_nighthawk",
        portraitUrl: "/clear-air/npc/npc_nighthawk.png",
        defaultAttitude: "watching",
        npcIntro:
          "(Трёт глаза в тени часовенной арки; на лацкане тускло блестит серебряный полумесяц.)\n«Рынок сегодня дёрганый, а я вторые сутки на ногах. Дело к Церкви — давайте коротко. Уличные байки — это мимо».",
        attitudes: {
          watching: {
            intro:
              "(Трёт глаза в тени часовенной арки; на лацкане тускло блестит серебряный полумесяц.)\n«Рынок сегодня дёрганый, а я вторые сутки на ногах. Дело к Церкви — давайте коротко. Уличные байки — это мимо».",
            portraitUrl: "/clear-air/npc/npc_nighthawk.png",
            talkOptions: [
              {
                id: "greet_watching",
                label: "Добрый вечер, капитан. Тяжёлая смена?",
                reply:
                  "«Они все тяжёлые. Вейл, здравствуйте. Встаньте в тень, не маячьте на виду».",
                once: true,
                setFlags: ["met_nighthawk"],
              },
              {
                id: "watching_1",
                label: "Листовки с перевёрнутым глазом — это Орден?",
                reply:
                  "«Вот и я гадаю: настоящий Орден Авроры или чья-то дешёвая ширма. Принесите факт, не слух. Церковь не может бегать за каждой бумажкой».",
                once: true,
                requiresFlag: "met_nighthawk",
              },
              {
                id: "watching_martin",
                label: "Это Хейл, капитан. Тут можно говорить?",
                reply:
                  "«Можно, Хейл. Не зря же я оставил тебе право стучаться в эту арку, не заставь пожалеть. На рынке опять листовки с перевёрнутым глазом: это впрямь Орден Авроры или ширма?»",
                once: true,
                requiresFlag: "met_nighthawk",
                requiresCharacterId: "char_martin",
              },
              {
                id: "watching_2",
                label: "Вы здесь из-за пропавших рабочих?",
                reply:
                  "«Я здесь из-за того, что Церковь не любит называть вслух. Пропавшие кочегары — забота участка, пока не запахнет ритуалом. Не путайте, где чья юрисдикция».",
                once: true,
                requiresFlag: "met_nighthawk",
              },
            ],
          },
          distracted_false_lead: {
            intro:
              "(Он уже не один: у арки люди в чёрном, рынок оцепляют без единого крика.)\n«Всё, поговорили. Отойдите с дороги и не мешайте зачистке».",
            portraitUrl: "/clear-air/npc/npc_nighthawk.png",
            talkOptions: [
              {
                id: "greet_distracted_false_lead",
                label: "Капитан, добрый вечер. Минуту!",
                reply:
                  "«Здравствуйте, и минуты у меня нет. Ладно, говорите, только из-за оцепления».",
                once: true,
                setFlags: ["met_nighthawk"],
              },
              {
                id: "distracted_false_lead_1",
                label: "Вы уверены, что это Орден?",
                reply:
                  "«Орден Авроры в Восточном районе — этого мне достаточно. Мои люди берут в кольцо рынок и типографию. Уходите с дороги».",
                once: true,
                requiresFlag: "met_nighthawk",
                setFlags: ["false_aurora_active"],
              },
              {
                id: "distracted_false_lead_2",
                label: "А если листовки — ширма, а беда не тут?",
                reply:
                  "«Ширма или нет, а знак Ордена на стене. Сначала зачистка, споры потом. Уходите. Сейчас».",
                once: true,
                requiresFlag: "met_nighthawk",
              },
            ],
          },
          allied: {
            intro:
              "(Коротко кивает; рыночной настороженности больше нет, голос тише.)\n«Всё, о юрисдикции доспорили. Говорите, что нужно для Камеры, времени мало».",
            portraitUrl: "/clear-air/npc/npc_nighthawk.png",
            talkOptions: [
              {
                id: "greet_allied",
                label: "Капитан. Спасибо, что пришли",
                reply:
                  "«Здравствуйте ещё раз. Благодарить будете, если все поднимемся обратно. Выкладывайте».",
                once: true,
                setFlags: ["met_nighthawk"],
              },
              {
                id: "allied_1",
                label: "Это не Орден Авроры под Червудом, капитан?",
                reply:
                  "«Нет. Остаток Зрителя, Четвёртая эпоха — старее любой шайки с глазом на флаге. Возьмите пластину Тишины: в камере она держит рассудок два раунда. Холт до саркофага не успеет — я подведу резерв. И стекло военной разведке не отдавайте: Корона верит, что приручит ангела, а платит город».",
                once: true,
                requiresFlag: "met_nighthawk",
                grantItem: itemOf("item_evernight_charm"),
                grantClue: CLUES.clue_side3_press_risk,
              },
              {
                id: "allied_martin",
                label: "Хейл готов идти вниз. Прикроете?",
                reply:
                  "«Возьми пластину, Хейл. Стекло MI9 не отдавай. Опоздает Холт — подведу резервный саркофаг. И без геройства там, слышишь?»",
                once: true,
                requiresFlag: "met_nighthawk",
                requiresCharacterId: "char_martin",
              },
              {
                id: "allied_2",
                label: "А если сосуд достанется Короне?",
                reply:
                  "«Корона решит, что сумеет приручить ангела. Потом будет считать мёртвых. Стекло не должно попасть в их ящик — запомните это крепче любой молитвы».",
                once: true,
                requiresFlag: "met_nighthawk",
              },
            ],
          },
        },
      },
    ),
  ],
  edges: [place("east_market", "npc_nighthawk")],
};
