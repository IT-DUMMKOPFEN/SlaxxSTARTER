#!/usr/bin/env python3
"""Erzeugt das SlaxxSTARTER-Logo (dunkler Hintergrund wie die anderen Slaxx-Icons)."""
import math
import os
import sys

import cairocffi as cairo

OUT = os.path.join(os.path.dirname(__file__), "..", "src-tauri", "icons")


def rrect(ctx, x, y, w, h, r):
    ctx.new_sub_path()
    ctx.arc(x + w - r, y + r, r, -math.pi / 2, 0)
    ctx.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    ctx.arc(x + r, y + h - r, r, math.pi / 2, math.pi)
    ctx.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2)
    ctx.close_path()


def tile(ctx, x, y, s, c1, c2):
    g = cairo.LinearGradient(x, y, x + s, y + s)
    g.add_color_stop_rgb(0, *c1)
    g.add_color_stop_rgb(1, *c2)
    rrect(ctx, x, y, s, s, s * 0.24)
    ctx.set_source(g)
    ctx.fill()
    # Glanzkante oben
    rrect(ctx, x, y, s, s, s * 0.24)
    hl = cairo.LinearGradient(x, y, x, y + s)
    hl.add_color_stop_rgba(0, 1, 1, 1, 0.35)
    hl.add_color_stop_rgba(0.45, 1, 1, 1, 0.0)
    ctx.set_source(hl)
    ctx.fill()


def draw(size):
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, size, size)
    ctx = cairo.Context(surf)
    S = size / 1024.0
    ctx.scale(S, S)
    # Hintergrund
    rrect(ctx, 48, 48, 928, 928, 210)
    bg = cairo.LinearGradient(0, 48, 0, 976)
    bg.add_color_stop_rgb(0, 0.13, 0.14, 0.20)
    bg.add_color_stop_rgb(1, 0.05, 0.05, 0.09)
    ctx.set_source(bg)
    ctx.fill_preserve()
    ctx.set_line_width(6)
    ctx.set_source_rgba(1, 1, 1, 0.08)
    ctx.stroke()

    # Dock-Leiste
    rrect(ctx, 150, 640, 724, 170, 70)
    ctx.set_source_rgba(1, 1, 1, 0.12)
    ctx.fill_preserve()
    ctx.set_line_width(4)
    ctx.set_source_rgba(1, 1, 1, 0.18)
    ctx.stroke()

    # drei Kacheln, die mittlere per "Lupe" vergrößert
    tile(ctx, 196, 560, 190, (1.0, 0.62, 0.24), (0.93, 0.33, 0.20))
    tile(ctx, 638, 560, 190, (0.24, 0.80, 1.0), (0.20, 0.45, 0.95))
    tile(ctx, 377, 380, 270, (0.88, 0.30, 0.55), (0.55, 0.25, 0.95))

    # Laufen-Punkt unter der mittleren Kachel
    ctx.arc(512, 760, 18, 0, 2 * math.pi)
    ctx.set_source_rgba(1, 1, 1, 0.85)
    ctx.fill()

    # kleiner Start-Pfeil auf der großen Kachel
    ctx.move_to(478, 462)
    ctx.line_to(478, 568)
    ctx.line_to(566, 515)
    ctx.close_path()
    ctx.set_source_rgba(1, 1, 1, 0.95)
    ctx.fill()

    # Funkeln
    for (cx, cy, r) in [(250, 230, 14), (790, 300, 10), (700, 190, 7)]:
        ctx.arc(cx, cy, r, 0, 2 * math.pi)
        ctx.set_source_rgba(1, 1, 1, 0.55)
        ctx.fill()
    return surf


def main():
    os.makedirs(OUT, exist_ok=True)
    for name, s in [("32x32.png", 32), ("64x64.png", 64), ("128x128.png", 128),
                    ("128x128@2x.png", 256), ("icon.png", 512), ("logo-1024.png", 1024)]:
        draw(s).write_to_png(os.path.join(OUT, name))
    # Logo auch fürs Frontend
    web = os.path.join(os.path.dirname(__file__), "..", "src", "img", "logo.png")
    draw(256).write_to_png(web)
    print("Icons erzeugt in", os.path.abspath(OUT))


if __name__ == "__main__":
    sys.exit(main())
