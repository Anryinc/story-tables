import { CLUES } from "../clues";
import { itemOf } from "../items";
import { node, place, type Part } from "../build";

export const npc_krome: Part = {
  nodes: [
    node(
      "npc_krome",
      "npc",
      {
        title: "Сайлас Кром",
        npcName: "Сайлас Кром",
        npcKey: "npc_krome",
        portraitUrl: "/clear-air/npc/npc_krome.png",
        defaultAttitude: "accounting",
        npcIntro:
          "(Вскакивает из-за конторки, прижимая гроссбух к груди; на лбу испарина)\n«Посторонним в табельную нельзя! Приказ сэра Осберта: кто тронет книги ночных смен — поедет в участок!»",
        attitudes: {
          accounting: {
            intro:
              "(Вскакивает из-за конторки, прижимая гроссбух к груди; на лбу испарина)\n«Посторонним в табельную нельзя! Приказ сэра Осберта: кто тронет книги ночных смен — поедет в участок!»",
            portraitUrl: "/clear-air/npc/npc_krome.png",
            talkOptions: [
              {
                id: "accounting_greet",
                label: "Добрый день, мистер Кром. Не пугайтесь",
                reply:
                  "«Добрый? Это у кого как. Я веду табели, и дел у меня по горло. Говорите тихо и уходите».",
                once: true,
                setFlags: ["met_krome"],
              },
              {
                id: "accounting_1",
                label: "Кто гонял людей в ночные смены?",
                reply:
                  "«Тише, за дверью конторщики! Я только подписывал наряды по \"Статье Б-4\", а списки слала та мягонькая докторша из Св. Иуды. Откуда мне было знать, что кочегара затянет в трубы?! Вот ключ от насосной, кабинет инженера открыт — и меня тут не было!»",
                once: true,
                requiresFlag: "met_krome",
                setFlags: ["unlock_fac_weiss_office"],
                grantClue: CLUES.clue_main_krome_confession,
                grantItem: itemOf("item_pump_key"),
                unlockLocationId: "fac_weiss_office",
              },
              {
                id: "accounting_2",
                label: "Почему нельзя открыть книги ночных смен?",
                reply:
                  "«Потому что приказ! Там... сверхурочные, премии, ничего такого, за что сажают. Уходите, пока я не кликнул охрану».",
                once: true,
                requiresFlag: "met_krome",
              },
              {
                id: "accounting_3",
                label: "Где ключ от кабинета пропавшего инженера?",
                reply:
                  "(Прикрывает ладонью связку на поясе) «Кабинет опечатан. Вайс пропал, а бумаги заводские. И не смотрите так на ключи — не дам... то есть не обязан».",
                once: true,
                requiresFlag: "met_krome",
              },
            ],
          },
          fleeing_barge: {
            intro:
              "(Забился в угол каюты, саквояж прижат к груди, билет дрожит в пальцах)\n«Не подходите! У меня не пистолет, а билет до Притса. Я никому зла не желаю!»",
            portraitUrl: "/clear-air/npc/npc_krome.png",
            talkOptions: [
              {
                id: "fleeing_barge_greet",
                label: "Мистер Кром, это всего лишь мы",
                reply:
                  "«Всего лишь? Я умираю от каждого шага по трапу. Ладно, закройте дверь. И свет не зажигайте».",
                once: true,
                setFlags: ["met_krome"],
              },
              {
                id: "fleeing_barge_1",
                label: "Куда вы бежите с этой кассой?",
                reply:
                  "«Куда угодно, лишь бы подальше! Вчера к моему дому приходил санитар той докторши, что слала мне списки на ночь. Забирайте ключ от насосной, забирайте всё — только не отдавайте меня ему!»",
                once: true,
                requiresFlag: "met_krome",
                setFlags: ["flipped", "krome_flipped"],
                grantClue: CLUES.clue_main_krome_confession,
                grantItem: itemOf("item_pump_key"),
              },
              {
                id: "fleeing_barge_2",
                label: "Отдайте ключ от насосной, и мы вас не тронем",
                reply:
                  "(Швыряет латунный ключ на койку) «Берите, мне он больше не нужен! Только не тащите меня обратно на завод. Там гудящие трубы... и этот санитар у крыльца».",
                once: true,
                requiresFlag: "met_krome",
              },
              {
                id: "fleeing_barge_3",
                label: "Кто приходил к вам вчера?",
                reply:
                  "«Высокий, белый халат под пальто. Улыбался, как на похоронах. Сказал, докторшу беспокоит мой сон — тут я саквояж и собрал».",
                once: true,
                requiresFlag: "met_krome",
              },
            ],
          },
          flipped: {
            intro:
              "(Сгорбился, без прежней конторской спеси; руки сложены, будто уже в наручниках)\n«Я всё скажу. Только посадите меня туда, где не слышно труб. Прошу вас».",
            portraitUrl: "/clear-air/npc/npc_krome.png",
            talkOptions: [
              {
                id: "flipped_greet",
                label: "Мистер Кром, как вы держитесь?",
                reply:
                  "«Плохо держусь. Закрою глаза — трубы гудят. Спрашивайте, пока я не струсил».",
                once: true,
                setFlags: ["met_krome"],
              },
              {
                id: "flipped_1",
                label: "Вы готовы дать показания?",
                reply:
                  "«Всё подпишу, клянусь Богиней. И про замурованную стену в котельной, и про деньги со счёта сэра Осберта. Только заприте меня подальше от труб».",
                once: true,
                requiresFlag: "met_krome",
              },
              {
                id: "flipped_2",
                label: "Что за замурованная стена в котельной?",
                reply:
                  "«После того случая с кочегаром велели заложить проход. Сказали, материал перегрелся. Кирпич я не клал, только молчал, а теперь скажу».",
                once: true,
                requiresFlag: "met_krome",
              },
              {
                id: "flipped_3",
                label: "Кто присылал график ночных смен?",
                reply:
                  "«Докторша из Св. Иуды: списки, часы, кого ставить. Сэр Осберт кивал, я подписывал — вот и вся моя храбрость. Пишите, от подписи не откажусь».",
                once: true,
                requiresFlag: "met_krome",
              },
            ],
          },
          silenced: {
            intro:
              "(Смотрит сквозь вас и перекладывает пустые бланки; голос ровный, как линейка)\n«Всё по уставу. Нарушений нет. Освободите помещение».",
            portraitUrl: "/clear-air/npc/npc_krome.png",
            talkOptions: [
              {
                id: "silenced_greet",
                label: "Добрый день, мистер Кром",
                reply:
                  "(Не поднимает глаз) «Добрый день. Приёма нет. Всё по уставу».",
                once: true,
                setFlags: ["met_krome"],
              },
              {
                id: "silenced_1",
                label: "Кром, вы меня слышите?",
                reply:
                  "(Выравнивает стопку бланков по краю стола) «Слышу. Нарушений нет. Ночная смена закрыта».",
                once: true,
                requiresFlag: "met_krome",
              },
              {
                id: "silenced_2",
                label: "Где книги смен и ключ от насосной?",
                reply:
                  "«Книги в порядке. Ключи на месте. Освободите помещение».",
                once: true,
                requiresFlag: "met_krome",
              },
              {
                id: "silenced_3",
                label: "Вы же хотели бежать. Помните баржу?",
                reply:
                  "(Даже не моргает) «Никакой баржи. Всё по уставу. Освободите помещение».",
                once: true,
                requiresFlag: "met_krome",
              },
            ],
          },
        },
      },
    ),
  ],
  edges: [place("fac_accounting", "npc_krome")],
};
