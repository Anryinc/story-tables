import { useState } from "react";
import type { SceneFraming } from "@/lib/scenario/effects";
import type { SceneHotspot } from "@/lib/turn-types";

function objectPosition(framing?: SceneFraming): string {
  const anchor = framing?.anchor ?? "bottom";
  switch (anchor) {
    case "top":
      return "center top";
    case "center":
      return "center center";
    case "left":
      return "left center";
    case "right":
      return "right center";
    case "bottom":
    default:
      return "center bottom";
  }
}

function objectFit(framing?: SceneFraming): "contain" | "cover" {
  const crop = framing?.crop ?? "full";
  if (crop === "bust" || crop === "closeup") return "cover";
  return "contain";
}

function framedBox(pin: SceneHotspot): { left: number; top: number; w: number; h: number } {
  const scale = pin.framing?.scale ?? 1;
  const w = pin.w * scale;
  const h = pin.h * scale;
  const anchor = pin.framing?.anchor ?? "bottom";
  let left = pin.x - (w - pin.w) / 2;
  let top = pin.y;
  if (anchor === "bottom") top = pin.y + pin.h - h;
  else if (anchor === "center") top = pin.y - (h - pin.h) / 2;
  else if (anchor === "top") top = pin.y;
  return { left, top, w, h };
}

/** Standing full-length drawings. Waist portraits stay on the base file. */
function isFullLength(url?: string): boolean {
  if (!url) return false;
  return (
    url.includes("_full.") ||
    url.includes("/entity/") ||
    /\/npc_(holt|maid|nighthawk|orderly_waiter)\.png(?:$|\?)/.test(url)
  );
}

function visibleFraction(crop: SceneFraming["crop"] | undefined, url?: string): number {
  if (!crop || crop === "full") return 1;
  const full = isFullLength(url);
  if (crop === "half") return full ? 0.52 : 1;
  if (crop === "bust") return full ? 0.4 : 0.56;
  return full ? 0.32 : 0.44;
}

function cropZoom(crop: SceneFraming["crop"] | undefined): number {
  if (crop === "closeup") return 1.85;
  if (crop === "bust") return 1.32;
  if (crop === "half") return 1.06;
  return 1;
}

const figureShadow =
  "drop-shadow(0 10px 8px rgba(0,0,0,0.55)) drop-shadow(0 2px 2px rgba(0,0,0,0.4))";

function PinCaption({
  label,
  box,
  emphasize,
}: {
  label: string;
  box: { left: number; top: number; w: number; h: number };
  emphasize?: boolean;
}) {
  const bottom = box.top + box.h;
  return (
    <span
      className={emphasize ? "scene-pin-label scene-pin-label--emphasize" : "scene-pin-label"}
      style={{
        position: "absolute",
        left: `${box.left + box.w / 2}%`,
        top: `${Math.min(98, bottom + 1.2)}%`,
        transform: "translateX(-50%)",
        pointerEvents: "none",
        zIndex: 25,
      }}
    >
      {label}
    </span>
  );
}

function CroppedFigure({
  pin,
  box,
  visible,
  onClick,
  showLabel,
  emphasize,
}: {
  pin: SceneHotspot;
  box: { left: number; top: number; w: number; h: number };
  visible: number;
  onClick: () => void;
  showLabel: boolean;
  emphasize?: boolean;
}) {
  const [aspect, setAspect] = useState(0.75);
  const zoom = cropZoom(pin.framing?.crop);
  const clipW = box.w * zoom;
  const centerX = box.left + box.w / 2;
  const anchor = pin.framing?.anchor ?? "bottom";
  const pinBottom = box.top + box.h;
  const pinCenterY = box.top + box.h / 2;
  const clipAspect = aspect / visible;

  const place =
    anchor === "center"
      ? {
          left: `${centerX}%`,
          top: `${pinCenterY}%`,
          transform: "translate(-50%, -50%)",
        }
      : anchor === "top"
        ? { left: `${centerX}%`, top: `${box.top}%`, transform: "translateX(-50%)" }
        : {
            left: `${centerX}%`,
            bottom: `${Math.max(0, 100 - pinBottom)}%`,
            transform: "translateX(-50%)",
          };

  return (
    <>
      <button
        type="button"
        aria-label={pin.label}
        onClick={onClick}
        style={{
          position: "absolute",
          width: `${clipW}%`,
          aspectRatio: `${clipAspect}`,
          height: "auto",
          padding: 0,
          border: "none",
          background: "transparent",
          cursor: "pointer",
          overflow: "hidden",
          zIndex: pin.framing?.zIndex ?? 1,
          ...place,
        }}
      >
        <img
          src={pin.image}
          alt=""
          onLoad={(e) => {
            const img = e.currentTarget;
            if (img.naturalWidth > 0 && img.naturalHeight > 0) {
              setAspect(img.naturalWidth / img.naturalHeight);
            }
          }}
          style={{
            width: "100%",
            height: "auto",
            display: "block",
            pointerEvents: "none",
            transform: pin.framing?.flipX ? "scaleX(-1)" : undefined,
            filter: figureShadow,
          }}
        />
      </button>
      {showLabel && pin.label ? <PinCaption label={pin.label} box={box} emphasize={emphasize} /> : null}
    </>
  );
}

export function LocationScene({
  image,
  title,
  hotspots,
  onInspect,
  onTalk,
  onPresence,
  showLabels = true,
  labelMode = "all",
  emphasize = false,
}: {
  image?: string | null;
  title?: string | null;
  hotspots?: SceneHotspot[];
  onInspect: (inspectId: string) => void;
  onTalk: (pin: SceneHotspot) => void;
  onPresence?: (presenceId: string) => void;
  /** Show caption labels under pins. */
  showLabels?: boolean;
  /** all = every pin; people = NPC/presence only (inspect list covers the rest). */
  labelMode?: "all" | "people";
  /** Stronger spark pulse for early rounds / onboarding. */
  emphasize?: boolean;
}) {
  const pins = [...(hotspots ?? [])].sort(
    (a, b) => (a.framing?.zIndex ?? 0) - (b.framing?.zIndex ?? 0),
  );
  const sparkClass = emphasize ? "spark spark-pulse" : "spark";
  const pinWantsLabel = (pin: SceneHotspot) => {
    if (!showLabels || !pin.label) return false;
    if (labelMode === "all") return true;
    return pin.kind === "npc" || Boolean(pin.presenceId);
  };
  if (!image && pins.length === 0) return null;
  return (
    <div
      style={{
        position: "relative",
        marginTop: 12,
        borderRadius: 16,
        overflow: "hidden",
        border: "1px solid var(--line)",
        aspectRatio: "16 / 9",
        background: "#14110e",
      }}
    >
      {image ? (
        <img
          src={image}
          alt=""
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
      ) : null}
      {title ? (
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            padding: "10px 14px 28px",
            background: "linear-gradient(to bottom, rgba(8,7,6,0.86), rgba(8,7,6,0))",
            color: "var(--paper)",
            fontFamily: '"Cormorant Garamond", Georgia, serif',
            fontSize: "clamp(16px, 2.6vw, 28px)",
            lineHeight: 1.1,
            pointerEvents: "none",
            zIndex: 20,
          }}
        >
          {title}
        </div>
      ) : null}
      {pins.map((pin, index) => {
        if (pin.kind === "npc" || pin.image) {
          const box = framedBox(pin);
          const crop = pin.framing?.crop;
          const visible = pin.framing ? visibleFraction(crop, pin.image) : 1;
          const cropped = Boolean(pin.framing) && visible < 0.999;
          const activate = () => {
            if (pin.kind === "npc") onTalk(pin);
            else if (pin.presenceId) onPresence?.(pin.presenceId);
            else if (pin.inspectId) onInspect(pin.inspectId);
          };
          if (pin.image && cropped) {
            return (
              <CroppedFigure
                key={pin.id}
                pin={pin}
                box={box}
                visible={visible}
                onClick={activate}
                showLabel={pinWantsLabel(pin)}
                emphasize={emphasize}
              />
            );
          }
          return (
            <span key={pin.id} style={{ display: "contents" }}>
              <button
                type="button"
                aria-label={pin.label}
                onClick={activate}
                style={{
                  position: "absolute",
                  left: `${box.left}%`,
                  top: `${box.top}%`,
                  width: `${box.w}%`,
                  height: `${box.h}%`,
                  padding: 0,
                  border: "none",
                  background: "transparent",
                  cursor: "pointer",
                  zIndex: pin.framing?.zIndex ?? 1,
                }}
              >
                {pin.image ? (
                  <img
                    src={pin.image}
                    alt=""
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: pin.framing ? "contain" : objectFit(pin.framing),
                      objectPosition: objectPosition(pin.framing),
                      display: "block",
                      pointerEvents: "none",
                      transform: pin.framing?.flipX ? "scaleX(-1)" : undefined,
                      filter: figureShadow,
                    }}
                  />
                ) : null}
              </button>
              {pinWantsLabel(pin) ? (
                <PinCaption label={pin.label} box={box} emphasize={emphasize} />
              ) : null}
            </span>
          );
        }
        const cx = pin.x + pin.w / 2;
        const cy = pin.y + pin.h / 2;
        const inspectBox = { left: pin.x, top: pin.y, w: pin.w, h: pin.h };
        return (
          <span key={pin.id} style={{ display: "contents" }}>
            <button
              type="button"
              aria-label={pin.label}
              onClick={() => {
                if (pin.presenceId) onPresence?.(pin.presenceId);
                else if (pin.inspectId) onInspect(pin.inspectId);
              }}
              style={{
                position: "absolute",
                left: `${cx}%`,
                top: `${cy}%`,
                width: 56,
                height: 56,
                transform: "translate(-50%, -50%)",
                padding: 0,
                border: "none",
                background: "transparent",
                display: "grid",
                placeItems: "center",
                cursor: "pointer",
                zIndex: pin.framing?.zIndex ?? 1,
              }}
            >
              <span className={sparkClass} style={{ animationDelay: `${(index % 7) * 0.28}s` }} />
            </button>
            {pinWantsLabel(pin) ? (
              <PinCaption
                label={pin.label}
                box={{ ...inspectBox, top: cy - 2, h: 4 }}
                emphasize={emphasize}
              />
            ) : null}
          </span>
        );
      })}
    </div>
  );
}