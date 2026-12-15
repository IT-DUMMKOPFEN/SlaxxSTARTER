#!/usr/bin/env python3
"""Erzeugt das SlaxxSTARTER-Icon im Stil der Slaxx-Familie
(Marineblau, Sternbilder, leuchtende Mondsichel, Schwung, glänzendes Motiv, Schriftzug)."""
import math
import os
import random
import sys

import cairocffi as cairo

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "src-tauri", "icons")
WEB = os.path.join(HERE, "..", "src", "img")
FONT = "Montserrat"


def rrect(ctx, x, y, w, h, r):
    ctx.new_sub_path()
    ctx.arc(x + w - r, y + r, r, -math.pi / 2, 0)
    ctx.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    ctx.arc(x + r, y + h - r, r, math.pi / 2, math.pi)
    ctx.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2)
    ctx.close_path()


def glow_stroke(ctx, path_fn, color, width, layers=7, alpha=0.10):
    r, g, b = color
    for i in range(layers, 0, -1):
        path_fn()
        ctx.set_line_width(width + i * width * 0.9)
        ctx.set_source_rgba(r, g, b, alpha)
        ctx.stroke()
    path_fn()
    ctx.set_line_width(width)
    ctx.set_source_rgba(min(1, r + .35), min(1, g + .35), min(1, b + .2), 0.95)
    ctx.stroke()


def background(ctx, with_text=True):
    # Kachel
    rrect(ctx, 24, 24, 976, 976, 190)
    bg = cairo.LinearGradient(0, 24, 0, 1000)
    bg.add_color_stop_rgb(0, 0.075, 0.18, 0.38)
    bg.add_color_stop_rgb(0.55, 0.05, 0.12, 0.27)
    bg.add_color_stop_rgb(1, 0.03, 0.07, 0.17)
    ctx.set_source(bg)
    ctx.fill_preserve()
    ctx.save()
    ctx.clip()

    # Sterne + Sternbilder
    rnd = random.Random(64)
    for _ in range(90):
        x, y = rnd.uniform(40, 990), rnd.uniform(40, 760)
        r = rnd.choice([1.6, 2.2, 2.8, 3.6])
        ctx.arc(x, y, r, 0, 2 * math.pi)
        ctx.set_source_rgba(0.8, 0.88, 1, rnd.uniform(0.35, 0.9))
        ctx.fill()
    for pts in [[(610, 120), (700, 175), (800, 140), (880, 210)], [(120, 760), (60, 690)], [(760, 330), (880, 300), (940, 380)]]:
        ctx.move_to(*pts[0])
        for p in pts[1:]:
            ctx.line_to(*p)
        ctx.set_line_width(2)
        ctx.set_source_rgba(0.6, 0.75, 1, 0.35)
        ctx.stroke()
        for p in pts:
            ctx.arc(p[0], p[1], 4.5, 0, 2 * math.pi)
            ctx.set_source_rgba(0.85, 0.92, 1, 0.9)
            ctx.fill()

    # Mondsichel (Glow)
    ox, oy, orad = 360, 450, 300
    ix, iy, irad = 450, 400, 268
    for i in range(10, 0, -1):
        ctx.save()
        ctx.arc(ox, oy, orad + i * 6, 0, 2 * math.pi)
        ctx.clip()
        ctx.rectangle(0, 0, 1024, 1024)
        ctx.arc(ix, iy, irad - i * 4, 0, 2 * math.pi)
        ctx.set_fill_rule(cairo.FILL_RULE_EVEN_ODD)
        ctx.set_source_rgba(0.25, 0.5, 1.0, 0.035)
        ctx.fill()
        ctx.restore()
    ctx.save()
    ctx.arc(ox, oy, orad, 0, 2 * math.pi)
    ctx.clip()
    ctx.rectangle(0, 0, 1024, 1024)
    ctx.arc(ix, iy, irad, 0, 2 * math.pi)
    ctx.set_fill_rule(cairo.FILL_RULE_EVEN_ODD)
    mg = cairo.RadialGradient(260, 420, 40, 300, 460, 340)
    mg.add_color_stop_rgb(0, 0.85, 0.93, 1.0)
    mg.add_color_stop_rgb(0.5, 0.45, 0.68, 1.0)
    mg.add_color_stop_rgb(1, 0.16, 0.36, 0.92)
    ctx.set_source(mg)
    ctx.fill()
    ctx.restore()

    # Schwung unten
    def swoosh():
        ctx.move_to(70, 780)
        ctx.curve_to(300, 660, 640, 640, 960, 700)

    def swoosh2():
        ctx.move_to(120, 815)
        ctx.curve_to(380, 720, 660, 720, 930, 750)

    glow_stroke(ctx, swoosh, (0.25, 0.5, 1.0), 9)
    glow_stroke(ctx, swoosh2, (0.2, 0.42, 0.95), 5, layers=5, alpha=0.08)
    ctx.restore()

    # heller Rand
    rrect(ctx, 24, 24, 976, 976, 190)
    ctx.set_line_width(8)
    rg = cairo.LinearGradient(0, 24, 0, 1000)
    rg.add_color_stop_rgba(0, 0.75, 0.85, 1, 0.75)
    rg.add_color_stop_rgba(1, 0.45, 0.6, 0.95, 0.45)
    ctx.set_source(rg)
    ctx.stroke()

    if with_text:
        text(ctx)


def text(ctx):
    ctx.select_font_face(FONT, cairo.FONT_SLANT_ITALIC, cairo.FONT_WEIGHT_BOLD)
    size = 112
    ctx.set_font_size(size)
    w = ctx.text_extents("SlaxxSTARTER")[4]
    while w > 800:
        size -= 2
        ctx.set_font_size(size)
        w = ctx.text_extents("SlaxxSTARTER")[4]
    tri = 46
    total = tri + 22 + w
    x0 = 512 - total / 2
    y = 930
    # Dreieck (blau/rot wie bei den anderen Slaxx-Icons)
    ctx.move_to(x0, y - size * 0.62)
    ctx.line_to(x0 + tri, y - size * 0.36)
    ctx.line_to(x0, y - size * 0.10)
    ctx.close_path()
    tg = cairo.LinearGradient(x0, 0, x0 + tri, 0)
    tg.add_color_stop_rgb(0, 0.3, 0.6, 1)
    tg.add_color_stop_rgb(1, 0.95, 0.3, 0.35)
    ctx.set_source(tg)
    ctx.fill()
    tx = x0 + tri + 22
    # Schatten
    ctx.move_to(tx + 4, y + 5)
    ctx.text_path("SlaxxSTARTER")
    ctx.set_source_rgba(0, 0.03, 0.12, 0.6)
    ctx.fill()
    ctx.move_to(tx, y)
    ctx.text_path("SlaxxSTARTER")
    fg = cairo.LinearGradient(0, y - size, 0, y)
    fg.add_color_stop_rgb(0, 1, 1, 1)
    fg.add_color_stop_rgb(1, 0.82, 0.88, 0.98)
    ctx.set_source(fg)
    ctx.fill()


def rocket(ctx, cx, cy, scale, angle):
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(angle)
    ctx.scale(scale, scale)
    # Flamme
    for i, (col, ln, wd) in enumerate([((1, .45, .15), 230, 70), ((1, .7, .2), 170, 48), ((1, .95, .7), 110, 26)]):
        ctx.move_to(-wd, 150)
        ctx.curve_to(-wd * .8, 150 + ln * .6, -8, 150 + ln * .85, 0, 150 + ln)
        ctx.curve_to(8, 150 + ln * .85, wd * .8, 150 + ln * .6, wd, 150)
        ctx.close_path()
        ctx.set_source_rgba(*col, 0.9)
        ctx.fill()
    # Flossen
    for sgn in (-1, 1):
        ctx.move_to(sgn * 62, 40)
        ctx.curve_to(sgn * 150, 90, sgn * 160, 170, sgn * 150, 205)
        ctx.line_to(sgn * 70, 150)
        ctx.close_path()
        fg = cairo.LinearGradient(0, 40, 0, 205)
        fg.add_color_stop_rgb(0, 0.95, 0.35, 0.4)
        fg.add_color_stop_rgb(1, 0.65, 0.12, 0.25)
        ctx.set_source(fg)
        ctx.fill()
    # Rumpf
    ctx.move_to(0, -260)
    ctx.curve_to(110, -170, 105, 40, 75, 165)
    ctx.line_to(-75, 165)
    ctx.curve_to(-105, 40, -110, -170, 0, -260)
    ctx.close_path()
    bg = cairo.LinearGradient(-90, 0, 90, 0)
    bg.add_color_stop_rgb(0, 0.78, 0.84, 0.95)
    bg.add_color_stop_rgb(0.35, 1, 1, 1)
    bg.add_color_stop_rgb(1, 0.62, 0.7, 0.88)
    ctx.set_source(bg)
    ctx.fill_preserve()
    ctx.set_line_width(5)
    ctx.set_source_rgba(0.4, 0.5, 0.75, 0.6)
    ctx.stroke()
    # Spitze
    ctx.move_to(0, -260)
    ctx.curve_to(55, -215, 80, -170, 88, -140)
    ctx.curve_to(30, -160, -30, -160, -88, -140)
    ctx.curve_to(-80, -170, -55, -215, 0, -260)
    ctx.close_path()
    ctx.set_source_rgb(0.92, 0.3, 0.38)
    ctx.fill()
    # Bullauge
    ctx.arc(0, -40, 50, 0, 2 * math.pi)
    ctx.set_source_rgb(0.55, 0.62, 0.8)
    ctx.fill()
    ctx.arc(0, -40, 38, 0, 2 * math.pi)
    wg = cairo.RadialGradient(-12, -54, 4, 0, -40, 40)
    wg.add_color_stop_rgb(0, 0.7, 0.88, 1)
    wg.add_color_stop_rgb(1, 0.1, 0.35, 0.85)
    ctx.set_source(wg)
    ctx.fill()
    ctx.arc(-13, -54, 10, 0, 2 * math.pi)
    ctx.set_source_rgba(1, 1, 1, 0.8)
    ctx.fill()
    # Düse
    rrect(ctx, -58, 160, 116, 26, 8)
    ctx.set_source_rgb(0.45, 0.5, 0.65)
    ctx.fill()
    ctx.restore()


def draw(size, with_text=True):
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, size, size)
    ctx = cairo.Context(surf)
    ctx.scale(size / 1024.0, size / 1024.0)
    background(ctx, with_text)
    rocket(ctx, 600, 400, 0.95 if with_text else 1.05, math.radians(35))
    return surf


def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(WEB, exist_ok=True)
    for name, s in [("32x32.png", 32), ("64x64.png", 64), ("128x128.png", 128),
                    ("128x128@2x.png", 256), ("icon.png", 512), ("logo-1024.png", 1024)]:
        draw(s, with_text=s >= 128).write_to_png(os.path.join(OUT, name))
    draw(256).write_to_png(os.path.join(WEB, "logo.png"))
    print("Icons erzeugt")


if __name__ == "__main__":
    sys.exit(main())
