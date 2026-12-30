import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import Peer, { type DataConnection } from "peerjs";
import { PopupModal } from "@/components/PopupModal";
import { CharacterPickCard } from "@/components/CharacterPickCard";
import { PlayConsole } from "@/components/PlayConsole";
import { getClientId } from "@/lib/ids";
import {
  makeHostPeerId,
  openHostPeer,
  type GuestMsg,
  type HostMsg,
} from "@/lib/p2p";
import { resolvePlayable } from "@/lib/scenario/resolve";
import { openHostRelay, type RelayConn } from "@/lib/relay";
import { clearTable, loadTable, saveTable } from "@/lib/table-save";
import { TurnEngine } from "@/lib/turn-engine";
import type { TurnSnapshot } from "@/lib/turn-types";
import QRCode from "qrcode";

export function TablePage() {
  const { code = "" } = useParams();
  const [params] = useSearchParams();
  const clientId = useMemo(() => getClientId(), []);
  const projectId =
    params.get("project") ||
    sessionStorage.getItem("story-tables.project") ||
    "cherwood";
  const pack = useMemo(() => resolvePlayable(projectId), [projectId]);
  const engineRef = useRef<TurnEngine | null>(null);
  const peerIdRef = useRef<string | null>(null);
  const connsRef = useRef<Map<string, DataConnection | RelayConn>>(new Map());
  const [room, setRoom] = useState<TurnSnapshot | null>(null);
  const [hostPeerId, setHostPeerId] = useState<string | null>(null);
  const [peerReady, setPeerReady] = useState(false);
  const [guestCount, setGuestCount] = useState(0);
  const [qr, setQr] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);

  const pushAll = () => {
    const eng = engineRef.current;
    if (!eng) return;
    setRoom(eng.snapshotFor(clientId));
    for (const [guestId, conn] of connsRef.current) {
      if (!conn.open) continue;
      const msg: HostMsg = { t: "snapshot", room: eng.snapshotFor(guestId) };
      try {
        conn.send(msg);
      } catch {
        /* */
      }
    }
  };

  useEffect(() => {
    if (projectId) sessionStorage.setItem("story-tables.project", projectId);
  }, [projectId]);

  // Clear sticky lobby start error once enough roles are claimed (or game started).
  useEffect(() => {
    if (!room) return;
    if (room.status === "playing" || room.status === "ended") {
      if (err?.includes("минимум")) setErr(null);
      return;
    }
    if (room.status !== "lobby") return;
    const min = pack?.playersMin ?? 2;
    const claimed =
      room.takenCharacterIds.length ||
      (room.party ?? []).filter((p) => p.playing || Boolean(p.name)).length;
    const playingSeats = (room.party ?? []).filter((p) => p.playing).length;
    if ((claimed >= min || playingSeats >= min) && err?.includes("минимум")) {
      setErr(null);
    }
  }, [
    room?.status,
    room?.takenCharacterIds.length,
    room?.party,
    pack?.playersMin,
    err,
  ]);

  useEffect(() => {
    if (!pack || !code) return;

    const eng = new TurnEngine(
      code,
      clientId,
      pack.projectId,
      pack.title,
      pack.graph,
      pack.timeline,
      pack.characters,
      pack.loreBaseId,
      pack.playersMax,
      pack.initialFlags,
      {
        playersMin: pack.playersMin,
        endings: pack.endings,
        worldEvents: pack.worldEvents,
        initialCounters: pack.initialCounters,
        deductions: pack.deductions,
        prologue: pack.manifest?.prologue,
      },
    );
    const saved = loadTable(code);
    const canRestore =
      saved &&
      saved.projectId === pack.projectId &&
      saved.hostClientId === clientId;
    if (canRestore) {
      eng.importState(saved.engine);
      setRestored(true);
    }
    engineRef.current = eng;
    setRoom(eng.snapshotFor(clientId));

    const persist = () => {
      const current = engineRef.current;
      if (!current) return;
      saveTable(code, {
        version: 1,
        projectId: pack.projectId,
        hostClientId: clientId,
        hostPeerId: peerIdRef.current ?? undefined,
        engine: current.exportState(),
      });
    };

    const unsub = eng.subscribe(() => {
      persist();
      pushAll();
    });

    let destroyed = false;
    let peer: Peer | null = null;
    let relayClose: (() => void) | null = null;
    let retries = 0;

    const boot = (peerId: string) => {
      try {
        peer?.destroy();
      } catch {
        /* */
      }
      try {
        relayClose?.();
      } catch {
        /* */
      }
      peerIdRef.current = peerId;
      setHostPeerId(peerId);
      setPeerReady(false);
      relayClose = openHostRelay(
        peerId,
        (conn, msg) => handleGuest(conn, msg),
        () => {
          if (destroyed) return;
          setPeerReady(true);
          persist();
        },
        (e) => {
          if (destroyed) return;
          setErr(`Релей: ${e}. Пробую PeerJS…`);
          peer = openHostPeer(
            peerId,
            (conn, msg) => handleGuest(conn, msg),
            () => {
              if (destroyed) return;
              setPeerReady(true);
              setErr(null);
              persist();
            },
            (pe) => {
              if (!destroyed) setErr(`PeerJS: ${pe}`);
            },
          );
        },
      ).close;
    };

    function handleGuest(conn: DataConnection | RelayConn, msg: GuestMsg) {
      const current = engineRef.current;
      if (!current) return;

      if (msg.t === "hello") {
        const prev = connsRef.current.get(msg.clientId);
        if (prev && prev !== conn) {
          try {
            prev.close();
          } catch {
            /* */
          }
        }
        connsRef.current.set(msg.clientId, conn);
        conn.on("close", () => {
          if (connsRef.current.get(msg.clientId) === conn) {
            connsRef.current.delete(msg.clientId);
            setGuestCount(connsRef.current.size);
          }
        });
        setGuestCount(connsRef.current.size);
        current.ensureSeat(msg.clientId, msg.displayName);
        try {
          conn.send({
            t: "snapshot",
            room: current.snapshotFor(msg.clientId),
          } satisfies HostMsg);
        } catch {
          /* */
        }
        pushAll();
        return;
      }

      let result: HostMsg = { t: "actionResult", ok: true };
      if (msg.t === "claim") {
        const r = current.claim(msg.clientId, msg.characterId);
        result = { t: "actionResult", ok: r.ok, error: r.error };
      } else if (msg.t === "start") {
        const r = current.start(msg.clientId);
        result = { t: "actionResult", ok: r.ok, error: r.error };
      } else if (msg.t === "talk") {
        const r = current.explore(msg.clientId, {
          type: "talk",
          npcId: msg.npcId,
          optionId: msg.optionId,
        });
        result = { t: "actionResult", ok: r.ok, error: r.error };
      } else if (msg.t === "inspect") {
        const r = current.explore(msg.clientId, {
          type: "inspect",
          targetId: msg.targetId,
        });
        result = { t: "actionResult", ok: r.ok, error: r.error };
      } else if (msg.t === "openEncounter") {
        const r = current.openEncounter(msg.clientId, msg.presenceId);
        result = { t: "actionResult", ok: r.ok, error: r.error };
      } else if (msg.t === "intent") {
        const r = current.submitIntent(msg.clientId, msg.intent);
        result = { t: "actionResult", ok: r.ok, error: r.error };
      } else if (msg.t === "shareMemory") {
        const r = current.shareMemory(msg.clientId, msg.memoryId, msg.to);
        result = { t: "actionResult", ok: r.ok, error: r.error };
      } else if (msg.t === "clearIntent") {
        current.clearIntent(msg.clientId);
      } else if (msg.t === "dismissPopup") {
        current.dismissPopup(msg.clientId, msg.popupId);
      } else if (msg.t === "dismissAllPopups") {
        current.dismissAllPopups(msg.clientId);
      }
      try {
        conn.send(result);
      } catch {
        /* */
      }
      pushAll();
    }

    boot(canRestore && saved?.hostPeerId ? saved.hostPeerId : makeHostPeerId(code));

    return () => {
      destroyed = true;
      unsub();
      try {
        relayClose?.();
      } catch {
        /* */
      }
      try {
        peer?.destroy();
      } catch {
        /* */
      }
      engineRef.current = null;
      connsRef.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, clientId, pack]);

  useEffect(() => {
    if (!peerReady || !hostPeerId || !code) {
      setQr("");
      return;
    }
    const playUrl = `${window.location.origin}/play/${code.toUpperCase()}?h=${encodeURIComponent(hostPeerId)}`;
    void QRCode.toDataURL(playUrl, {
      width: 280,
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#111111", light: "#ffffff" },
    }).then(setQr);
  }, [peerReady, hostPeerId, code]);

  if (!pack) {
    return (
      <main style={{ padding: 40 }}>
        <p>Нет проекта.</p>
        <Link to="/">Сценарии</Link>
      </main>
    );
  }

  if (!room) {
    return (
      <main style={{ padding: 40 }} className="font-display">
        Зажигаем лампы…
      </main>
    );
  }

  const topPopup = room.myPopups?.[0] ?? null;
  const roles = room.characterOptions ?? [];
  const playUrl =
    peerReady && hostPeerId
      ? `${typeof window !== "undefined" ? window.location.origin : ""}/play/${code.toUpperCase()}?h=${encodeURIComponent(hostPeerId)}`
      : "";

  return (
    <>
      {topPopup ? (
        <PopupModal
          popup={topPopup}
          queueLength={room.myPopups?.length ?? 1}
          onDismiss={() => {
            engineRef.current?.dismissPopup(clientId, topPopup.id);
            pushAll();
          }}
          onDismissAll={() => {
            engineRef.current?.dismissAllPopups(clientId);
            pushAll();
          }}
        />
      ) : null}

      <main style={{ maxWidth: 920, margin: "0 auto", padding: 20 }}>
        <header
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <div>
            <p className="brass" style={{ fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase" }}>
              Хаб · {peerReady ? "сигнал online" : "ждём релей…"} · гостей:{" "}
              {guestCount}
            </p>
            <h1 className="font-display" style={{ margin: "4px 0", color: "var(--paper)" }}>
              {room.projectTitle}
            </h1>
            <p className="muted">
              Код <strong style={{ color: "var(--paper)" }}>{room.code}</strong>
              {room.status === "playing"
                ? ` · раунд ${room.round} · ходы ${room.intentsReady}/${room.intentsNeeded}`
                : " · лобби"}
              {restored ? " · партия восстановлена" : ""}
            </p>
            {err ? <p className="danger">{err}</p> : null}
            {playUrl ? (
              <p className="faint" style={{ fontSize: 11, wordBreak: "break-all", maxWidth: 420 }}>
                Ссылка: {playUrl}
              </p>
            ) : null}
          </div>
          {qr ? (
            <div className="card" style={{ textAlign: "center", padding: 10, position: "relative" }}>
              <img
                src={qr}
                alt="QR"
                width={180}
                height={180}
                style={{ display: "block", opacity: peerReady ? 1 : 0.35 }}
              />
              {!peerReady ? (
                <p className="muted" style={{ margin: "6px 0 0", fontSize: 11 }}>
                  {err ? "Канал не поднялся" : "Ждём сигнал…"}
                </p>
              ) : null}
            </div>
          ) : (
            <div
              className="card"
              style={{
                width: 200,
                height: 200,
                display: "grid",
                placeItems: "center",
                textAlign: "center",
                padding: 12,
              }}
            >
              <p className="muted" style={{ margin: 0, fontSize: 12, lineHeight: 1.4 }}>
                {err ? "Канал не поднялся. Обновите стол." : "Ждём релей…"}
              </p>
            </div>
          )}
        </header>

        {room.shareBoard.length > 0 ? (
          <section style={{ marginTop: 20, display: "grid", gap: 8 }}>
            {room.shareBoard.map((item) => (
              <article key={item.id} className="card">
                <p className="brass" style={{ fontSize: 11 }}>
                  Показали · {item.fromName} · {item.locationName}
                </p>
                <h2 className="font-display" style={{ color: "var(--paper)", margin: "4px 0" }}>
                  {item.title}
                </h2>
                <p className="muted">{item.body}</p>
              </article>
            ))}
          </section>
        ) : null}

        {room.hostBoards && room.hostBoards.length > 0 ? (
          <section style={{ marginTop: 20, display: "grid", gap: 12 }}>
            <p className="brass" style={{ fontSize: 11, margin: 0 }}>
              Доски улик (общее)
            </p>
            {room.hostBoards.map((b) => (
              <article key={b.locationId} className="card">
                <h2 className="font-display" style={{ color: "var(--paper)", margin: "0 0 6px", fontSize: 22 }}>
                  {b.locationName}
                </h2>
                <p className="muted" style={{ fontSize: 13 }}>
                  Участники: {b.participantNames.join(", ") || "—"}
                </p>
                <h3 style={{ fontSize: 13, color: "var(--brass)" }}>На доске</h3>
                {b.boardClues.length === 0 ? (
                  <p className="faint" style={{ fontSize: 12 }}>Пусто</p>
                ) : (
                  b.boardClues.map((c) => (
                    <div key={`${c.clueId}:${c.placedByClientId}`} style={{ marginBottom: 8 }}>
                      <p className="faint" style={{ fontSize: 11, margin: 0 }}>
                        {c.placedByName} · ход {c.round}
                      </p>
                      <p style={{ color: "var(--paper)", margin: "2px 0" }}>{c.title}</p>
                      <p className="muted" style={{ fontSize: 13, margin: 0 }}>{c.body}</p>
                    </div>
                  ))
                )}
                {b.presented.length ? (
                  <>
                    <h3 style={{ fontSize: 13, color: "var(--brass)" }}>Названные выводы</h3>
                    {b.presented.map((p) => (
                      <p key={`${p.deductionId}:${p.round}`} className="muted" style={{ fontSize: 13 }}>
                        {p.title} — {p.byName} (ход {p.round})
                      </p>
                    ))}
                  </>
                ) : null}
                {b.log.slice(0, 8).map((l) => (
                  <p key={l.id} className="faint" style={{ fontSize: 12, margin: "4px 0" }}>
                    Ход {l.round}: {l.text}
                  </p>
                ))}
              </article>
            ))}
          </section>
        ) : null}

        {room.party?.length ? (
          <section className="card" style={{ marginTop: 20 }}>
            <p className="brass" style={{ fontSize: 11 }}>
              За столом
            </p>
            <div style={{ display: "grid", gap: 6, marginTop: 8 }}>
              {room.party.map((p) => (
                <div
                  key={p.clientId}
                  style={{
                    fontSize: 14,
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 8,
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <div>
                    <span style={{ color: "var(--paper)" }}>{p.name}</span>
                    <span className="muted">
                      {" "}
                      —{" "}
                      {p.playing ? p.locationName ?? "ещё не в комнате" : "без роли"}
                      {p.eliminated ? " · выбыл" : ""}
                      {p.condition ? ` · ${p.condition}` : ""}
                      {p.disconnected ? " · нет связи" : ""}
                      {room.status === "playing" && p.playing && !p.eliminated
                        ? p.ready
                          ? " · ход сдан"
                          : " · ждём ход"
                        : ""}
                    </span>
                  </div>
                  {room.status === "playing" &&
                  p.playing &&
                  !p.eliminated &&
                  !p.ready &&
                  p.clientId !== clientId ? (
                    <button
                      type="button"
                      className="btn"
                      style={{ height: 28, fontSize: 11 }}
                      onClick={() => {
                        const eng = engineRef.current as
                          | (TurnEngine & {
                              forcePass?: (hostId: string, targetId: string) => { ok: boolean; error?: string };
                              markDisconnected?: (id: string, v: boolean) => void;
                            })
                          | null;
                        eng?.markDisconnected?.(p.clientId, true);
                        eng?.forcePass?.(clientId, p.clientId);
                        pushAll();
                      }}
                    >
                      Пропустить
                    </button>
                  ) : null}
                </div>
              ))}
              {room.status === "playing" && (room.waitingPlayers?.length ?? 0) > 0 ? (
                <div style={{ marginTop: 12, display: "grid", gap: 8 }}>
                  <p className="muted" style={{ fontSize: 13, margin: 0 }}>
                    Не сдали ход:{" "}
                    {room.waitingPlayers!
                      .map((w) => (w.locationName ? `${w.name} (${w.locationName})` : w.name))
                      .join(", ")}
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ height: 36 }}
                    onClick={() => {
                      const eng = engineRef.current as
                        | (TurnEngine & {
                            forcePassWaiting?: (hostId: string) => { ok: boolean; error?: string };
                          })
                        | null;
                      eng?.forcePassWaiting?.(clientId);
                      pushAll();
                    }}
                  >
                    Закрыть раунд (пропустить ожидающих)
                  </button>
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

        {room.status === "lobby" ? (
          <section className="card" style={{ marginTop: 20 }}>
            <h3 style={{ color: "var(--paper)" }}>1. Роль</h3>
            {roles.length === 0 ? (
              <p className="danger">
                В сценарии нет персонажей. Откройте мастерскую → вкладка
                «Персонажи».
              </p>
            ) : (
              <div
                style={{
                  display: "grid",
                  gap: 12,
                  marginTop: 8,
                  gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
                }}
              >
                {roles.map((c) => (
                  <CharacterPickCard
                    key={c.id}
                    character={c}
                    selected={room.myCharacterId === c.id}
                    taken={room.takenCharacterIds.includes(c.id)}
                    onClick={() => {
                      engineRef.current?.claim(
                        clientId,
                        room.myCharacterId === c.id ? null : c.id,
                      );
                      pushAll();
                    }}
                  />
                ))}
              </div>
            )}
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: "100%", marginTop: 16 }}
              disabled={
                !room.takenCharacterIds.length ||
                room.takenCharacterIds.length < (pack.playersMin ?? 2)
              }
              onClick={() => {
                const min = pack.playersMin ?? 2;
                if (room.takenCharacterIds.length < min) {
                  setErr(`Нужно минимум ${min} игроков`);
                  return;
                }
                const r = engineRef.current?.start(clientId);
                if (r && !r.ok) setErr(r.error ?? "Ошибка");
                else setErr(null);
                pushAll();
              }}
            >
              Начать дело
            </button>
          </section>
        ) : (
          <section style={{ marginTop: 20, display: "grid", gap: 12 }}>
            {room.myCharacterId ? (
              <PlayConsole
                room={room}
                onIntent={(intent) => {
                  engineRef.current?.submitIntent(clientId, intent);
                  pushAll();
                }}
                onInspect={(inspectId) => {
                  const r = engineRef.current?.explore(clientId, {
                    type: "inspect",
                    targetId: inspectId,
                  });
                  if (r && !r.ok) setErr(r.error ?? "Ошибка");
                  else setErr(null);
                  pushAll();
                }}
                onTalk={(npcId, optionId) => {
                  engineRef.current?.explore(clientId, {
                    type: "talk",
                    npcId,
                    optionId,
                  });
                  pushAll();
                }}
                onPresence={(presenceId) => {
                  const r = engineRef.current?.openEncounter(clientId, presenceId);
                  if (r && !r.ok) setErr(r.error ?? "Ошибка");
                  else setErr(null);
                  pushAll();
                }}
                onShare={(memoryId, to) => {
                  engineRef.current?.shareMemory(clientId, memoryId, to);
                  pushAll();
                }}
                onClear={() => {
                  engineRef.current?.clearIntent(clientId);
                  pushAll();
                }}
              />
            ) : (
              <p className="muted">
                Вы ведёте стол без роли. Ходы сдают телефоны.
              </p>
            )}
            {room.myJournal.length > 0 ? (
              <div className="card">
                <p className="brass" style={{ fontSize: 11 }}>
                  Ваш журнал
                </p>
                {room.myJournal.slice(0, 8).map((j) => (
                  <p key={j.id} className="muted" style={{ fontSize: 13 }}>
                    <span style={{ color: "var(--paper)" }}>{j.title}.</span> {j.body}
                  </p>
                ))}
              </div>
            ) : null}
          </section>
        )}

        <p className="faint" style={{ marginTop: 24, display: "flex", gap: 16 }}>
          <Link to="/">← Сценарии</Link>
          <button
            type="button"
            className="btn"
            style={{ height: 32, fontSize: 12 }}
            onClick={() => {
              if (!confirm("Сбросить партию на этом столе? Телефонам понадобится новый QR.")) {
                return;
              }
              clearTable(code);
              window.location.reload();
            }}
          >
            Сбросить партию
          </button>
        </p>
      </main>
    </>
  );
}
