#!/usr/bin/env python3
"""Composite clear-air scene pins into before/after contact sheets.

Mirrors pinNpc() sizing and LocationScene bottom-anchored crop framing.
Labels each cell with location id and per-figure crop.
"""
from __future__ import annotations

import re
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public" / "clear-air"
OUT = Path("/opt/cursor/artifacts")
CELL_W, CELL_H = 520, 310
COLS = 4

PIN_RE = re.compile(
    r'pinNpc\(\s*"([^"]+)"\s*,\s*"([^"]+)"\s*,\s*"([^"]+)"\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\{[^}]*\})\s*,\s*(\{[^}]*\})',
)
ENTITY_RE = re.compile(
    r'pinEntity\(\s*"([^"]+)"\s*,\s*"([^"]+)"\s*,\s*"([^"]+)"\s*,\s*"([^"]+)"\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\{[^}]*\})',
)

FULL_LENGTH = re.compile(r"/npc_(holt|maid|nighthawk|orderly_waiter)\.png(?:$|\?)|_full\.|/entity/")


def crop_wh(crop: str) -> tuple[float, float]:
    if crop == "closeup":
        return 14.0, 42.0
    if crop == "bust":
        return 16.0, 48.0
    if crop == "half":
        return 18.0, 58.0
    return 20.0, 70.0


def visible_fraction(crop: str, url: str) -> float:
    if crop == "full":
        return 1.0
    full = bool(FULL_LENGTH.search(url or ""))
    if crop == "half":
        return 0.52 if full else 1.0
    if crop == "bust":
        return 0.4 if full else 0.56
    return 0.32 if full else 0.44


def crop_zoom(crop: str) -> float:
    return {"closeup": 1.85, "bust": 1.32, "half": 1.06}.get(crop, 1.0)


def parse_framing(obj: str) -> dict:
    out = {"crop": "full", "scale": 1.0, "flipX": False, "anchor": "bottom", "zIndex": 1}
    m = re.search(r'"crop":\s*"(\w+)"', obj)
    if m:
        out["crop"] = m.group(1)
    m = re.search(r'"scale":\s*([0-9.]+)', obj)
    if m:
        out["scale"] = float(m.group(1))
    m = re.search(r'"flipX":\s*(true|false)', obj)
    if m:
        out["flipX"] = m.group(1) == "true"
    m = re.search(r'"anchor":\s*"(\w+)"', obj)
    if m:
        out["anchor"] = m.group(1)
    m = re.search(r'"zIndex":\s*(\d+)', obj)
    if m:
        out["zIndex"] = int(m.group(1))
    return out


def parse_extra(obj: str) -> dict:
    url = None
    m = re.search(r'url:\s*"([^"]+)"', obj)
    if m:
        url = m.group(1)
    return {"url": url}


def rooms_from_text(text: str) -> list[dict]:
    rooms = []
    matches = list(re.finditer(r'room\(\s*"([^"]+)"', text))
    for i, m in enumerate(matches):
        loc = m.group(1)
        end = matches[i + 1].start() if i + 1 < len(matches) else min(len(text), m.start() + 8000)
        chunk = text[m.start() : end]
        title_m = re.search(r'title:\s*"([^"]+)"', chunk)
        bg_m = re.search(r'background:\s*"([^"]+)"', chunk)
        if not title_m or not bg_m:
            continue
        pins = []
        for pm in PIN_RE.finditer(chunk):
            framing = parse_framing(pm.group(6))
            extra = parse_extra(pm.group(7))
            pins.append(
                {
                    "id": pm.group(1),
                    "npc": pm.group(2),
                    "label": pm.group(3),
                    "x": int(pm.group(4)),
                    "y": int(pm.group(5)),
                    **framing,
                    **extra,
                }
            )
        for em in ENTITY_RE.finditer(chunk):
            framing = parse_framing(em.group(7))
            pins.append(
                {
                    "id": em.group(1),
                    "npc": em.group(2),
                    "label": em.group(3),
                    "x": int(em.group(5)),
                    "y": int(em.group(6)),
                    "url": em.group(4),
                    **framing,
                }
            )
        if pins:
            rooms.append(
                {
                    "id": loc,
                    "title": title_m.group(1),
                    "bg": bg_m.group(1).replace("/clear-air/", ""),
                    "pins": pins,
                }
            )
    return rooms


def load_map_sources(use_git: str | None) -> str:
    files = ["east.ts", "fac.ts", "riv.ts", "upp.ts", "exp.ts", "und.ts"]
    chunks = []
    for f in files:
        path = f"src/projects/clear-air/map/{f}"
        if use_git:
            raw = subprocess.check_output(["git", "show", f"{use_git}:{path}"], cwd=ROOT)
            chunks.append(raw.decode())
        else:
            chunks.append((ROOT / path).read_text())
    return "\n".join(chunks)


def place_figure(canvas: Image.Image, pin: dict, cell: tuple[int, int, int, int]) -> None:
    url = pin.get("url") or ""
    rel = url.replace("/clear-air/", "")
    img_path = PUBLIC / rel
    if not img_path.exists():
        return
    fig = Image.open(img_path).convert("RGBA")
    if pin.get("flipX"):
        fig = fig.transpose(Image.FLIP_LEFT_RIGHT)

    cx, cy, cw, ch = cell
    crop = pin["crop"]
    scale = pin["scale"]
    base_w, base_h = crop_wh(crop)
    pin_w = base_w * scale
    pin_h = base_h * scale
    pin_left = pin["x"] - base_w / 2 - (pin_w - base_w) / 2
    pin_bottom = pin["y"]

    vis = visible_fraction(crop, url)
    zoom = crop_zoom(crop)
    clip_w_pct = pin_w * zoom
    if vis < 0.999:
        crop_h = int(fig.height * vis)
        fig = fig.crop((0, 0, fig.width, crop_h))
    aspect = fig.width / max(fig.height, 1)
    draw_w = int(cw * clip_w_pct / 100)
    draw_h = int(draw_w / max(aspect, 0.01))
    fig = fig.resize((max(1, draw_w), max(1, draw_h)), Image.Resampling.LANCZOS)

    center_x = cx + int(cw * (pin_left + pin_w / 2) / 100)
    px = center_x - draw_w // 2
    if pin.get("anchor") == "center":
        py = cy + int(ch * pin["y"] / 100) - draw_h // 2
    else:
        py = cy + int(ch * pin_bottom / 100) - draw_h
    canvas.alpha_composite(fig, (px, py))


def render_sheet(rooms: list[dict], out_path: Path, label: str) -> None:
    rooms = sorted(rooms, key=lambda r: r["id"])
    n = len(rooms)
    rows = (n + COLS - 1) // COLS
    sheet = Image.new("RGBA", (COLS * CELL_W, rows * CELL_H + 40), (24, 22, 20, 255))
    draw = ImageDraw.Draw(sheet)
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 13)
        small = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 10)
    except OSError:
        font = ImageFont.load_default()
        small = font
    draw.text(
        (12, 10),
        f"clear-air figures — {label} ({n} rooms with NPC/entity pins)",
        fill=(220, 200, 160),
        font=font,
    )

    for i, room in enumerate(rooms):
        r, c = divmod(i, COLS)
        x, y = c * CELL_W, 40 + r * CELL_H
        bg_path = PUBLIC / "bg" / Path(room["bg"]).name
        if bg_path.exists():
            bg = Image.open(bg_path).convert("RGBA").resize((CELL_W - 8, CELL_H - 48), Image.Resampling.LANCZOS)
        else:
            bg = Image.new("RGBA", (CELL_W - 8, CELL_H - 48), (40, 40, 40, 255))
        sheet.alpha_composite(bg, (x + 4, y + 4))
        cell = (x + 4, y + 4, CELL_W - 8, CELL_H - 48)
        for pin in sorted(room["pins"], key=lambda p: p.get("zIndex", 1)):
            place_figure(sheet, pin, cell)
        draw.rectangle([x + 2, y + 2, x + CELL_W - 2, y + CELL_H - 2], outline=(90, 80, 60))
        crops = ",".join(f"{p['npc'].replace('npc_','').replace('pr_ent_','')[:6]}:{p['crop']}" for p in room["pins"][:5])
        draw.text((x + 8, y + CELL_H - 40), room["id"], fill=(255, 220, 140), font=small)
        draw.text((x + 8, y + CELL_H - 26), room["title"][:42], fill=(230, 220, 200), font=small)
        draw.text((x + 8, y + CELL_H - 12), crops[:60], fill=(180, 170, 150), font=small)

    OUT.mkdir(parents=True, exist_ok=True)
    sheet.convert("RGB").save(out_path, quality=90)
    print("wrote", out_path, "rooms", n, "size", out_path.stat().st_size)


def main() -> None:
    before = rooms_from_text(load_map_sources("origin/main"))
    after = rooms_from_text(load_map_sources(None))
    render_sheet(before, OUT / "scenes_before.jpg", "before (main)")
    render_sheet(after, OUT / "scenes_after.jpg", "after (polish)")
    # Also write a host+phone strip of all after rooms as two sheets if needed
    print("before rooms", len(before), "after rooms", len(after))


if __name__ == "__main__":
    main()
