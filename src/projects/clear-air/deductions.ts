import type { DeductionRule } from "@/lib/scenario/types";

export const deductions: DeductionRule[] = [
  {
    id: "ded_true_pump_origin",
    title: "Откуда на самом деле приходит колыбельная?",
    truth: true,
    requiresClueIds: ["clue_main_copper_shavings", "clue_main_shaw_jacket"],
    result:
      "Стружка красной меди с внутренней нарезкой в кулаке Питера Шоу и наряд в его куртке сходятся в одной точке: рабочие теряли память не в обычных цехах, а на ночных продувках в Первой насосной станции у Тассока. Именно там трубы начинают петь.",
    setFlags: ["ded_pump_origin_done"],
    unlockLocationId: "riv_pump_station",
  },
  {
    id: "ded_true_aurora_fake",
    title: "Кто на самом деле напечатал листовки Ордена Авроры?",
    truth: true,
    requiresClueIds: ["clue_false1_aurora_flyer", "clue_false1_same_press"],
    result:
      "Никакого Ордена Авроры в Восточном районе нет. Листовки «Слушающего Пастыря» отпечатаны тем же битым шрифтом со сколотой литерой «А», что и афиши выставки Мерроу, по заказу человека с ленбургским выговором и запахом карболки. Это дымовая завеса, чтобы отвести Ночных ястребов.",
    setFlags: ["ded_aurora_debunked"],
    clearFlags: ["false_aurora_active"],
    setNpcAttitude: { npcId: "npc_nighthawk", attitude: "allied" },
  },
  {
    id: "ded_true_intis_separate",
    title: "Связан ли интисский шпион с пропажей рабочих?",
    truth: true,
    requiresClueIds: ["clue_side1_briggs_note", "clue_side1_delacroix_wine"],
    result:
      "Анри Делакруа действительно купил чертёж обычного сетчатого фильтра № 19-Ф у Томаса Бриггса, чтобы тот оплатил лекарство для больной дочери. Это заурядная кража патента — к потере памяти и пропаже двенадцати рабочих интисцы непричастны.",
    setFlags: ["ded_intis_cleared"],
    clearFlags: ["false_intis_blamed"],
  },
  {
    id: "ded_true_moore_savior",
    title: "Куда на самом деле исчезли пятеро рабочих из списка?",
    truth: true,
    requiresClueIds: ["clue_main_union_tools", "clue_main_moore_sheltered"],
    result:
      "Дэниэл Мур никого не похищал. Пятеро рабочих, включая Клару Роуэн (жетон № 114), сами сбежали с ночных смен — а профсоюз спрятал их в старом кирпичном коллекторе и забрал жетоны, чтобы охрана Крома не пришла к их семьям.",
    setFlags: ["ded_moore_cleared"],
    clearFlags: ["false_union_accused"],
    setNpcAttitude: { npcId: "npc_moore", attitude: "trusted_ally" },
  },
  {
    id: "ded_true_boiler_origin",
    title: "Что за тварь замурована в котельной завода?",
    truth: true,
    requiresClueIds: ["clue_main_boiler_wall", "clue_main_acoustic_pipes"],
    result:
      "14 июня рабочий-Потусторонний (жетон № 088) потерял контроль во время первой продувки и сросся с котлом. Теперь «Котельный сборщик» ненавидит шестую октаву и крушит всё, что её издаёт — значит, его можно обойти в тишине или натравить на трубы Крейн с помощью камертона.",
    setFlags: ["ded_boiler_understood"],
  },
  {
    id: "ded_true_merrow_complicit",
    title: "Какова истинная роль сэра Осберта Мерроу?",
    truth: true,
    requiresClueIds: ["clue_main_forged_timesheets"],
    requiresAnyClueIds: ["clue_main_merrow_admission", "clue_main_krome_confession", "clue_side2_pike_books"],
    requiresClueCount: 1,
    result:
      "Сэр Осберт виновен в жадности и сокрытии: спасаясь от долгов и стачек, он оплачивал «Статью Б-4» из личного счёта и разрешил доктору Крейн ночные продувки. Но он обычный человек, которого использовали втёмную.",
    setFlags: ["ded_merrow_complicit_done"],
  },
  {
    id: "ded_true_weiss_hypnotized",
    title: "Почему инженер Теодор Вайс признаётся в преступлении?",
    truth: true,
    requiresClueIds: ["clue_main_weiss_confession"],
    requiresAnyClueIds: [
      "clue_main_weiss_ruler_code",
      "clue_main_hypnosis_trace",
      "clue_side2_barge_lead",
      "clue_side1_lead_hint",
      "clue_side3_guard_brother",
    ],
    requiresClueCount: 1,
    result:
      "Вайс не преступник, а жертва. Накануне исчезновения он скупал листовой свинец, рассчитывал противофазу для глушения шестой октавы и был доставлен в Св. Иуду без сознания. Его ровное признание — результат Гипноза Зрителя шестой последовательности.",
    setFlags: ["ded_weiss_innocent"],
  },
  {
    id: "ded_true_crane_mastermind",
    title: "Кто на самом деле стоит за экспериментами над памятью?",
    truth: true,
    requiresAnyClueIds: [
      "clue_main_crane_protocols",
      "clue_main_infirmary_transfers",
      "clue_main_overheard_quarrel",
      "clue_main_crane_gloves",
      "clue_false1_muller_order",
      "clue_side4_muller_past",
      "clue_false3_smuggler_note",
      "clue_side2_pike_books",
      "clue_false2_laudanum_vials",
    ],
    requiresClueCount: 3,
    result:
      "Благотворительница Элеонора Крейн — Гипнотизёр Психологических алхимиков. Через «Статью Б-4» и закрытое крыло Св. Иуды она превратила выставку «Чистое дыхание» в гигантский опыт: выкачивая память рабочих в древний сосуд, она готовится в 20:00 «вылечить» от боли весь Бэклунд.",
    setFlags: ["ded_crane_exposed"],
  },
  {
    id: "ded_true_network_weapon",
    title: "Что произойдёт в 20:00, когда откроют главный клапан?",
    truth: true,
    requiresClueIds: ["clue_main_acoustic_pipes"],
    requiresAnyClueIds: ["clue_main_crane_protocols", "clue_side1_expo_crates", "clue_side3_banquet_list"],
    requiresClueCount: 1,
    result:
      "Вентиляционная сеть Червуда — двухточечный контур. В 20:00 главный клапан Башни направит колыбельную прямо на 204 гостя банкета и жилую дугу Восточного района. Чтобы остановить запуск без взрыва, необходимо обезвредить оба узла: Башню и Камеру.",
    setFlags: ["ded_two_nodes_known"],
  },
  {
    id: "ded_true_choir_trap",
    title: "Кому на самом деле служит голос внутри «Стеклянного хора»?",
    truth: true,
    requiresClueIds: ["clue_main_fourth_warning"],
    requiresAnyClueIds: ["clue_main_lullaby_anchor", "clue_main_choir_vision", "clue_side4_child_drawings"],
    requiresClueCount: 1,
    result:
      "Остаток безымянного ангела Зрителя внутри стекла не пленник Крейн — он её кукловод. Его «помощь» — приманка: он вырезал из видений плиты Четвёртой эпохи, чтобы заставить нас снять медные скобы без свинцового саркофага и выпустить его в город.",
    setFlags: ["ded_choir_truth_known"],
    clearFlags: ["false_choir_trusted"],
  },
  {
    id: "ded_true_mi9_coverup",
    title: "Чего на самом деле добивается Альфред Грив и MI9?",
    truth: true,
    requiresClueIds: ["clue_main_merrow_finance", "clue_side1_mi9_watch"],
    result:
      "Отделу 9 безразличны и рабочие, и интисский шпион. Грив хочет тихо забрать сосуд Четвёртой эпохи для Короны и вывести из-под суда дом Мерроу — поставщика котлов для Южного флота.",
    setFlags: ["ded_mi9_agenda_known"],
  },
  {
    id: "ded_true_clinic_shortcut",
    title: "Как Элеонора Крейн незаметно спускается к резонатору?",
    truth: true,
    requiresClueIds: ["clue_side4_laundry_door", "clue_side4_drowned_worker"],
    result:
      "Железная дверца за прачечной Св. Иуды ведёт напрямую в Запечатанную галерею Четвёртой эпохи. Именно этим ходом Крейн и Мюллер спускаются к сосуду — им можно обойти затопленный тоннель.",
    setFlags: ["ded_clinic_shortcut_open"],
    unlockExit: { from: "upp_clinic_ward", to: "und_fourth_gallery" },
  },
  {
    id: "ded_false_aurora_cult",
    title: "За пропажей рабочих стоит ячейка Ордена Авроры",
    truth: false,
    requiresClueIds: ["clue_false1_aurora_flyer", "clue_false1_eye_symbol"],
    refutedByClueIds: ["clue_false1_same_press"],
    refutationResult:
      "Скол на литере «А» совпадает с афишами Мерроу. Листовки печатали не культисты — это подделка.",
    result:
      "Перевёрнутый глаз у порога ночлежки и свежие листовки о «Слушающем Пастыре» складываются в ясную картину: в Восточном районе действует ячейка Ордена Авроры, вербующая уставших рабочих и сводящая их с ума к восьмому часу. Нужно немедленно поднять Ночных ястребов на зачистку рынка.",
    setFlags: ["false_aurora_active"],
    setNpcAttitude: { npcId: "npc_nighthawk", attitude: "distracted_false_lead" },
  },
  {
    id: "ded_false_union_abduction",
    title: "Рабочих скрывает и использует профсоюз Дэниэла Мура",
    truth: false,
    requiresClueIds: ["clue_main_union_tools", "clue_main_night_escort"],
    refutedByClueIds: ["clue_main_moore_sheltered"],
    refutationResult:
      "Клара Роуэн жива и в ясном уме. Мур прятал беглецов, а не похищал их.",
    result:
      "Заводские жетоны пяти пропавших (включая № 114) спрятаны за сценой Фонда, а сторож видел, как люди Мура ночью уводили плачущих рабочих к реке, зажимая им рты. Профсоюз инсценировал похищения, чтобы сорвать открытие выставки и выбить двойные ставки у Мерроу.",
    setFlags: ["false_union_accused"],
    setNpcAttitude: { npcId: "npc_moore", attitude: "underground_hostile" },
  },
  {
    id: "ded_false_merrow_mastermind",
    title: "Сэр Осберт Мерроу — единоличный организатор опытов",
    truth: false,
    requiresClueIds: ["clue_main_forged_timesheets", "clue_main_acoustic_pipes"],
    refutedByClueIds: ["clue_main_crane_protocols", "clue_main_infirmary_transfers"],
    refutationResult:
      "Табели оплачены Мерроу, но график продувок и переводы в лечебницу вела Крейн. Он соучастник, не кукловод.",
    result:
      "Закрытая «Статья Б-4», оплата ночных смен из личного фонда О.М. и трубы, специально отлитые под шестую октаву, указывают на одного хозяина: сэр Осберт сам превратил собственный завод в акустический полигон, чтобы сломить волю рабочих перед выставкой. Его нужно брать под стражу немедленно.",
    setFlags: ["false_merrow_blamed"],
    setNpcAttitude: { npcId: "npc_merrow", attitude: "arrested_wrongly" },
    addCounters: [{ id: "cnt_launch_deadline", by: -2 }],
  },
  {
    id: "ded_false_weiss_guilty",
    title: "Тайные опыты на насосной устроил инженер Теодор Вайс",
    truth: false,
    requiresClueIds: ["clue_main_weiss_confession", "clue_main_copper_shavings"],
    refutedByClueIds: ["clue_main_weiss_ruler_code", "clue_main_hypnosis_trace"],
    refutationResult:
      "Признание ровное, как под диктовку. Линейка и след гипноза говорят другое: Вайс жертва.",
    result:
      "Детали сходятся без зазора: Вайс имел доступ к Первой насосной, вскрыл древнюю камеру, самовольно врезал сосуд в магистраль и подписал подробное признание в лечебнице Св. Иуды. Доктор Крейн лишь пыталась удержать бывшего ученика от самосуда. Дело следует передать инспектору Холт.",
    setFlags: ["false_weiss_blamed"],
    setNpcAttitude: { npcId: "npc_weiss", attitude: "arrested_hivemind" },
    moveNpcTo: { npcId: "npc_weiss", locationId: "upp_hivemind_shop" },
  },
  {
    id: "ded_false_choir_ally",
    title: "Голос в «Стеклянном хоре» — пленная жертва, просящая о помощи",
    truth: false,
    requiresClueIds: ["clue_main_choir_vision", "clue_side4_child_drawings"],
    refutedByClueIds: ["clue_main_fourth_warning"],
    refutationResult:
      "Плиты Четвёртой эпохи называют сосуд пожирателем, а не пленником. Голос вырезал это предупреждение из видений.",
    result:
      "И детские рисунки, и ясное видение из стекла говорят об одном: внутри медной оправы томится не чудовище, а пленённое сознание, которое разоблачило Крейн и само просит снять скобы, чтобы вернуть людям отнятые имена и наконец уснуть.",
    setFlags: ["false_choir_trusted"],
  },
  {
    id: "ded_false_intis_plot",
    title: "Интисская разведка саботирует выставку, убирая рабочих",
    truth: false,
    requiresClueIds: ["clue_side1_empty_tube", "clue_side1_delacroix_wine"],
    refutedByClueIds: ["clue_side1_briggs_note"],
    refutationResult:
      "Записка Бриггса объясняет кражу чертежа долгом за лекарство. Пропажа людей — другая история.",
    result:
      "«Виноторговец» Делакруа держит в портфеле кальки паровых клапанов и билет на завтрашний пакетбот, а на верстаке Бриггса найден взломанный тубус со следами интисского табака. Интисцы одновременно крадут патенты и выбивают сменных рабочих, чтобы сорвать триумф Лоэна.",
    setFlags: ["false_intis_blamed"],
    setNpcAttitude: { npcId: "npc_delacroix", attitude: "fled" },
  },
  {
    id: "ded_false_poison_plot",
    title: "Потеря памяти вызвана химическим отравлением из аптеки Бёрка",
    truth: false,
    requiresClueIds: ["clue_false2_solvent_bottle", "clue_main_medical_notes"],
    refutedByClueIds: ["clue_false2_burn_report"],
    refutationResult:
      "Ожог Тёрнера зажил, память была в норме. Растворитель не объясняет колыбельную.",
    result:
      "Выписка доктора Крейн об «аммиачных парах» и покупка двух галлонов едкого аммиачно-медного растворителя у Бёрка объясняют всё без мистики: в вентиляцию подливают промышленный яд, выжигающий память.",
    setFlags: ["false_poison_blamed"],
  },
  {
    id: "ded_false_coal_abduction",
    title: "Похищения перекинулись на доки Бэклундского моста",
    truth: false,
    requiresClueIds: ["clue_false3_missing_loaders", "clue_main_night_escort"],
    refutedByClueIds: ["clue_false3_coal_ledger"],
    refutationResult:
      "Грузчики разгружали левый уголь и отсыпались у Барнаби. Это контрабанда, не похищение.",
    result:
      "После рабочих Мерроу исчезли трое ночных грузчиков у моста — та же банда, что уводила людей к Тассоку, теперь прочёсывает причалы. Район нужно немедленно перекрыть кордоном.",
    setFlags: ["false_coal_panic"],
  },
];
