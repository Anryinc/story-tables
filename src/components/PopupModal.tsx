import type { PopupNotice } from "@/lib/turn-types";
import { renderSimpleMarkdown } from "@/lib/simple-markdown";

export function PopupModal({
  popup,
  queueLength = 1,
  onDismiss,
  onDismissAll,
}: {
  popup: PopupNotice;
  queueLength?: number;
  onDismiss: () => void;
  onDismissAll?: () => void;
}) {
  const remaining = Math.max(0, queueLength - 1);

  if (popup.kind === "ending") {
    return (
      <div
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 80,
          background: "rgba(0,0,0,0.82)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 20,
        }}
      >
        <div
          className="card"
          style={{
            maxWidth: 420,
            width: "100%",
            borderColor: "var(--brass)",
            background: "linear-gradient(160deg, #2a2218, #14110e)",
          }}
        >
          <p className="brass" style={{ fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase" }}>
            Финал · раунд {popup.round}
          </p>
          <h1 className="font-display" style={{ color: "var(--paper)", fontSize: 32, margin: "8px 0" }}>
            {popup.title}
          </h1>
          {popup.imageUrl ? (
            <img
              src={popup.imageUrl}
              alt=""
              style={{ width: "100%", maxHeight: 180, objectFit: "cover", borderRadius: 12 }}
            />
          ) : null}
          <p className="muted" style={{ fontSize: 15, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>
            {renderSimpleMarkdown(popup.body)}
          </p>
          <button type="button" className="btn btn-primary" style={{ width: "100%", marginTop: 12 }} onClick={onDismiss}>
            Принять
          </button>
        </div>
      </div>
    );
  }

  if (popup.kind === "talk") {
    return (
      <div
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 50,
          background: "rgba(0,0,0,0.72)",
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "center",
        }}
      >
        <div className="card dlg-sheet" style={{ width: "min(520px, 100%)", borderRadius: "18px 18px 0 0" }}>
          <div style={{ display: "flex", gap: 12, alignItems: "flex-end" }}>
            {popup.imageUrl ? (
              <img
                src={popup.imageUrl}
                alt=""
                style={{
                  width: 108,
                  height: 180,
                  objectFit: "contain",
                  objectPosition: "center bottom",
                  flex: "0 0 auto",
                }}
              />
            ) : null}
            <div style={{ minWidth: 0, flex: 1, paddingBottom: 8 }}>
              <p className="brass" style={{ fontSize: 11, margin: 0 }}>{popup.title}</p>
              <p className="dlg-line" style={{ color: "var(--paper)", margin: "8px 0 0", lineHeight: 1.45, whiteSpace: "pre-wrap" }}>
                {renderSimpleMarkdown(popup.body)}
              </p>
            </div>
          </div>
          <button type="button" className="btn btn-primary" style={{ width: "100%", marginTop: 12 }} onClick={onDismiss}>
            Дальше
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        background: "rgba(0,0,0,0.72)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
    >
      <div
        className="card"
        style={{
          maxWidth: 360,
          width: "100%",
          maxHeight: "min(78dvh, 640px)",
          display: "flex",
          flexDirection: "column",
          borderColor: "var(--brass)",
          background: "#141210",
        }}
      >
        <p className="brass" style={{ fontSize: 11, letterSpacing: "0.16em", textTransform: "uppercase" }}>
          Раунд {popup.round}
          {remaining > 0 ? ` · ещё ${remaining}` : ""}
        </p>
        <h2 className="font-display" style={{ color: "var(--paper)", margin: "8px 0" }}>
          {popup.title}
        </h2>
        {popup.imageUrl ? (
          <img
            src={popup.imageUrl}
            alt=""
            style={{
              width: "100%",
              maxHeight: 160,
              objectFit: "cover",
              borderRadius: 12,
              marginBottom: 10,
              flex: "0 0 auto",
            }}
          />
        ) : null}
        <div style={{ overflowY: "auto", minHeight: 0, flex: "1 1 auto", paddingRight: 4 }}>
          <p className="muted" style={{ whiteSpace: "pre-wrap", margin: 0 }}>
            {renderSimpleMarkdown(popup.body)}
          </p>
        </div>
        <div style={{ display: "grid", gap: 8, marginTop: 16 }}>
          {remaining > 2 && onDismissAll ? (
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: "100%", flex: "0 0 auto", minHeight: 48 }}
              onClick={onDismissAll}
            >
              Закрыть все окна ({remaining + 1})
            </button>
          ) : null}
          <button
            type="button"
            className={remaining > 2 ? "btn" : "btn btn-primary"}
            style={{ width: "100%", flex: "0 0 auto" }}
            onClick={onDismiss}
          >
            {remaining > 0 ? `Понятно · ещё ${remaining}` : "Понятно"}
          </button>
          {remaining > 0 && remaining <= 2 && onDismissAll ? (
            <button type="button" className="btn" style={{ width: "100%" }} onClick={onDismissAll}>
              Закрыть все окна
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
