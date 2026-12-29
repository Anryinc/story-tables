/**
 * Progressive Case-tab hint packs for clear-air.
 * Used by TurnEngine via projectId hook — other scenarios unaffected.
 */
import type { ProgressHintStage, SecretObjective } from "@/lib/scenario/effects";

type Pack = Pick<SecretObjective, "progressHint" | "progressHints">;

const PACKS: Record<string, Pack> = {
  char_lily: {
    progressHint:
      "Держите в уме записку Вайса и линейку — кто-то рядом может знать, что с ним сделали.",
    progressHints: [
      {
        text: "В лечебнице и кабинете инженера ищите следы чужой воли — и не отдавайте чужим то, что держите у себя.",
        requiresVisitedAny: ["upp_clinic_lobby", "upp_clinic_ward", "fac_weiss_office", "fac_gates"],
      },
      {
        text: "Когда обвинение с Вайса спадёт, у сосуда ещё нужно закрепить свою линию — и довести дело до утра, а не до чужой сделки.",
        requiresAnyFlags: ["ded_weiss_innocent", "weiss_ruler_applied"],
        requiresFinaleOpen: true,
      },
    ],
  },
  char_arthur: {
    progressHint:
      "Нужна полоса с вашим именем и свобода от долговой удавки — ищите, кто держит расписку и что можно вынести на Доску.",
    progressHints: [
      {
        text: "Пайк, Мэри или люди с мандатом могут закрыть долг; на Доске ваш вывод должен звучать вашим голосом.",
        requiresVisitedAny: ["upp_moneylender", "east_newspaper", "riv_bridge_pub"],
      },
      {
        text: "Перед закрытием дела успейте закрепить правду для печати — иначе полосу похоронят.",
        requiresAnyFlags: ["arthur_debt_cleared", "ded_true_crane_mastermind", "ded_merrow_complicit_done"],
        requiresFinaleOpen: true,
      },
    ],
  },
  char_edith: {
    progressHint:
      "Мерроу должен ответить перед судом, а не уйти под чужую крышу. Следите, кого пытаются вывести из удара.",
    progressHints: [
      {
        text: "На банкете и у особняка есть шанс удержать сэра Осберта живым для участка — не отдавайте его короне.",
        requiresVisitedAny: ["exp_banquet", "upp_merrow_mansion", "exp_main_pavilion"],
      },
      {
        text: "Внизу у сосуда закрепите ордер и доведите дело до чистого утра — без сделки с тишиной и без сигнала чужим.",
        requiresAllFlags: ["merrow_saved"],
        requiresFinaleOpen: true,
      },
    ],
  },
  char_guy: {
    progressHint: "Клара и Мур — ваша кровь и район. Ищите, куда увели сменщиков и кто хочет сдать союз.",
    progressHints: [
      {
        text: "Убежище под трубами и слово в пользу Мура на Доске сдвигают дело — считайте живых.",
        requiresVisitedAny: ["und_sewer_entry", "und_workers_refuge", "east_union_hall", "riv_coal_wharf"],
      },
      {
        text: "У сосуда ещё можно подать пароль своим — пока сеть не запела.",
        requiresAnyFlags: ["ded_moore_cleared", "refuge_found", "clara_found"],
        requiresFinaleOpen: true,
      },
    ],
  },
  char_nora: {
    progressHint:
      "Письмо звало на Коббл-лейн — узнайте, кто писал, и берегите запретную находку при себе.",
    progressHints: [
      {
        text: "Дневник или осколок рядом с лечебницей и кабинетом — не отдавайте трофей чужим рукам.",
        requiresVisitedAny: ["upp_clinic_ward", "fac_weiss_office", "und_resonator_chamber"],
      },
      {
        text: "У сосуда можно закрепить, кого вы узнали, и удержать трофей до утра.",
        requiresFinaleOpen: true,
      },
    ],
  },
  char_victor: {
    progressHint:
      "Контракт с Гривом всё ещё в силе — либо доведите тихую передачу, либо порвите связь открыто.",
    progressHints: [
      {
        text: "Грив бывает у трактира и на выставке. Договор или разрыв — ваш выбор, пока сеть не закрылась.",
        requiresVisitedAny: ["riv_bridge_pub", "exp_main_pavilion", "exp_office"],
      },
      {
        text: "Если договор жив — у сосуда ещё можно поднять сигнал Короны. Если порвали — ищите честное утро.",
        requiresAnyFlags: ["mi9_deal_active", "victor_betrayed_mi9", "deal_struck"],
        requiresFinaleOpen: true,
      },
    ],
  },
  char_martin: {
    progressHint:
      "Сон звал к детским голосам. Сироты и Церковь ждут вашей руки — не отдавайте хор тишине и газетам.",
    progressHints: [
      {
        text: "В палате и у Ночных ястребов можно облегчить сирот; печать должна уйти Церкви, не в трубы.",
        requiresVisitedAny: ["upp_clinic_ward", "upp_clinic_lobby"],
      },
      {
        text: "У сосуда держите сторону печати и утра — сделка с тишиной предаст ваш обет.",
        requiresAnyFlags: ["side4_orphans_cured"],
        requiresFinaleOpen: true,
      },
    ],
  },
};

export function clearAirCaseHints(characterId: string): Pack | null {
  return PACKS[characterId] ?? null;
}

export type { ProgressHintStage };
