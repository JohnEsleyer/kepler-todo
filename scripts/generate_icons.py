#!/usr/bin/env python3
"""Generate the Kepler Todo app icon and desktop icon sizes.

Usage: python3 scripts/generate_icons.py
Requires: Pillow (PIL)
"""
from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"
ICONS = ASSETS / "icons"

BASE = 1024
SCALE = 4
S = BASE * SCALE


def sc(v: float) -> int:
    return int(round(v * SCALE))


def hex_rgb(value: str) -> tuple[int, int, int]:
    value = value.lstrip("#")
    return tuple(int(value[i : i + 2], 16) for i in (0, 2, 4))


def lerp(a: tuple[int, int, int], b: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def diagonal_gradient(
    size: int,
    c0: tuple[int, int, int],
    c1: tuple[int, int, int],
    c2: tuple[int, int, int] | None = None,
) -> Image.Image:
    """Three-stop diagonal gradient from top-left to bottom-right."""
    img = Image.new("RGB", (size, size))
    px = img.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * (size - 1))
            if c2 is None:
                px[x, y] = lerp(c0, c1, t)
            elif t < 0.5:
                px[x, y] = lerp(c0, c1, t * 2)
            else:
                px[x, y] = lerp(c1, c2, (t - 0.5) * 2)
    return img


def vertical_gradient(
    size: int,
    top: tuple[int, int, int],
    mid: tuple[int, int, int],
    bottom: tuple[int, int, int] | None = None,
) -> Image.Image:
    if bottom is None:
        bottom, mid = mid, top
    img = Image.new("RGB", (size, size))
    px = img.load()
    for y in range(size):
        t = y / (size - 1)
        if t < 0.5:
            c = lerp(top, mid, t * 2)
        else:
            c = lerp(mid, bottom, (t - 0.5) * 2)
        for x in range(size):
            px[x, y] = c
    return img


def radial_glow(size: int, center: tuple[float, float], radius: float, color: tuple[int, int, int], alpha: int) -> Image.Image:
    """Soft radial glow on a transparent RGBA layer."""
    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    px = layer.load()
    cx, cy = center
    for y in range(size):
        dy = y - cy
        for x in range(size):
            d = math.hypot(x - cx, dy)
            if d < radius:
                t = 1.0 - d / radius
                a = int(alpha * (t * t * (3 - 2 * t)))
                if a > 0:
                    px[x, y] = (*color, a)
    return layer


def rounded_mask(size: int, radius: float) -> Image.Image:
    mask = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(mask)
    d.rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=255)
    return mask


def ellipse_points(cx: float, cy: float, rx: float, ry: float, rot_deg: float, steps: int = 240) -> list[tuple[float, float]]:
    rot = math.radians(rot_deg)
    cr, sr = math.cos(rot), math.sin(rot)
    pts: list[tuple[float, float]] = []
    for i in range(steps + 1):
        t = 2 * math.pi * i / steps
        x = rx * math.cos(t)
        y = ry * math.sin(t)
        pts.append((cx + x * cr - y * sr, cy + x * sr + y * cr))
    return pts


def make_icon() -> Image.Image:
    size = S

    # Deep-blue cosmic gradient background.
    bg = diagonal_gradient(size, hex_rgb("#020817"), hex_rgb("#071a45"), hex_rgb("#0e2a66")).convert("RGBA")

    # Abstract nebula-like glows.
    bg.alpha_composite(radial_glow(size, (sc(250), sc(200)), sc(720), hex_rgb("#1d4ed8"), 150))
    bg.alpha_composite(radial_glow(size, (sc(840), sc(860)), sc(700), hex_rgb("#0ea5e9"), 85))
    bg.alpha_composite(radial_glow(size, (sc(540), sc(520)), sc(620), hex_rgb("#1e3a8a"), 130))

    # Abstract orbital arcs sweeping through the background.
    arcs = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ad = ImageDraw.Draw(arcs)
    arc_specs = [
        # (cx, cy, rx, ry, rotation, width, colour, alpha)
        (512, 560, 640, 230, -28, 3, hex_rgb("#60a5fa"), 105),
        (512, 560, 700, 275, -28, 2, hex_rgb("#38bdf8"), 70),
        (470, 600, 760, 360, 16, 2, hex_rgb("#818cf8"), 60),
        (520, 520, 520, 170, -28, 1.5, hex_rgb("#93c5fd"), 80),
    ]
    for cx, cy, rx, ry, rot, width, colour, alpha in arc_specs:
        pts = [(sc(x), sc(y)) for x, y in ellipse_points(cx, cy, rx, ry, rot)]
        ad.line(pts, fill=(*colour, alpha), width=max(1, sc(width)), joint="curve")
    bg.alpha_composite(arcs)

    # Soft, blurry blue orbs for depth.
    orbs = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    od = ImageDraw.Draw(orbs)
    od.ellipse((sc(90), sc(610), sc(360), sc(880)), fill=(29, 78, 216, 85))
    od.ellipse((sc(690), sc(70), sc(960), sc(340)), fill=(14, 165, 233, 70))
    orbs = orbs.filter(ImageFilter.GaussianBlur(sc(70)))
    bg.alpha_composite(orbs)

    # Star field with a few soft cross-shaped sparkles.
    stars = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    sd = ImageDraw.Draw(stars)
    star_specs = [
        (118, 150, 4.5, 180), (196, 340, 3, 120), (92, 566, 3.5, 110), (884, 150, 4.5, 170),
        (924, 404, 3.5, 130), (890, 708, 4, 140), (308, 96, 3, 110), (744, 80, 3.5, 120),
        (130, 870, 4, 130), (388, 930, 3, 90), (806, 930, 3.5, 100), (952, 560, 3, 95),
        (62, 404, 3, 95), (430, 56, 2.5, 90), (578, 966, 2.5, 80), (960, 250, 2.5, 90),
    ]
    for x, y, r, a in star_specs:
        sd.ellipse((sc(x - r), sc(y - r), sc(x + r), sc(y + r)), fill=(219, 234, 254, a))
    # Two restrained four-point sparkles.
    for x, y, length, a in [(812, 232, 22, 165), (168, 756, 14, 120)]:
        sd.line([(sc(x - length), sc(y)), (sc(x + length), sc(y))], fill=(224, 242, 254, a), width=sc(3))
        sd.line([(sc(x), sc(y - length)), (sc(x), sc(y + length))], fill=(224, 242, 254, a), width=sc(3))
    bg.alpha_composite(stars)

    # ---- Yellow checkmark ----
    check_pts = [(sc(318), sc(520)), (sc(458), sc(660)), (sc(706), sc(372))]
    stroke = sc(96)

    def draw_check(layer: Image.Image, offset_y: int = 0, width_scale: float = 1.0) -> None:
        d = ImageDraw.Draw(layer)
        w = int(stroke * width_scale)
        pts = [(x, y + offset_y) for x, y in check_pts]
        d.line(pts, fill=255, width=w, joint="curve")
        for x, y in pts:
            r = w // 2
            d.ellipse((x - r, y - r, x + r, y + r), fill=255)

    # Warm ambient glow behind the check.
    glow_mask = Image.new("L", (size, size), 0)
    draw_check(glow_mask, width_scale=1.45)
    glow_rgb = Image.new("RGBA", (size, size), (250, 204, 21, 0))
    glow_rgb.putalpha(glow_mask.point(lambda v: int(v * 0.5)))
    glow_blur = glow_rgb.filter(ImageFilter.GaussianBlur(sc(54)))
    bg.alpha_composite(glow_blur)
    glow_blur2 = glow_rgb.filter(ImageFilter.GaussianBlur(sc(16)))
    bg.alpha_composite(glow_blur2)

    # Drop shadow for definition.
    shadow_mask = Image.new("L", (size, size), 0)
    draw_check(shadow_mask, offset_y=sc(18), width_scale=1.0)
    shadow = Image.new("RGBA", (size, size), (1, 5, 18, 0))
    shadow.putalpha(shadow_mask.point(lambda v: int(v * 0.6)))
    shadow = shadow.filter(ImageFilter.GaussianBlur(sc(18)))
    bg.alpha_composite(shadow)

    # Gold/yellow gradient body of the checkmark.
    check_mask = Image.new("L", (size, size), 0)
    draw_check(check_mask, width_scale=1.0)
    check_grad = vertical_gradient(size, hex_rgb("#fef08a"), hex_rgb("#fde047"), hex_rgb("#f59e0b")).convert("RGBA")
    # The gradient is painted through the anti-aliased check mask.
    bg.paste(check_grad, (0, 0), check_mask)

    # Subtle glossy highlight along the upper half of the stroke.
    highlight_mask = Image.new("L", (size, size), 0)
    draw_check(highlight_mask, offset_y=-sc(8), width_scale=0.38)
    highlight = Image.new("RGBA", (size, size), (254, 249, 195, 0))
    highlight.putalpha(highlight_mask.point(lambda v: int(v * 0.55)))
    highlight = highlight.filter(ImageFilter.GaussianBlur(sc(4)))
    # Clip the highlight to the checkmark shape.
    clipped = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    clipped.paste(highlight, (0, 0), check_mask)
    bg.alpha_composite(clipped)

    # Inner edge definition around the check.
    edge = check_mask.filter(ImageFilter.FIND_EDGES)
    edge_rgba = Image.new("RGBA", (size, size), (255, 251, 235, 0))
    edge_rgba.putalpha(edge.point(lambda v: int(v * 0.45)))
    bg.alpha_composite(edge_rgba)

    # Outer rim highlight for a polished app-icon edge.
    outer_rim = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    rd = ImageDraw.Draw(outer_rim)
    rd.rounded_rectangle((sc(5), sc(5), size - sc(5), size - sc(5)), radius=sc(226), outline=(147, 197, 253, 80), width=sc(5))
    bg.alpha_composite(outer_rim)

    # Clip to rounded-square silhouette.
    mask = rounded_mask(size, sc(230))
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(bg, (0, 0), mask)
    return out.resize((BASE, BASE), Image.LANCZOS)


def main() -> None:
    ASSETS.mkdir(parents=True, exist_ok=True)
    ICONS.mkdir(parents=True, exist_ok=True)
    icon = make_icon()
    icon.save(ASSETS / "icon.png", optimize=True)
    for size in (16, 24, 32, 48, 64, 128, 256, 512):
        icon.resize((size, size), Image.LANCZOS).save(ICONS / f"kepler-todo-{size}.png", optimize=True)
    print(f"Wrote {ASSETS / 'icon.png'} and {len(list(ICONS.glob('*.png')))} icon sizes")


if __name__ == "__main__":
    main()
