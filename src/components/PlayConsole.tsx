import { useEffect, useRef, useState } from "react";
import { LocationScene } from "@/components/LocationScene";
import { playerFacingClueTags } from "@/lib/clue-tags";
import { renderSimpleMarkdown } from "@/lib/simple-markdown";
import type { ActionIntent, SceneHotspot, TurnSnapshot } from "@/lib/turn-types";

const ONBOARD_STEPS: { title: string; body: string }[] = [
  {
    title: "Сцена",
    body: "Точки на картинке и список ниже — осмотр и разговор. Коснитесь фигуры или метки.",
  },
  {
    title: "Ход и раунды",
    body: "Переход и способность тратят ход. Осмотр и разговор обычно нет. Раунд закрывается, когда ход сдали все.",
  },
  { title: "Улики", body: "Вкладка «Улики» хранит найденное. Можно показать улику всем в локации." },
  {
    title: "Доска",
    body: "Откройте сессию на доске, нажмите «Выложить» для улик и «Предложить вывод», когда готовы.",
  },
  { title: "Вещи", body: "В инвентаре — использовать предмет или отдать тому, кто рядом." },
  { title: "Роли", body: "У каждого свой взгляд: воспоминания и подсказки могут отличаться." },
];

function onboardKey(projectId: string) {
  return `st-onboard:${projectId}`;
}

type Tab = "scene" | "memory" | "clues" | "board" | "map" | "power" | "bag" | "file";

const TABS: { id: Tab; label: string }[] = [
  { id: "scene", label: "Сцена" },
  { id: "file", label: "Дело" },
  { id: "clues", label: "Улики" },
  { id: "board", label: "Доска" },
  { id: "bag", label: "Вещи" },
  { id: "memory", label: "Память" },
  { id: "map", label: "Карта" },
  { id: "power", label: "Силы" },
];

function intentLabel(intent: ActionIntent, actions: { intent: ActionIntent; label: string }[]) {
  const hit = actions.find((a) => JSON.stringify(a.intent) === JSON.stringify(intent));
  if (hit) return hit.label;
  if (intent.type === "inspect") return "осмотр";
  if (intent.type === "talk") return "разговор";
  if (intent.type === "move") return "переход";
  if (intent.type === "ability") return "способность";
  if (intent.type === "give") return "передача";
  if (intent.type === "use_item") return "предмет";
  if (intent.type === "bandage") return "перевязка";
  if (intent.type === "finale_vote") return "голос финала";
  if (intent.type === "encounter") return "встреча";
  if (intent.type === "wait") return "ожидание";
  return "ход";
}

export function PlayConsole({
  room,
  onIntent,
  onInspect,
  onTalk,
  onShare,
  onClear,
  onBoard,
  onPresence,
  dock = false,
}: {
  room: TurnSnapshot;
  onIntent: (intent: ActionIntent) => void;
  onInspect: (inspectId: string) => void;
  onTalk: (npcId: string, optionId: string) => void;
  onShare: (memoryId: string, to: string) => void;
  onClear: () => void;
  /** Free board actions (do not consume the round). */
  onBoard?: (
    action:
      | { type: "board_open" }
      | { type: "board_join" }
      | { type: "board_place"; clueId: string }
      | { type: "board_conclude"; deductionId: string },
  ) => void;
  /** Entity presence pin (optional until engine wires encounter from scene). */
  onPresence?: (presenceId: string) => void;
  /** Phone page: tabs sit under the scrolling pane. Desktop table: tabs stay in the page flow. */
  dock?: boolean;
}) {
  const [tab, setTab] = useState<Tab>("scene");
  const [npc, setNpc] = useState<SceneHotspot | null>(null);
  const [chat, setChat] = useState<{ from: "npc" | "me"; text: string }[]>([]);
  const [awaiting, setAwaiting] = useState(false);
  const seenResult = useRef<string | null>(null);
  const [shareId, setShareId] = useState<string | null>(null);
  const [aim, setAim] = useState<string | null>(null);
  const [giveId, setGiveId] = useState<string | null>(null);
  const [useItemId, setUseItemId] = useState<string | null>(null);
  const [clueQuery, setClueQuery] = useState("");
  const [clueTag, setClueTag] = useState<string | "all">("all");
  const [person, setPerson] = useState<(typeof room.company)[number] | null>(null);
  const [onboardStep, setOnboardStep] = useState<number | null>(null);
  const onboardDone = useRef(false);

  useEffect(() => {
    if (room.status !== "playing") return;
    if (onboardDone.current) return;
    try {
      if (localStorage.getItem(onboardKey(room.projectId))) {
        onboardDone.current = true;
        return;
      }
    } catch {
      /* private mode — still show once via ref */
    }
    // Wait until start briefing / encounter popups are dismissed so the tour is readable.
    if ((room.myPopups?.length ?? 0) > 0) return;
    setOnboardStep((prev) => (prev === null ? 0 : prev));
  }, [room.status, room.projectId, room.myPopups?.length]);

  useEffect(() => {
    if (room.status === "ended" || room.ending) {
      setNpc(null);
      setPerson(null);
      setChat([]);
      setAwaiting(false);
      setShareId(null);
      setAim(null);
      setGiveId(null);
      setUseItemId(null);
    }
  }, [room.status, room.ending]);

  const finishOnboard = () => {
    onboardDone.current = true;
    try {
      localStorage.setItem(onboardKey(room.projectId), "1");
    } catch {
      /* ignore */
    }
    setOnboardStep(null);
  };
  const me = room.characterOptions.find((c) => c.id === room.myCharacterId);
  const moves = room.availableActions.filter(
    (a) => a.intent.type === "move" || a.intent.type === "wait",
  );
  const powers = room.availableActions.filter((a) => a.intent.type === "ability");
  const bandage = room.availableActions.find((a) => a.intent.type === "bandage");

  const travel = moves.filter((a) => a.intent.type === "move");
  const hold = moves.find((a) => a.intent.type === "wait");

  const liveNpc = npc
    ? room.myScene.find((p) => p.id === npc.id && p.kind === "npc") ?? npc
    : null;

  useEffect(() => {
    if (!liveNpc) return;
    if (!awaiting) return;
    const reply = room.lastResult;
    if (!reply || reply === seenResult.current) return;
    seenResult.current = reply;
    setChat((prev) => [...prev, { from: "npc", text: reply }]);
    setAwaiting(false);
  }, [room.lastResult, awaiting, liveNpc]);

  const openNpc = (pin: SceneHotspot) => {
    setNpc(pin);
    setChat([{ from: "npc", text: pin.intro || "Молчит и ждёт." }]);
    setAwaiting(false);
    seenResult.current = room.lastResult;
  };

  const activateScenePin = (pin: SceneHotspot) => {
    if (pin.presenceId) {
      onPresence?.(pin.presenceId);
      if (
        room.pendingEncounter?.presenceId === pin.presenceId &&
        !room.myIntent
      ) {
        return;
      }
    }
    if (pin.kind === "npc") openNpc(pin);
    else if (pin.inspectId) {
      if (pin.contested) {
        const ok = window.confirm(
          `«${pin.label}» — общая вещь: кто заберёт первым, у остальных она исчезнет. Забрать сейчас?`,
        );
        if (!ok) return;
      }
      onInspect(pin.inspectId);
    }
  };

  const earlyRound = room.round <= 2;

  return (
    <div
      style={{
        maxWidth: dock ? 440 : "100%",
        margin: dock ? "0 auto" : undefined,
        display: "flex",
        flexDirection: "column",
        height: dock ? "100dvh" : undefined,
        minHeight: dock ? 0 : undefined,
      }}
    >
      <div
        style={{
          flex: dock ? "1 1 auto" : undefined,
          overflow: dock ? "auto" : "visible",
          padding: dock ? "12px 16px 16px" : "0 0 12px",
        }}
      >
      {room.ending ? (
        <article
          className="card"
          style={{
            marginBottom: 12,
            borderColor: "var(--brass)",
            background: "linear-gradient(160deg, #2a2218, #14110e)",
          }}
        >
          <p className="brass" style={{ fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", margin: 0 }}>
            Финал
          </p>
          <h1 className="font-display" style={{ color: "var(--paper)", fontSize: 28, margin: "6px 0" }}>
            {room.ending.title}
          </h1>
          <p className="muted" style={{ fontSize: 15, lineHeight: 1.5 }}>{room.ending.body}</p>
          {room.ending.betrayal ? (
            <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid var(--line)" }}>
              <p className="brass" style={{ fontSize: 11, margin: 0 }}>Кто сорвал план</p>
              <p style={{ margin: "4px 0 0", color: "var(--paper)" }}>
                {room.ending.betrayal.name}
                <span className="muted"> · {room.ending.betrayal.role}</span>
              </p>
              <p className="muted" style={{ fontSize: 14, margin: "4px 0 0" }}>
                {room.ending.betrayal.summary}
              </p>
            </div>
          ) : null}
          {room.ending.personal ? (
            <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid var(--line)" }}>
              <p className="brass" style={{ fontSize: 11, margin: 0 }}>Личный исход</p>
              <h2 style={{ color: "var(--paper)", fontSize: 18, margin: "4px 0" }}>{room.ending.personal.title}</h2>
              <p className="muted" style={{ fontSize: 14 }}>{room.ending.personal.body}</p>
            </div>
          ) : null}
        </article>
      ) : null}

      {room.finaleProposal && room.status !== "ended" && !room.ending ? (
        <article
          className="card"
          style={{ marginBottom: 12, borderColor: "var(--brass)", background: "linear-gradient(160deg, #2a2218, #14110e)" }}
        >
          <p className="brass" style={{ fontSize: 11, margin: 0 }}>Групповой финал</p>
          <h2 style={{ color: "var(--paper)", fontSize: 18, margin: "4px 0" }}>{room.finaleProposal.label}</h2>
          <p className="muted" style={{ fontSize: 14 }}>{room.finaleProposal.consequence}</p>
          <p className="muted" style={{ fontSize: 13, marginTop: 8, lineHeight: 1.45 }}>
            {room.finaleProposal.ruleText}
          </p>
          <p className="faint" style={{ fontSize: 12, marginTop: 6 }}>
            На месте ({room.finaleProposal.presentNames.length}):{" "}
            {room.finaleProposal.presentNames.join(", ") || "—"}
            {" · "}
            нужно {room.finaleProposal.ayesNeeded} «за» · сейчас{" "}
            {room.finaleProposal.ayesCount} за / {room.finaleProposal.naysCount} против
            {room.finaleProposal.betrayCount ? ` / ${room.finaleProposal.betrayCount} отказ` : ""}
            {" · "}
            раундов на голос: {room.finaleProposal.roundsLeft}
          </p>
          <p className="faint" style={{ fontSize: 12 }}>
            {room.finaleProposal.timeoutRule}
          </p>
          <p className="faint" style={{ fontSize: 12, marginTop: 4 }}>
            Предложил {room.finaleProposal.proposedByName} · {room.finaleProposal.locationName}
          </p>
          <p className="faint" style={{ fontSize: 12 }}>
            Голоса:{" "}
            {room.finaleProposal.votes
              .map((v) => {
                const mark = v.vote === "aye" ? "за" : v.vote === "nay" ? "против" : v.vote === "betray" ? "отказ" : "—";
                return `${v.name}${v.here ? "" : " (не здесь)"}: ${mark}`;
              })
              .join(" · ")}
          </p>
          {room.finaleProposal.canVote ? (
            <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ height: "auto", padding: 12 }}
                onClick={() => onIntent({ type: "finale_vote", vote: "aye" })}
              >
                {room.finaleProposal.presentNames.length <= 1
                  ? "Подтвердить за группу"
                  : "Голос · за"}
              </button>
              <button
                type="button"
                className="btn"
                style={{ height: "auto", padding: 12 }}
                onClick={() => onIntent({ type: "finale_vote", vote: "nay" })}
              >
                Голос · против (блокирует)
              </button>
              <button
                type="button"
                className="btn"
                style={{ height: "auto", padding: 12 }}
                onClick={() => onIntent({ type: "finale_vote", vote: "betray" })}
              >
                Предать / сорвать план
              </button>
            </div>
          ) : (
            <p className="muted" style={{ fontSize: 13, marginTop: 8 }}>
              Вас нет на месте решения — успейте подойти в «{room.finaleProposal.locationName}», пока идёт голосование.
            </p>
          )}
        </article>
      ) : null}

      {room.pendingEncounter && !room.myIntent && room.status !== "ended" && !room.ending && !room.finaleProposal ? (
        <article className="card" style={{ marginBottom: 12, borderColor: /финал|попытка/i.test(room.pendingEncounter.choices.map((c) => c.label).join(" ")) ? "var(--brass)" : undefined }}>
          <p className="brass" style={{ fontSize: 11, margin: 0 }}>
            {room.pendingEncounter.choices.some((c) => /финал|попытка/i.test(c.label)) ? "Встреча · выбор финала" : "Встреча"}
          </p>
          <h2 style={{ color: "var(--paper)", fontSize: 18, margin: "4px 0" }}>{room.pendingEncounter.title}</h2>
          <p className="muted" style={{ fontSize: 14 }}>{room.pendingEncounter.body}</p>
          <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
            {room.pendingEncounter.choices.map((c) => (
              <button
                key={c.id}
                type="button"
                className={/финал/i.test(c.label) ? "btn btn-primary" : "btn"}
                style={{
                  height: "auto",
                  padding: 12,
                  textAlign: "left",
                  opacity: c.locked ? 0.55 : 1,
                }}
                disabled={Boolean(c.locked)}
                title={c.lockHint || c.availabilityHint || undefined}
                onClick={() =>
                  onIntent({
                    type: "encounter",
                    presenceId: room.pendingEncounter!.presenceId,
                    choiceId: c.id,
                  })
                }
              >
                <span style={{ display: "block" }}>{c.label}</span>
                {c.locked && c.lockHint ? (
                  <span className="faint" style={{ display: "block", fontSize: 11, marginTop: 4 }}>
                    {c.lockHint}
                  </span>
                ) : c.availabilityHint ? (
                  <span className="faint" style={{ display: "block", fontSize: 11, marginTop: 4 }}>
                    {c.availabilityHint}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        </article>
      ) : null}

      {room.status === "playing" && (room.waitingPlayers?.length ?? 0) > 0 ? (
        <p className="faint" style={{ fontSize: 12, marginBottom: 8, lineHeight: 1.4 }}>
          Ждём ход:{" "}
          {room.waitingPlayers!
            .map((p) => (p.locationName ? `${p.name} (${p.locationName})` : p.name))
            .join(" · ")}
        </p>
      ) : null}

      {room.eliminated ? (
        <p className="muted" style={{ fontSize: 13, marginBottom: 8 }}>
          Вы выбыли и больше не сдаёте ход.
        </p>
      ) : null}

      {!dock && room.status === "playing" ? (
        <p className="faint" style={{ fontSize: 11, marginBottom: 10, lineHeight: 1.35 }}>
          Подсказка: восемь вкладок внизу — сцена, улики, доска и личное дело. На телефоне листайте панель вбок.
        </p>
      ) : null}

      {tab === "scene" ? (
        <>
          <p className="brass" style={{ fontSize: 10, letterSpacing: "0.18em", textTransform: "uppercase" }}>
            Раунд {room.round} · ходы {room.intentsReady}/{room.intentsNeeded}
            {room.status === "ended" ? " · конец" : ""}
          </p>
          {room.company.length > 0 ? (
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 6, marginBottom: 8 }}>
              {room.company.map((p) => (
                <button
                  key={p.clientId}
                  type="button"
                  title={p.name}
                  onClick={() => setPerson(p)}
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: "50%",
                    padding: 0,
                    overflow: "hidden",
                    border: "1px solid var(--brass)",
                    background: "#1a1814",
                  }}
                >
                  {p.portraitUrl ? (
                    <img src={p.portraitUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  ) : (
                    <span style={{ fontSize: 12, color: "var(--paper)" }}>{p.name.slice(0, 1)}</span>
                  )}
                </button>
              ))}
            </div>
          ) : null}
          <LocationScene
            image={room.myLocationImage}
            title={room.myLocationName}
            hotspots={room.myScene}
            onInspect={onInspect}
            onTalk={openNpc}
            onPresence={onPresence}
            showLabels
            labelMode="people"
            emphasize={earlyRound}
          />
          {earlyRound ? (
            <p className="faint" style={{ fontSize: 12, marginTop: 8, lineHeight: 1.4 }}>
              Коснитесь фигур и меток на картинке или выберите их в списке ниже, чтобы осмотреть или заговорить.
            </p>
          ) : null}
          {room.myScene.length > 0 ? (
            <>
              <h2 style={{ fontSize: 13, color: "var(--brass)", marginTop: 12, marginBottom: 6 }}>
                В этой сцене
              </h2>
              <div style={{ display: "grid", gap: 6 }}>
                {room.myScene.map((pin) => {
                  const action =
                    pin.kind === "npc"
                      ? "Разговор"
                      : pin.presenceId
                        ? "Встреча"
                        : pin.contested
                          ? "Осмотр · могут забрать раньше"
                          : "Осмотр";
                  return (
                    <button
                      key={pin.id}
                      type="button"
                      className="btn"
                      style={{ height: "auto", padding: 10, textAlign: "left", fontSize: 13 }}
                      onClick={() => activateScenePin(pin)}
                    >
                      <span style={{ color: "var(--paper)" }}>{pin.label}</span>
                      <span className="faint" style={{ fontSize: 11, marginLeft: 8 }}>
                        · {action}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : null}
          {room.myLocationDescription ? (
            <p className="muted" style={{ fontSize: 14, lineHeight: 1.45 }}>
              {room.myLocationDescription}
            </p>
          ) : null}
          <p className="faint" style={{ fontSize: 12 }}>
            {room.hereWith.length ? `Здесь же: ${room.hereWith.join(", ")}` : "Вы одни в локации"}
          </p>
          <p className="faint" style={{ fontSize: 12 }}>
            Переход и способность тратят ход; осмотр и разговор обычно нет. Раунд закрывается, когда ход сдали все.
          </p>
          <h2 style={{ fontSize: 13, color: "var(--brass)", marginTop: 16 }}>Куда идти</h2>
          {room.status === "ended" || room.ending ? (
            <p className="muted" style={{ fontSize: 13 }}>Дело закрыто — примите финал во всплывающем окне.</p>
          ) : room.myIntent ? (
            <div style={{ display: "grid", gap: 8 }}>
              <p className="muted" style={{ fontSize: 13, margin: 0 }}>
                Ход сдан: {intentLabel(room.myIntent, room.availableActions)}
              </p>
              <button type="button" className="btn" onClick={onClear}>
                Отменить ход
              </button>
            </div>
          ) : (
            <div style={{ display: "grid", gap: 8 }}>
              {bandage ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ height: "auto", padding: 12, textAlign: "left" }}
                  onClick={() => onIntent(bandage.intent)}
                >
                  {bandage.label}
                  {bandage.detail ? (
                    <span className="faint" style={{ display: "block", fontSize: 11, marginTop: 4 }}>
                      {bandage.detail}
                    </span>
                  ) : null}
                </button>
              ) : null}
              {travel.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className="btn"
                  style={{ height: "auto", padding: 12, textAlign: "left" }}
                  onClick={() => onIntent(a.intent)}
                >
                  {a.label}
                </button>
              ))}
              <hr
                style={{
                  border: "none",
                  borderTop: "1px solid var(--line)",
                  margin: "8px 0",
                }}
              />
              {hold ? (
                <button
                  type="button"
                  className="btn"
                  style={{ height: "auto", padding: 12, textAlign: "left" }}
                  onClick={() => onIntent(hold.intent)}
                >
                  {hold.label}
                </button>
              ) : null}
            </div>
          )}
        </>
      ) : null}

      {tab === "memory" ? (
        <>
          <h1 className="font-display" style={{ color: "var(--paper)" }}>
            Воспоминания
          </h1>
          {room.myMemories.length === 0 ? (
            <p className="muted">Пока пусто. Осмотр на сцене откроет окно, а текст останется здесь.</p>
          ) : (
            room.myMemories.map((m) => (
              <article key={m.id} className="card" style={{ marginBottom: 10 }}>
                <p className="faint" style={{ fontSize: 11, margin: 0 }}>
                  Ход {m.round}
                  {m.source ? ` · ${m.source}` : ""}
                </p>
                <h2 style={{ color: "var(--paper)", fontSize: 16, margin: "4px 0" }}>{m.title}</h2>
                {m.imageUrl ? (
                  <img
                    src={m.imageUrl}
                    alt=""
                    style={{ width: "100%", maxHeight: 160, objectFit: "cover", borderRadius: 10 }}
                  />
                ) : null}
                <p className="muted" style={{ fontSize: 14 }}>{m.body}</p>
                <button
                  type="button"
                  className="btn"
                  style={{ height: 32, fontSize: 12 }}
                  onClick={() => setShareId(shareId === m.id ? null : m.id)}
                >
                  Поделиться
                </button>
                {shareId === m.id ? (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                    <button
                      type="button"
                      className="btn"
                      style={{ height: 32, fontSize: 12 }}
                      disabled={!room.company.length}
                      onClick={() => onShare(m.id, "location")}
                    >
                      Всем здесь
                    </button>
                    {room.company.map((p) => (
                      <button
                        key={p.clientId}
                        type="button"
                        className="btn"
                        style={{ height: 32, fontSize: 12 }}
                        onClick={() => onShare(m.id, p.clientId)}
                      >
                        {p.name}
                      </button>
                    ))}
                    {!room.company.length ? (
                      <span className="faint" style={{ fontSize: 12 }}>
                        Рядом никого.
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </article>
            ))
          )}
        </>
      ) : null}

      {tab === "clues" ? (
        <>
          <h1 className="font-display" style={{ color: "var(--paper)" }}>
            Улики
          </h1>
          {(() => {
            const tags = Array.from(
              new Set(room.myClues.flatMap((c) => playerFacingClueTags(c.tags))),
            ).sort((a, b) => a.localeCompare(b, "ru"));
            const filtered = room.myClues.filter((c) => {
              if (clueTag !== "all" && !playerFacingClueTags(c.tags).includes(clueTag)) return false;
              if (!clueQuery.trim()) return true;
              const q = clueQuery.trim().toLowerCase();
              return (
                c.title.toLowerCase().includes(q) ||
                c.body.toLowerCase().includes(q) ||
                c.source.toLowerCase().includes(q)
              );
            });
            const groups = new Map<string, typeof filtered>();
            for (const c of filtered) {
              const labels = playerFacingClueTags(c.tags);
              const key = labels[0] ?? "Прочее";
              const list = groups.get(key) ?? [];
              list.push(c);
              groups.set(key, list);
            }
            return (
              <>
                <input
                  type="search"
                  placeholder="Поиск…"
                  value={clueQuery}
                  onChange={(e) => setClueQuery(e.target.value)}
                  style={{
                    width: "100%",
                    height: 36,
                    borderRadius: 10,
                    border: "1px solid var(--line)",
                    background: "#14110e",
                    color: "var(--paper)",
                    padding: "0 12px",
                    marginBottom: 8,
                  }}
                />
                {tags.length ? (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
                    <button
                      type="button"
                      className="btn"
                      style={{ height: 28, fontSize: 11 }}
                      onClick={() => setClueTag("all")}
                    >
                      Все
                    </button>
                    {tags.map((t) => (
                      <button
                        key={t}
                        type="button"
                        className="btn"
                        style={{
                          height: 28,
                          fontSize: 11,
                          borderColor: clueTag === t ? "var(--brass)" : undefined,
                        }}
                        onClick={() => setClueTag(t)}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                ) : null}
                {filtered.length === 0 ? (
                  <p className="muted">Улик пока нет.</p>
                ) : (
                  [...groups.entries()].map(([group, list]) => (
                    <section key={group} style={{ marginBottom: 14 }}>
                      <h2 style={{ fontSize: 13, color: "var(--brass)", margin: "0 0 8px" }}>{group}</h2>
                      {list.map((c) => (
                        <article key={c.id} className="card" style={{ marginBottom: 8 }}>
                          <h3 style={{ color: "var(--paper)", fontSize: 16, margin: "0 0 4px" }}>{c.title}</h3>
                          <p className="faint" style={{ fontSize: 11, margin: 0 }}>{c.source}</p>
                          <p className="muted" style={{ fontSize: 14 }}>{renderSimpleMarkdown(c.body)}</p>
                          <button
                            type="button"
                            className="btn"
                            style={{ height: 32, fontSize: 12 }}
                            onClick={() => onIntent({ type: "share", clueId: c.id })}
                            disabled={Boolean(room.myIntent) || room.eliminated}
                          >
                            Показать здесь
                          </button>
                        </article>
                      ))}
                    </section>
                  ))
                )}
              </>
            );
          })()}
        </>
      ) : null}

      {tab === "board" ? (
        <>
          <h1 className="font-display" style={{ color: "var(--paper)" }}>
            Доска улик
          </h1>
          {(() => {
            const board = room.deductionBoard;
            if (!board) {
              return (
                <p className="muted">
                  Совместная доска доступна в локации, где есть другие игроки или активная сессия.
                </p>
              );
            }
            type BoardAction =
              | { type: "board_open" }
              | { type: "board_join" }
              | { type: "board_place"; clueId: string }
              | { type: "board_conclude"; deductionId: string };
            const act = (a: BoardAction) => {
              if (onBoard) onBoard(a);
              else onIntent(a);
            };
            return (
              <>
                <p className="faint" style={{ fontSize: 12 }}>
                  {board.locationName}
                  {board.active ? " · сессия открыта" : " · сессии нет"}
                  {board.isParticipant ? " · вы участвуете" : ""}
                </p>
                {!board.active ? (
                  <button type="button" className="btn btn-primary" style={{ marginBottom: 12 }} onClick={() => act({ type: "board_open" })}>
                    Открыть доску здесь
                  </button>
                ) : !board.isParticipant ? (
                  <button type="button" className="btn btn-primary" style={{ marginBottom: 12 }} onClick={() => act({ type: "board_join" })}>
                    Присоединиться
                  </button>
                ) : null}
                {!board.active || board.boardClues.length === 0 ? (
                  <p className="muted" style={{ fontSize: 13, lineHeight: 1.45, marginBottom: 12 }}>
                    Откройте сессию доски в этой локации. Выложите улики кнопкой «Выложить». Когда улик достаточно, нажмите «Предложить вывод» у нужной гипотезы.
                  </p>
                ) : null}
                {board.participantNames.length ? (
                  <p className="muted" style={{ fontSize: 13 }}>
                    Участники: {board.participantNames.join(", ")}
                  </p>
                ) : null}

                <h2 style={{ fontSize: 13, color: "var(--brass)" }}>Мои улики на стол</h2>
                {board.myCluesToPlace.length === 0 ? (
                  <p className="muted" style={{ fontSize: 13 }}>Нечего выкладывать — или всё уже на доске.</p>
                ) : (
                  board.myCluesToPlace.map((c) => (
                    <article key={c.id} className="card" style={{ marginBottom: 8 }}>
                      <h3 style={{ color: "var(--paper)", fontSize: 15, margin: 0 }}>{c.title}</h3>
                      <p className="muted" style={{ fontSize: 13 }}>{c.body}</p>
                      <button
                        type="button"
                        className="btn"
                        style={{ height: 32, fontSize: 12 }}
                        disabled={!board.active || !board.isParticipant || room.eliminated}
                        onClick={() => act({ type: "board_place", clueId: c.id })}
                      >
                        Выложить
                      </button>
                    </article>
                  ))
                )}

                <h2 style={{ fontSize: 13, color: "var(--brass)" }}>На доске</h2>
                {board.boardClues.length === 0 ? (
                  <p className="muted" style={{ fontSize: 13 }}>Пока пусто.</p>
                ) : (
                  board.boardClues.map((c) => (
                    <article key={`${c.clueId}:${c.placedByClientId}`} className="card" style={{ marginBottom: 8 }}>
                      <p className="faint" style={{ fontSize: 11, margin: 0 }}>
                        {c.placedByName} · ход {c.round}
                      </p>
                      <h3 style={{ color: "var(--paper)", fontSize: 15, margin: "4px 0" }}>{c.title}</h3>
                      <p className="muted" style={{ fontSize: 13 }}>{renderSimpleMarkdown(c.body)}</p>
                    </article>
                  ))
                )}

                <h2 style={{ fontSize: 13, color: "var(--brass)" }}>Выводы</h2>
                {board.deductions.length === 0 ? (
                  <p className="muted" style={{ fontSize: 13 }}>Для этой комнаты выводов нет.</p>
                ) : (
                  board.deductions.map((d) => (
                    <article
                      key={d.id}
                      className="card"
                      style={{
                        marginBottom: 8,
                        opacity: d.revealed === false ? 0.72 : 1,
                      }}
                    >
                      <h3 style={{ color: "var(--paper)", fontSize: 15, margin: 0 }}>{d.title}</h3>
                      <p className="faint" style={{ fontSize: 11 }}>
                        {d.revealed === false
                          ? "Скрыто, пока нет связанной улики у вас или на доске"
                          : d.presented
                            ? `Уже названо${d.presentedByName ? `: ${d.presentedByName}` : ""}`
                            : d.available
                              ? d.refuted
                                ? "Есть опровергающие улики на доске — вывод всё ещё можно предложить"
                                : "Можно предложить"
                              : d.refuted
                                ? "Опровергнуто уликами на доске"
                                : "Не хватает улик или условий"}
                      </p>
                      {d.revealed !== false && !d.presented && !d.available && d.progress ? (
                        <p className="muted" style={{ fontSize: 12, margin: "4px 0 0" }}>
                          улик: {d.progress.have} из {d.progress.need}
                        </p>
                      ) : null}
                      {d.revealed !== false && !d.presented && !d.available && d.progressHint ? (
                        <p className="faint" style={{ fontSize: 12, margin: "4px 0 0" }}>
                          {d.progressHint}
                        </p>
                      ) : null}
                      {!d.presented && d.available && board.isParticipant && !room.eliminated ? (
                        <button
                          type="button"
                          className="btn"
                          style={{ height: 32, fontSize: 12, marginTop: 6 }}
                          onClick={() => act({ type: "board_conclude", deductionId: d.id })}
                        >
                          Предложить вывод
                        </button>
                      ) : null}
                    </article>
                  ))
                )}

                <h2 style={{ fontSize: 13, color: "var(--brass)" }}>Журнал доски</h2>
                {board.log.length === 0 ? (
                  <p className="muted" style={{ fontSize: 13 }}>Пока тихо.</p>
                ) : (
                  board.log.map((l) => (
                    <p key={l.id} className="faint" style={{ fontSize: 12, margin: "0 0 6px" }}>
                      Ход {l.round}: {l.text}
                    </p>
                  ))
                )}
              </>
            );
          })()}
        </>
      ) : null}

      {tab === "map" ? (
        <>
          <h1 className="font-display" style={{ color: "var(--paper)" }}>
            Карта
          </h1>
          {(() => {
            const places = room.locationMap ?? [];
            const districts = Array.from(
              new Set(places.map((p) => p.district || "без района")),
            );
            if (!places.length) {
              return <p className="muted">Карта появится после старта дела.</p>;
            }
            return districts.map((d) => (
              <section key={d} style={{ marginBottom: 14 }}>
                <h2 style={{ fontSize: 13, color: "var(--brass)", margin: "0 0 8px" }}>{d}</h2>
                <div style={{ display: "grid", gap: 6 }}>
                  {places
                    .filter((p) => (p.district || "без района") === d)
                    .map((p) => (
                      <div
                        key={p.id}
                        className="card"
                        style={{
                          padding: 10,
                          borderColor: p.current ? "var(--brass)" : undefined,
                          opacity: p.locked ? 0.55 : 1,
                        }}
                      >
                        <div style={{ color: "var(--paper)" }}>
                          {p.name}
                          {p.current ? <span className="brass"> · вы здесь</span> : null}
                          {p.visited && !p.current ? <span className="faint"> · были</span> : null}
                          {p.locked ? <span className="faint"> · закрыто</span> : null}
                          {!p.locked && !p.current && !p.routeHint ? (
                            <span className="faint"> · рядом / открыто</span>
                          ) : null}
                        </div>
                        {!p.locked && p.routeHint ? (
                          <p
                            className="faint"
                            style={{
                              fontSize: 12,
                              margin: "4px 0 0",
                              lineHeight: 1.4,
                              whiteSpace: "normal",
                              overflowWrap: "anywhere",
                              wordBreak: "break-word",
                            }}
                          >
                            {p.routeHint}
                          </p>
                        ) : null}
                      </div>
                    ))}
                </div>
              </section>
            ));
          })()}
        </>
      ) : null}

      {tab === "power" ? (
        <>
          <h1 className="font-display" style={{ color: "var(--paper)" }}>
            Способности
          </h1>
          {(me?.abilities ?? []).some((a) => a.kind === "passive") ? (
            <p className="faint" style={{ fontSize: 12 }}>
              Пассивные работают сами: {me?.abilities.filter((a) => a.kind === "passive").map((a) => a.name).join(", ")}.
            </p>
          ) : null}
          {(me?.abilities ?? []).some((a) => a.kind === "reaction") ? (
            <p className="faint" style={{ fontSize: 12 }}>
              Реакции отзываются на чужое действие: {me?.abilities.filter((a) => a.kind === "reaction").map((a) => a.name).join(", ")}.
            </p>
          ) : null}
          {powers.length === 0 ? (
            <p className="muted">Нет доступных сил. Пустая роль или кулдаун.</p>
          ) : room.myIntent ? (
            <div style={{ display: "grid", gap: 8 }}>
              <p className="muted" style={{ fontSize: 13, margin: 0 }}>
                Ход сдан: {intentLabel(room.myIntent, room.availableActions)}
              </p>
              <button type="button" className="btn" onClick={onClear}>
                Отменить ход
              </button>
            </div>
          ) : (
            powers.map((a) => {
              const aiming = aim === a.id;
              const people = a.needsTarget === "person" || a.needsTarget === "any" ? room.company : [];
              const sparks = a.needsTarget === "spark" || a.needsTarget === "any"
                ? room.myScene.filter((p) => p.kind !== "npc")
                : [];
              const places = a.needsTarget === "location" ? room.travelTo ?? [] : [];
              return (
                <div key={a.id} className="card" style={{ marginBottom: 8, padding: 10 }}>
                  <div style={{ color: "var(--paper)" }}>{a.label}</div>
                  {a.cooldownLeft ? (
                    <div className="brass" style={{ fontSize: 12 }}>Ещё {a.cooldownLeft} {a.cooldownLeft % 10 === 1 && a.cooldownLeft % 100 !== 11 ? "ход" : a.cooldownLeft % 10 >= 2 && a.cooldownLeft % 10 <= 4 && (a.cooldownLeft % 100 < 12 || a.cooldownLeft % 100 > 14) ? "хода" : "ходов"}</div>
                  ) : null}
                  {a.detail ? <div className="faint" style={{ fontSize: 12 }}>{a.detail}</div> : null}
                  {a.needsTarget && !a.cooldownLeft ? (
                    aiming ? (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                        {people.map((p) => (
                          <button
                            key={p.clientId}
                            type="button"
                            className="btn"
                            style={{ height: 30, fontSize: 12 }}
                            onClick={() => onIntent({ ...a.intent, targetId: p.clientId, targetLabel: p.name } as typeof a.intent)}
                          >
                            {p.name}
                          </button>
                        ))}
                        {sparks.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            className="btn"
                            style={{ height: 30, fontSize: 12 }}
                            onClick={() => onIntent({ ...a.intent, targetId: p.inspectId || p.id, targetLabel: p.label } as typeof a.intent)}
                          >
                            {p.label}
                          </button>
                        ))}
                        {places.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            className="btn"
                            style={{ height: 30, fontSize: 12 }}
                            onClick={() => onIntent({ ...a.intent, targetId: p.id, targetLabel: p.name } as typeof a.intent)}
                          >
                            {p.name}
                          </button>
                        ))}
                        {people.length + sparks.length + places.length === 0 ? (
                          <span className="faint" style={{ fontSize: 12 }}>Рядом не на что нацелиться.</span>
                        ) : null}
                        <button type="button" className="btn" style={{ height: 30, fontSize: 12 }} onClick={() => setAim(null)}>
                          Отмена
                        </button>
                      </div>
                    ) : (
                      <button type="button" className="btn" style={{ marginTop: 8, height: 32 }} onClick={() => setAim(a.id)}>
                        Выбрать цель
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      className="btn"
                      style={{ marginTop: 8, height: 32 }}
                      disabled={Boolean(a.cooldownLeft)}
                      onClick={() => onIntent(a.intent)}
                    >
                      {a.cooldownLeft ? "Остывает" : "Применить"}
                    </button>
                  )}
                </div>
              );
            })
          )}
        </>
      ) : null}

      {tab === "bag" ? (
        <>
          <h1 className="font-display" style={{ color: "var(--paper)" }}>
            Инвентарь
          </h1>
          {room.myItems.length === 0 ? (
            <p className="muted">Карманы пусты. Вещь, которую забирает один, пропадает у остальных.</p>
          ) : (
            room.myItems.map((item) => (
              <article key={item.id} className="card" style={{ marginBottom: 10 }}>
                {item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt=""
                    style={{ width: "100%", maxHeight: 160, objectFit: "cover", borderRadius: 10 }}
                  />
                ) : null}
                <h2 style={{ color: "var(--paper)", fontSize: 16, margin: "6px 0" }}>{item.title}</h2>
                <p className="muted" style={{ fontSize: 14 }}>{item.body || "—"}</p>
                {item.inspectText &&
                item.inspectText.trim() !== (item.body ?? "").trim() ? (
                  <p className="faint" style={{ fontSize: 13 }}>{item.inspectText}</p>
                ) : null}
                {item.abilityId ? <p className="brass" style={{ fontSize: 11 }}>Несёт способность</p> : null}
                {item.consumable ? <p className="faint" style={{ fontSize: 11 }}>Расходуемый</p> : null}
                {(item.useOn?.length ?? 0) > 0 && !room.myIntent && !room.eliminated ? (
                  useItemId === item.id ? (
                    <div style={{ display: "grid", gap: 6, marginTop: 6 }}>
                      {room.availableActions
                        .filter(
                          (a) =>
                            a.intent.type === "use_item" &&
                            a.intent.itemId === item.id,
                        )
                        .map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            className="btn"
                            style={{ height: "auto", padding: 10, textAlign: "left", fontSize: 12 }}
                            onClick={() => onIntent(a.intent)}
                          >
                            {a.label}
                          </button>
                        ))}
                      {(item.useOn ?? [])
                        .filter((u) => {
                          const listed = room.availableActions.some(
                            (a) =>
                              a.intent.type === "use_item" &&
                              a.intent.itemId === item.id &&
                              a.intent.useOnId === u.id,
                          );
                          return !listed;
                        })
                        .map((u) => {
                          const where =
                            u.targetKind === "location" && u.targetId
                              ? room.travelTo?.find((t) => t.id === u.targetId)?.name ??
                                "нужной локации"
                              : u.targetKind === "npc"
                                ? "рядом с нужным человеком"
                                : "другом месте";
                          return (
                            <p key={u.id} className="faint" style={{ fontSize: 12, margin: 0 }}>
                              «{u.label}» — доступно в: {where}
                            </p>
                          );
                        })}
                      <button type="button" className="btn" style={{ height: 30, fontSize: 12 }} onClick={() => setUseItemId(null)}>
                        Отмена
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn"
                      style={{ height: 32, marginTop: 6 }}
                      onClick={() => setUseItemId(item.id)}
                    >
                      Использовать
                    </button>
                  )
                ) : null}
                {room.company.length > 0 && !room.myIntent && !room.eliminated ? (
                  giveId === item.id ? (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                      {room.company.map((p) => (
                        <button
                          key={p.clientId}
                          type="button"
                          className="btn"
                          style={{ height: 30, fontSize: 12 }}
                          onClick={() => onIntent({ type: "give", itemId: item.id, toClientId: p.clientId })}
                        >
                          {p.name}
                        </button>
                      ))}
                      <button type="button" className="btn" style={{ height: 30, fontSize: 12 }} onClick={() => setGiveId(null)}>
                        Отмена
                      </button>
                    </div>
                  ) : (
                    <button type="button" className="btn" style={{ height: 32, marginTop: 6 }} onClick={() => setGiveId(item.id)}>
                      Отдать
                    </button>
                  )
                ) : null}
              </article>
            ))
          )}
        </>
      ) : null}

      {tab === "file" ? (
        <>
          <h1 className="font-display" style={{ color: "var(--paper)" }}>
            Личное дело
          </h1>
          <article className="card" style={{ display: "grid", gap: 8 }}>
            <p className="brass" style={{ fontSize: 10, margin: 0 }}>РОЛЬ</p>
            <p style={{ margin: 0 }}>{me?.name?.trim() || "—"}</p>
            {me?.pathway ? <p className="faint" style={{ margin: 0 }}>{me.pathway}</p> : null}
            <p className="brass" style={{ fontSize: 10, margin: 0 }}>ИМЯ</p>
            <p style={{ margin: 0, color: me?.givenName?.trim() ? "inherit" : "var(--faint)" }}>
              {me?.givenName?.trim() || "—"}
            </p>
            <p className="brass" style={{ fontSize: 10, margin: 0 }}>ВАША ИСТОРИЯ</p>
            <p className="muted" style={{ margin: 0, whiteSpace: "pre-wrap", lineHeight: 1.55 }}>
              {(me?.briefing ?? me?.blurb)?.trim() || "—"}
            </p>
            {me?.personalGoal ? (
              <>
                <p className="brass" style={{ fontSize: 10, margin: "8px 0 0" }}>ВАША ЦЕЛЬ</p>
                <p style={{ margin: 0, color: "var(--paper)" }}>{me.personalGoal.title}</p>
                <p className="muted" style={{ margin: "4px 0 0" }}>{me.personalGoal.body}</p>
                {me.personalGoal.progressHint ? (
                  <>
                    <p className="brass" style={{ fontSize: 10, margin: "8px 0 0" }}>НАМЁК</p>
                    <p className="muted" style={{ margin: 0 }}>{me.personalGoal.progressHint}</p>
                  </>
                ) : null}
              </>
            ) : null}
            {room.caseHowEnds ? (
              <>
                <p className="brass" style={{ fontSize: 10, margin: "8px 0 0" }}>
                  КАК ЗАКАНЧИВАЕТСЯ ДЕЛО
                </p>
                <p className="muted" style={{ margin: 0 }}>{room.caseHowEnds}</p>
              </>
            ) : null}
          </article>
          <h2 style={{ fontSize: 13, color: "var(--brass)" }}>Состояния</h2>
          {room.myStates.length === 0 ? (
            <p className="muted">Нет состояний.</p>
          ) : (
            room.myStates.map((s) => (
              <article key={s.id} className="card" style={{ marginBottom: 8 }}>
                <div style={{ color: "var(--paper)" }}>{s.title}</div>
                <p className="faint" style={{ fontSize: 11, margin: 0 }}>
                  {s.kind === "curse"
                    ? "проклятие"
                    : s.kind === "blessing"
                      ? "благословение"
                      : s.kind === "restraint"
                        ? "оковы"
                        : s.kind === "wounded"
                          ? "ранен"
                          : s.kind === "unconscious"
                            ? "без сознания"
                            : s.kind === "dead"
                              ? "мёртв"
                              : s.kind === "insane"
                                ? "безумие"
                                : "пометка"}
                  {s.blocks?.length ? ` · мешает: ${s.blocks.join(", ")}` : ""}
                  {s.untilRound ? ` · до хода ${s.untilRound}` : ""}
                </p>
                <p className="muted" style={{ fontSize: 14 }}>{s.body || "—"}</p>
                {s.kind === "wounded" || s.id === "wounded" ? (
                  <>
                    <p className="faint" style={{ fontSize: 11, margin: "6px 0 0" }}>
                      Снять: «Перевязать раны», шкафчик в заводском лазарете, перевязка у Бёрка, либо дождаться срока выше.
                    </p>
                    {bandage && !room.myIntent && !room.eliminated && room.status !== "ended" && !room.ending ? (
                      <button
                        type="button"
                        className="btn"
                        style={{ marginTop: 8, height: "auto", padding: 10 }}
                        onClick={() => onIntent(bandage.intent)}
                      >
                        {bandage.label}
                      </button>
                    ) : null}
                  </>
                ) : null}
              </article>
            ))
          )}
        </>
      ) : null}

      {person ? (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 40,
            background: "rgba(0,0,0,0.72)",
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
          }}
          onClick={() => setPerson(null)}
        >
          <div className="card" style={{ width: "min(440px, 100%)", borderRadius: "18px 18px 0 0" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <div style={{ width: 64, height: 64, borderRadius: "50%", overflow: "hidden", background: "#1a1814", flex: "0 0 auto" }}>
                {person.portraitUrl ? (
                  <img src={person.portraitUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                ) : null}
              </div>
              <div>
                <p className="brass" style={{ fontSize: 11, margin: 0 }}>{person.givenName || person.name}</p>
                <p style={{ margin: 0, color: "var(--paper)" }}>{person.name}</p>
              </div>
            </div>
            <p className="muted" style={{ fontSize: 14 }}>{person.appearance?.trim() || "—"}</p>
            <button type="button" className="btn" style={{ width: "100%" }} onClick={() => setPerson(null)}>
              Закрыть
            </button>
          </div>
        </div>
      ) : null}

      {liveNpc && room.status !== "ended" && !room.ending ? (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 40,
            background: "rgba(0,0,0,0.72)",
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
          }}
          onClick={() => setNpc(null)}
        >
          <div
            className="card dlg-sheet"
            style={{
              width: "min(560px, 100%)",
              maxHeight: "88dvh",
              borderRadius: "18px 18px 0 0",
              margin: 0,
              padding: 14,
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", gap: 12, alignItems: "stretch", minHeight: 168 }}>
              {liveNpc.image ? (
                <div
                  style={{
                    width: 108,
                    height: 168,
                    flex: "0 0 auto",
                    overflow: "hidden",
                    borderRadius: 12,
                    background: "#14110e",
                  }}
                >
                  <img
                    src={liveNpc.image}
                    alt=""
                    style={{
                      width: "100%",
                      height: "286%",
                      objectFit: "cover",
                      objectPosition: "center top",
                      display: "block",
                    }}
                  />
                </div>
              ) : null}
              <div
                style={{
                  minWidth: 0,
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  maxHeight: 220,
                  overflowY: "auto",
                  paddingRight: 2,
                }}
              >
                <p className="brass" style={{ fontSize: 11, margin: 0 }}>
                  {liveNpc.label}
                  {liveNpc.pathway ? <span className="faint"> · {liveNpc.pathway}</span> : null}
                </p>
                {chat.map((line, i) => (
                  <div
                    key={i}
                    style={{
                      alignSelf: line.from === "me" ? "flex-end" : "flex-start",
                      maxWidth: "92%",
                      padding: "8px 10px",
                      borderRadius: line.from === "me" ? "12px 12px 4px 12px" : "12px 12px 12px 4px",
                      background: line.from === "me" ? "#2a241c" : "#1a1814",
                      color: "var(--paper)",
                      fontSize: 14,
                      lineHeight: 1.4,
                      whiteSpace: "pre-wrap",
                    }}
                  >
                    {line.text}
                  </div>
                ))}
                {awaiting ? (
                  <p className="faint" style={{ margin: 0, fontSize: 12 }}>…</p>
                ) : null}
              </div>
            </div>
            <div style={{ display: "grid", gap: 8, overflowY: "auto", minHeight: 0, flex: "1 1 auto" }}>
              {(liveNpc.talkOptions ?? []).map((o) => (
                <button
                  key={o.id}
                  type="button"
                  className="btn"
                  disabled={awaiting}
                  style={{ width: "100%", height: "auto", padding: 12, textAlign: "left" }}
                  onClick={() => {
                    if (!liveNpc.npcId || awaiting) return;
                    setChat((prev) => [...prev, { from: "me", text: o.label }]);
                    setAwaiting(true);
                    onTalk(liveNpc.npcId, o.id);
                  }}
                >
                  {o.label}
                  {o.veracity === "truth" ? <span className="brass"> · правда</span> : null}
                  {o.veracity === "lie" ? <span style={{ color: "var(--danger)" }}> · ложь</span> : null}
                </button>
              ))}
              {(liveNpc.talkOptions ?? []).length === 0 && !awaiting ? (
                <p className="muted" style={{ margin: 0, fontSize: 13 }}>Больше нечего сказать.</p>
              ) : null}
            </div>
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: "100%", flex: "0 0 auto" }}
              onClick={() => setNpc(null)}
            >
              Закончить диалог
            </button>
          </div>
        </div>
      ) : null}
      </div>

      <nav
        className="play-console-tabs"
        style={{
          padding: "6px 4px calc(6px + env(safe-area-inset-bottom))",
          background: "#0c0b0a",
          borderTop: "1px solid var(--line)",
          flex: "0 0 auto",
          display: "flex",
          gap: 2,
          overflowX: "auto",
          WebkitOverflowScrolling: "touch",
        }}
      >
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            style={{
              flex: "1 0 auto",
              minWidth: 44,
              height: 40,
              padding: "0 8px",
              borderRadius: 10,
              border: "none",
              background: tab === item.id ? "var(--paper)" : "transparent",
              color: tab === item.id ? "#0c0b0a" : "var(--muted)",
              fontSize: 11,
              whiteSpace: "nowrap",
            }}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {onboardStep !== null ? (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 70,
            background: "rgba(0,0,0,0.78)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <article className="card" style={{ width: "min(380px, 100%)", padding: 16 }}>
            <p className="brass" style={{ fontSize: 11, margin: 0 }}>
              Подсказка · {onboardStep + 1}/{ONBOARD_STEPS.length}
            </p>
            <h2 style={{ color: "var(--paper)", fontSize: 20, margin: "8px 0" }}>
              {ONBOARD_STEPS[onboardStep]?.title}
            </h2>
            <p className="muted" style={{ fontSize: 14, lineHeight: 1.45 }}>
              {ONBOARD_STEPS[onboardStep]?.body}
            </p>
            <div style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap" }}>
              <button type="button" className="btn" onClick={finishOnboard}>
                Закрыть подсказки
              </button>
              <div style={{ flex: 1 }} />
              {onboardStep < ONBOARD_STEPS.length - 1 ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setOnboardStep(onboardStep + 1)}
                >
                  Далее
                </button>
              ) : (
                <button type="button" className="btn btn-primary" onClick={finishOnboard}>
                  Готово
                </button>
              )}
            </div>
          </article>
        </div>
      ) : null}
    </div>
  );
}
