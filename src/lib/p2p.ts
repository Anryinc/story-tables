/** Host↔guest over PeerJS data connections (no server DB). */

import Peer, { type DataConnection } from "peerjs";
import type { ActionIntent, TurnSnapshot } from "./turn-types";

export type GuestMsg =
  | { t: "hello"; clientId: string; displayName?: string }
  | { t: "claim"; clientId: string; characterId: string | null }
  | { t: "start"; clientId: string }
  | { t: "intent"; clientId: string; intent: ActionIntent }
  | { t: "talk"; clientId: string; npcId: string; optionId: string }
  | { t: "inspect"; clientId: string; targetId: string }
  | { t: "openEncounter"; clientId: string; presenceId: string }
  | { t: "shareMemory"; clientId: string; memoryId: string; to: string }
  | { t: "clearIntent"; clientId: string }
  | { t: "dismissPopup"; clientId: string; popupId: string }
  | { t: "dismissAllPopups"; clientId: string };

export type HostMsg =
  | { t: "snapshot"; room: TurnSnapshot }
  | { t: "actionResult"; ok: boolean; error?: string };

/**
 * PeerJS cloud TURN is flaky from mobile. Keep their relays and add Open Relay
 * (ports 80/443, TCP) so a phone behind CGNAT still has a path.
 */
const PEER_OPTS = {
  debug: 1 as const,
  host: "0.peerjs.com",
  port: 443,
  path: "/",
  secure: true,
  config: {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
      {
        urls: ["turn:eu-0.turn.peerjs.com:3478", "turn:us-0.turn.peerjs.com:3478"],
        username: "peerjs",
        credential: "peerjsp",
      },
      {
        urls: [
          "turn:openrelay.metered.ca:80",
          "turn:openrelay.metered.ca:443",
          "turn:openrelay.metered.ca:443?transport=tcp",
          "turns:openrelay.metered.ca:443",
        ],
        username: "openrelayproject",
        credential: "openrelayproject",
      },
    ],
  },
};

const CONNECT_OPTS = { serialization: "json" as const, reliable: true };

export function makeHostPeerId(code: string) {
  const suffix = Math.random().toString(36).slice(2, 8);
  return `st-${code.toLowerCase()}-${suffix}`;
}

export function openHostPeer(
  peerId: string,
  onGuest: (conn: DataConnection, msg: GuestMsg) => void,
  onReady?: (id: string) => void,
  onError?: (err: string) => void,
): Peer {
  const peer = new Peer(peerId, PEER_OPTS);
  peer.on("open", (id) => onReady?.(id));
  peer.on("error", (err) => onError?.(String(err.type || err.message || err)));
  peer.on("disconnected", () => {
    if (peer.destroyed) return;
    try {
      peer.reconnect();
    } catch {
      /* */
    }
  });
  peer.on("connection", (conn) => {
    const handle = (raw: unknown) => {
      const msg = raw as GuestMsg;
      if (msg && typeof msg === "object" && "t" in msg) onGuest(conn, msg);
    };
    conn.on("data", handle);
    conn.on("error", () => {
      /* one guest failing must not take the table down */
    });
    conn.on("close", () => {
      /* guest left; host map is cleaned when they next hello */
    });
  });
  return peer;
}

export function openGuestPeer(
  hostPeerId: string,
  onHost: (msg: HostMsg) => void,
  onStatus?: (s: string) => void,
): { destroy: () => void; whenReady: Promise<DataConnection> } {
  let peer = new Peer(PEER_OPTS);
  const whenReady = new Promise<DataConnection>((resolve, reject) => {
    let settled = false;
    let attempt = 0;
    const fail = (e: unknown) => {
      if (settled) return;
      settled = true;
      reject(e);
    };
    const wire = (p: Peer) => {
      p.on("open", () => {
        onStatus?.(`Peer id ${p.id}`);
        tryConnect();
      });
      p.on("error", (err) => {
        onStatus?.(`Peer error: ${err.type}`);
        if (settled) return;
        if (err.type === "peer-unavailable") {
          onStatus?.("Хост ещё не в сети, повтор через 2с…");
          window.setTimeout(() => {
            if (!settled && p.open) tryConnect();
          }, 2000);
          return;
        }
        if (
          err.type === "network" ||
          err.type === "server-error" ||
          err.type === "socket-error" ||
          err.type === "disconnected"
        ) {
          onStatus?.("Брокер не отвечает, новый канал…");
          window.setTimeout(freshPeer, 1500);
          return;
        }
        fail(err);
      });
    };
    const freshPeer = () => {
      if (settled) return;
      try {
        peer.destroy();
      } catch {
        /* */
      }
      peer = new Peer(PEER_OPTS);
      wire(peer);
    };
    const tryConnect = () => {
      if (settled || !peer.open) return;
      attempt += 1;
      onStatus?.(`Подключаюсь к хосту… (${attempt})`);
      const conn = peer.connect(hostPeerId, CONNECT_OPTS);
      let timed = false;
      const t = window.setTimeout(() => {
        if (settled || timed) return;
        timed = true;
        onStatus?.("Таймаут канала, повтор…");
        try {
          conn.close();
        } catch {
          /* */
        }
        if (attempt < 6) window.setTimeout(freshPeer, 1000);
        else fail(new Error("timeout"));
      }, 12000);
      conn.on("open", () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(t);
        onStatus?.("Связь с хостом есть");
        resolve(conn);
      });
      conn.on("data", (raw) => {
        const msg = raw as HostMsg;
        if (msg && typeof msg === "object" && "t" in msg) onHost(msg);
      });
      conn.on("error", () => {
        if (settled) return;
        onStatus?.("Канал не открылся, повтор…");
        window.clearTimeout(t);
        if (attempt < 6) window.setTimeout(freshPeer, 1000);
      });
    };
    wire(peer);
  });
  return {
    destroy: () => {
      try {
        peer.destroy();
      } catch {
        /* */
      }
    },
    whenReady,
  };
}
