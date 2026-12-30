#!/usr/bin/env python3
"""
Builds a complete, loadable ChiBots: Rescue Mission level package based on
classic Pac-Man:
  - Faithful 28x31 Pac-Man maze layout
  - Delivery zone & robot spawn at Pac-Man's start
  - 4 Power Pellet targets at the 4 classic corner power-up locations
  - Full 11-slot themed Pac-Man arcade artwork library + bonus ghost/fruit murals
  - Custom Pac-Bot MK-I robot profile with custom open/closed yellow chomp-jaw grippers
  - Uncompressed STORE-only ZIP packages matching ChiBots stage-5/6D spec exactly

Also renders preview images so we can visually inspect the map, textures,
robot grippers, and simulated first-person raycast views!
"""

import base64
import json
import math
import os
import struct
import zlib
from collections import deque

OUT_DIR = "/Users/jinx/.gemini/antigravity/scratch/pacman-rescue-level"
PREVIEW_DIR = "/Users/jinx/.gemini/antigravity/brain/8dc5cf4c-eea4-4254-814e-bb218f6a08fe"
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(PREVIEW_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Pure-Python RGBA Canvas & PNG Encoder
# ---------------------------------------------------------------------------

def clamp_byte(v):
    return 0 if v <= 0 else (255 if v >= 255 else int(v))


class Canvas:
    def __init__(self, w, h, bg=(0, 0, 0, 0)):
        self.w = w
        self.h = h
        r, g, b, a = bg
        self.buf = bytearray([r, g, b, a]) * (w * h)

    def set_px(self, x, y, color):
        if 0 <= x < self.w and 0 <= y < self.h:
            i = (y * self.w + x) * 4
            self.buf[i] = clamp_byte(color[0])
            self.buf[i + 1] = clamp_byte(color[1])
            self.buf[i + 2] = clamp_byte(color[2])
            self.buf[i + 3] = clamp_byte(color[3])

    def get_px(self, x, y):
        if 0 <= x < self.w and 0 <= y < self.h:
            i = (y * self.w + x) * 4
            return (self.buf[i], self.buf[i + 1], self.buf[i + 2], self.buf[i + 3])
        return (0, 0, 0, 0)

    def blend_px(self, x, y, color):
        if not (0 <= x < self.w and 0 <= y < self.h):
            return
        sr, sg, sb, sa = color
        if sa <= 0:
            return
        i = (y * self.w + x) * 4
        if sa >= 255:
            self.buf[i] = clamp_byte(sr)
            self.buf[i + 1] = clamp_byte(sg)
            self.buf[i + 2] = clamp_byte(sb)
            self.buf[i + 3] = 255
            return
        dr, dg, db, da = self.buf[i], self.buf[i + 1], self.buf[i + 2], self.buf[i + 3]
        alpha = sa / 255.0
        inv = 1.0 - alpha
        out_a = alpha + (da / 255.0) * inv
        if out_a <= 1e-6:
            return
        self.buf[i] = clamp_byte((sr * alpha + dr * (da / 255.0) * inv) / out_a)
        self.buf[i + 1] = clamp_byte((sg * alpha + dg * (da / 255.0) * inv) / out_a)
        self.buf[i + 2] = clamp_byte((sb * alpha + db * (da / 255.0) * inv) / out_a)
        self.buf[i + 3] = clamp_byte(out_a * 255.0)

    def fill_rect(self, x0, y0, x1, y1, color):
        for y in range(max(0, int(y0)), min(self.h, int(y1))):
            for x in range(max(0, int(x0)), min(self.w, int(x1))):
                self.blend_px(x, y, color)

    def fill_round_rect(self, x0, y0, x1, y1, r, color):
        for y in range(max(0, int(math.floor(y0))), min(self.h, int(math.ceil(y1)))):
            for x in range(max(0, int(math.floor(x0))), min(self.w, int(math.ceil(x1)))):
                cx = max(x0 + r, min(x1 - r, x + 0.5))
                cy = max(y0 + r, min(y1 - r, y + 0.5))
                d = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
                if d <= r + 0.5:
                    cov = max(0.0, min(1.0, r + 0.5 - d))
                    self.blend_px(x, y, (color[0], color[1], color[2], color[3] * cov))

    def stroke_round_rect(self, x0, y0, x1, y1, r, thickness, color):
        half = thickness / 2.0
        for y in range(max(0, int(math.floor(y0 - thickness))), min(self.h, int(math.ceil(y1 + thickness)))):
            for x in range(max(0, int(math.floor(x0 - thickness))), min(self.w, int(math.ceil(x1 + thickness)))):
                cx = max(x0 + r, min(x1 - r, x + 0.5))
                cy = max(y0 + r, min(y1 - r, y + 0.5))
                d = abs(math.hypot(x + 0.5 - cx, y + 0.5 - cy) - r)
                if x0 + r <= x + 0.5 <= x1 - r and y0 + r <= y + 0.5 <= y1 - r:
                    continue
                if d <= half + 0.7:
                    cov = max(0.0, min(1.0, (half + 0.7 - d) / 1.0))
                    self.blend_px(x, y, (color[0], color[1], color[2], color[3] * cov))

    def fill_circle(self, cx, cy, r, color):
        for y in range(max(0, int(math.floor(cy - r - 1))), min(self.h, int(math.ceil(cy + r + 1)))):
            for x in range(max(0, int(math.floor(cx - r - 1))), min(self.w, int(math.ceil(cx + r + 1)))):
                d = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
                if d <= r + 0.5:
                    cov = max(0.0, min(1.0, r + 0.5 - d))
                    self.blend_px(x, y, (color[0], color[1], color[2], color[3] * cov))

    def radial_glow(self, cx, cy, r, color, power=2.0):
        cr, cg, cb, ca = color
        for y in range(max(0, int(math.floor(cy - r))), min(self.h, int(math.ceil(cy + r)))):
            for x in range(max(0, int(math.floor(cx - r))), min(self.w, int(math.ceil(cx + r)))):
                d = math.hypot(x + 0.5 - cx, y + 0.5 - cy) / r
                if d < 1.0:
                    a = ca * ((1.0 - d) ** power)
                    self.blend_px(x, y, (cr, cg, cb, a))

    def fill_ellipse(self, cx, cy, rx, ry, color):
        for y in range(max(0, int(math.floor(cy - ry - 1))), min(self.h, int(math.ceil(cy + ry + 1)))):
            for x in range(max(0, int(math.floor(cx - rx - 1))), min(self.w, int(math.ceil(cx + rx + 1)))):
                nx = (x + 0.5 - cx) / rx
                ny = (y + 0.5 - cy) / ry
                d = math.hypot(nx, ny)
                if d <= 1.03:
                    cov = max(0.0, min(1.0, (1.03 - d) * min(rx, ry)))
                    self.blend_px(x, y, (color[0], color[1], color[2], color[3] * cov))

    def draw_line(self, x0, y0, x1, y1, thickness, color):
        dx, dy = x1 - x0, y1 - y0
        len_sq = dx * dx + dy * dy
        pad = int(math.ceil(thickness + 2))
        xmin = max(0, int(min(x0, x1)) - pad)
        xmax = min(self.w, int(max(x0, x1)) + pad)
        ymin = max(0, int(min(y0, y1)) - pad)
        ymax = min(self.h, int(max(y0, y1)) + pad)
        half = thickness / 2.0
        for y in range(ymin, ymax):
            for x in range(xmin, xmax):
                px, py = x + 0.5, y + 0.5
                t = 0.0 if len_sq == 0 else max(0.0, min(1.0, ((px - x0) * dx + (py - y0) * dy) / len_sq))
                d = math.hypot(px - (x0 + t * dx), py - (y0 + t * dy))
                if d <= half + 0.6:
                    cov = max(0.0, min(1.0, half + 0.6 - d))
                    self.blend_px(x, y, (color[0], color[1], color[2], color[3] * cov))

    def fill_poly(self, pts, color, outline=None, outline_w=2.0):
        ys = [p[1] for p in pts]
        xs = [p[0] for p in pts]
        xmin = max(0, int(math.floor(min(xs) - outline_w - 2)))
        xmax = min(self.w, int(math.ceil(max(xs) + outline_w + 2)))
        ymin = max(0, int(math.floor(min(ys) - outline_w - 2)))
        ymax = min(self.h, int(math.ceil(max(ys) + outline_w + 2)))
        n = len(pts)

        def inside(px, py):
            c = False
            j = n - 1
            for i in range(n):
                xi, yi = pts[i]
                xj, yj = pts[j]
                if ((yi > py) != (yj > py)) and (px < (xj - xi) * (py - yi) / (yj - yi + 1e-12) + xi):
                    c = not c
                j = i
            return c

        for y in range(ymin, ymax):
            for x in range(xmin, xmax):
                # 2x2 supersampling for crisp edges
                hits = 0
                for oy in (0.25, 0.75):
                    for ox in (0.25, 0.75):
                        if inside(x + ox, y + oy):
                            hits += 1
                if hits:
                    self.blend_px(x, y, (color[0], color[1], color[2], color[3] * (hits / 4.0)))
        if outline:
            for i in range(n):
                x0, y0 = pts[i]
                x1, y1 = pts[(i + 1) % n]
                self.draw_line(x0, y0, x1, y1, outline_w, outline)

    def add_scanlines(self, strength=0.14):
        for y in range(1, self.h, 2):
            for x in range(self.w):
                i = (y * self.w + x) * 4
                if self.buf[i + 3] > 0:
                    self.buf[i] = clamp_byte(self.buf[i] * (1.0 - strength))
                    self.buf[i + 1] = clamp_byte(self.buf[i + 1] * (1.0 - strength))
                    self.buf[i + 2] = clamp_byte(self.buf[i + 2] * (1.0 - strength))

    def flip_x(self):
        """Return a horizontally mirrored copy (for ChiBots north-facing walls where u runs east)."""
        out = Canvas(self.w, self.h, (0, 0, 0, 0))
        for y in range(self.h):
            for x in range(self.w):
                out.set_px(self.w - 1 - x, y, self.get_px(x, y))
        return out

    def to_png_bytes(self):
        def chunk(tag, data):
            crc = zlib.crc32(tag + data) & 0xFFFFFFFF
            return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

        raw = bytearray()
        stride = self.w * 4
        for y in range(self.h):
            raw.append(0)  # filter type 0 (None)
            raw.extend(self.buf[y * stride:(y + 1) * stride])
        ihdr = struct.pack(">IIBBBBB", self.w, self.h, 8, 6, 0, 0, 0)
        idat = zlib.compress(bytes(raw), level=9)
        return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")

    def paste(self, other, dx, dy):
        for y in range(other.h):
            for x in range(other.w):
                c = other.get_px(x, y)
                if c[3] > 0:
                    self.blend_px(dx + x, dy + y, c)


def draw_pixel_bitmap(canvas, bitmap, ox, oy, scale, palette):
    for r, row in enumerate(bitmap):
        for c, ch in enumerate(row):
            if ch in palette:
                color = palette[ch]
                canvas.fill_rect(ox + c * scale, oy + r * scale,
                                 ox + (c + 1) * scale, oy + (r + 1) * scale, color)


# Tiny crisp 5x5 arcade pixel font
FONT_5X5 = {
    "A": ["01110", "10001", "11111", "10001", "10001"],
    "B": ["11110", "10001", "11110", "10001", "11110"],
    "C": ["01111", "10000", "10000", "10000", "01111"],
    "D": ["11110", "10001", "10001", "10001", "11110"],
    "E": ["11111", "10000", "11110", "10000", "11111"],
    "F": ["11111", "10000", "11110", "10000", "10000"],
    "G": ["01111", "10000", "10111", "10001", "01111"],
    "H": ["10001", "10001", "11111", "10001", "10001"],
    "I": ["11111", "00100", "00100", "00100", "11111"],
    "K": ["10001", "10010", "11100", "10010", "10001"],
    "L": ["10000", "10000", "10000", "10000", "11111"],
    "M": ["10001", "11011", "10101", "10001", "10001"],
    "N": ["10001", "11001", "10101", "10011", "10001"],
    "O": ["01110", "10001", "10001", "10001", "01110"],
    "P": ["11110", "10001", "11110", "10000", "10000"],
    "R": ["11110", "10001", "11110", "10010", "10001"],
    "S": ["01111", "10000", "01110", "00001", "11110"],
    "T": ["11111", "00100", "00100", "00100", "00100"],
    "U": ["10001", "10001", "10001", "10001", "01110"],
    "W": ["10001", "10001", "10101", "11011", "10001"],
    "Y": ["10001", "01010", "00100", "00100", "00100"],
    "-": ["00000", "00000", "11111", "00000", "00000"],
    " ": ["00000", "00000", "00000", "00000", "00000"],
    "!": ["00100", "00100", "00100", "00000", "00100"],
    "1": ["00100", "01100", "00100", "00100", "01110"],
    "2": ["01110", "10001", "00110", "01000", "11111"],
    "3": ["11110", "00001", "01110", "00001", "11110"],
    "4": ["10010", "10010", "11111", "00010", "00010"],
    "5": ["11111", "10000", "11110", "00001", "11110"],
    "6": ["01110", "10000", "11110", "10001", "01110"],
    "7": ["11111", "00001", "00010", "00100", "00100"],
    "8": ["01110", "10001", "01110", "10001", "01110"],
    "9": ["01110", "10001", "01111", "00001", "01110"],
    "0": ["01110", "10011", "10101", "11001", "01110"],
}


def draw_text(canvas, text, cx, y, scale, color, shadow=None):
    text = text.upper()
    total_w = len(text) * 6 * scale - scale
    x = int(cx - total_w / 2)
    for ch in text:
        glyph = FONT_5X5.get(ch, FONT_5X5[" "])
        for r, row in enumerate(glyph):
            for c, bit in enumerate(row):
                if bit == "1":
                    if shadow:
                        canvas.fill_rect(x + c * scale + scale // 2, y + r * scale + scale // 2,
                                         x + (c + 1) * scale + scale // 2, y + (r + 1) * scale + scale // 2, shadow)
                    canvas.fill_rect(x + c * scale, y + r * scale,
                                     x + (c + 1) * scale, y + (r + 1) * scale, color)
        x += 6 * scale


# ---------------------------------------------------------------------------
# Pac-Man Arcade Artwork Generators
# ---------------------------------------------------------------------------

def make_wall_texture():
    """Classic double-lined glowing electric blue Pac-Man arcade maze wall."""
    cv = Canvas(128, 128, (4, 6, 26, 255))
    # Subtle deep blue vertical gradient & inner circuit panel
    for y in range(128):
        shade = 1.0 - 0.35 * abs(y - 64) / 64.0
        for x in range(128):
            r = int(5 + 8 * shade)
            g = int(10 + 16 * shade)
            b = int(34 + 34 * shade)
            cv.set_px(x, y, (r, g, b, 255))

    # Subtle diagonal retro grid inside wall panel
    for y in range(20, 108, 16):
        cv.fill_rect(18, y, 110, y + 1, (26, 54, 150, 70))
    for x in range(20, 108, 16):
        cv.fill_rect(x, 18, x + 1, 110, (26, 54, 150, 70))

    # Soft blue neon glow behind outer & inner double-rail borders
    cv.stroke_round_rect(6, 6, 122, 122, 14, 12, (28, 74, 255, 70))
    cv.stroke_round_rect(6, 6, 122, 122, 14, 6, (44, 108, 255, 255))
    cv.stroke_round_rect(6, 6, 122, 122, 14, 2.2, (140, 200, 255, 255))

    # Inner classic double-wall rail
    cv.stroke_round_rect(17, 17, 111, 111, 9, 4.5, (33, 66, 255, 255))
    cv.stroke_round_rect(17, 17, 111, 111, 9, 1.8, (110, 175, 255, 230))

    # Corner arcade bolts / rivets
    for bx, by in ((29, 29), (99, 29), (29, 99), (99, 99)):
        cv.fill_circle(bx, by, 4.0, (24, 62, 195, 255))
        cv.fill_circle(bx - 1, by - 1, 1.8, (150, 210, 255, 255))

    # Subtle glowing horizontal neon accent band along the midpoint
    cv.fill_rect(26, 61, 102, 67, (25, 65, 215, 95))
    cv.fill_rect(30, 63, 98, 65, (110, 185, 255, 130))

    # Floor & ceiling dark trim strips (gives depth in 3D corridors)
    cv.fill_rect(0, 0, 128, 4, (14, 26, 86, 255))
    cv.fill_rect(0, 124, 128, 128, (8, 14, 52, 255))
    cv.add_scanlines(0.11)
    return cv


def make_floor_texture():
    """Dark arcade cabinet floor with glowing classic Pac-Dot centered per tile."""
    cv = Canvas(128, 128, (9, 12, 34, 255))
    # Subtle grid tile border so perspective reads cleanly
    for i in range(4):
        cv.fill_rect(i, 0, i + 1, 128, (22, 32, 82, 140))
        cv.fill_rect(127 - i, 0, 128 - i, 128, (22, 32, 82, 140))
        cv.fill_rect(0, i, 128, i + 1, (22, 32, 82, 140))
        cv.fill_rect(0, 127 - i, 128, 128 - i, (22, 32, 82, 140))

    # Faint inner crosshairs
    cv.fill_rect(63, 12, 65, 116, (18, 28, 72, 95))
    cv.fill_rect(12, 63, 116, 65, (18, 28, 72, 95))

    # Glowing classic peach-cream Pac-Dot right in center (crisp & proportional)
    cv.radial_glow(64, 64, 28, (255, 200, 120, 95), power=2.0)
    cv.fill_circle(64, 64, 13, (255, 198, 152, 255))
    cv.fill_circle(64, 64, 9.5, (255, 232, 198, 255))
    cv.fill_circle(60, 60, 3.5, (255, 255, 240, 255))
    return cv


def make_zone_texture():
    """Glowing Pac-Man Start / Delivery Zone pad."""
    cv = Canvas(128, 128, (20, 36, 22, 255))
    # Arcade yellow + electric cyan glow pad
    cv.fill_rect(0, 0, 128, 128, (18, 42, 48, 255))
    # Checker dots
    for gy in range(0, 128, 32):
        for gx in range(0, 128, 32):
            if ((gx // 32) + (gy // 32)) % 2 == 0:
                cv.fill_rect(gx, gy, gx + 32, gy + 32, (28, 70, 62, 255))
    cv.radial_glow(64, 64, 60, (255, 220, 40, 175), power=1.7)
    cv.stroke_round_rect(8, 8, 120, 120, 18, 8, (255, 221, 0, 255))
    cv.stroke_round_rect(22, 22, 106, 106, 14, 5, (72, 255, 195, 255))
    cv.fill_circle(64, 64, 24, (255, 221, 0, 235))
    # Classic mini Pac-Man wedge icon in the pad center
    for y in range(36, 92):
        for x in range(36, 92):
            dx, dy = x + 0.5 - 64, y + 0.5 - 64
            if math.hypot(dx, dy) <= 22:
                ang = abs(math.atan2(dy, -dx))  # mouth facing left (west)
                if ang < 0.55:
                    cv.set_px(x, y, (14, 34, 42, 255))
    return cv


def make_power_pellet_target():
    """Oversized radiant arcade Power Pellet (Energizer) target sprite."""
    cv = Canvas(128, 128, (0, 0, 0, 0))
    # Soft outer golden-peach arcade aura
    cv.radial_glow(64, 60, 60, (255, 200, 70, 190), power=2.2)
    cv.radial_glow(64, 60, 44, (255, 235, 150, 210), power=1.8)
    # Orbiting energy sparkle pixels
    for sx, sy, sr in ((22, 34, 4), (105, 38, 4.5), (26, 92, 3.5), (102, 86, 4), (64, 14, 3.5)):
        cv.radial_glow(sx, sy, sr * 2.5, (255, 240, 130, 190), power=2.0)
        cv.fill_circle(sx, sy, sr * 0.7, (255, 255, 235, 255))

    # Crisp dark rim + bright glowing cream-gold pellet orb
    cv.fill_circle(64, 60, 34, (220, 145, 30, 255))
    cv.fill_circle(64, 60, 31, (255, 210, 118, 255))
    cv.fill_circle(64, 60, 27, (255, 232, 168, 255))
    cv.fill_circle(60, 54, 18, (255, 248, 215, 255))
    cv.fill_circle(54, 47, 9, (255, 255, 250, 255))
    # Subtle pixel-sparkle band across lower half
    cv.fill_ellipse(64, 72, 20, 7, (255, 195, 95, 90))
    return cv


def make_elevator_texture():
    """Arcade Warp Lift Gate (for library completeness / multi-floor remixing)."""
    cv = Canvas(128, 128, (14, 8, 36, 255))
    cv.stroke_round_rect(8, 8, 120, 120, 12, 7, (190, 90, 255, 255))
    cv.stroke_round_rect(18, 18, 110, 110, 8, 4, (65, 230, 255, 255))
    for y in range(28, 100, 18):
        cv.draw_line(34, y + 10, 64, y, 5, (65, 230, 255, 240))
        cv.draw_line(64, y, 94, y + 10, 5, (65, 230, 255, 240))
    draw_text(cv, "WARP", 64, 96, 2, (255, 221, 0, 255), (80, 30, 120, 200))
    cv.add_scanlines(0.14)
    return cv


def make_obstacle_texture():
    """Neon striped arcade bumper block."""
    cv = Canvas(128, 128, (16, 12, 46, 255))
    for y in range(128):
        for x in range(128):
            band = ((x + y) // 16) % 2
            if band == 0:
                cv.set_px(x, y, (255, 80, 185, 220))
            else:
                cv.set_px(x, y, (28, 40, 128, 255))
    cv.stroke_round_rect(6, 6, 122, 122, 10, 8, (40, 110, 255, 255))
    cv.stroke_round_rect(14, 14, 114, 114, 6, 3, (255, 221, 0, 255))
    cv.add_scanlines(0.14)
    return cv


def make_pink_door_texture():
    """Classic Ghost House pink gate bar on dark arcade opening."""
    cv = Canvas(128, 128, (3, 5, 18, 255))
    cv.fill_rect(0, 0, 18, 128, (33, 66, 255, 255))
    cv.fill_rect(110, 0, 128, 128, (33, 66, 255, 255))
    cv.fill_rect(16, 0, 20, 128, (130, 195, 255, 255))
    cv.fill_rect(108, 0, 112, 128, (130, 195, 255, 255))
    # Pink glowing barrier bars
    for gy in (38, 62, 86):
        cv.fill_rect(18, gy - 8, 110, gy + 8, (255, 140, 220, 80))
        cv.fill_rect(18, gy - 4, 110, gy + 4, (255, 184, 222, 255))
        cv.fill_rect(18, gy - 2, 110, gy + 1, (255, 232, 246, 255))
    cv.add_scanlines(0.12)
    return cv


def make_ghost_house_gate_half(side="left"):
    """Seamless half of the iconic double-wide Ghost House gate (left or right)."""
    cv = Canvas(128, 128, (3, 4, 16, 255))
    for y in range(68, 128):
        t = (y - 68) / 60.0
        cv.fill_rect(0, y, 128, y + 1, (int(26 * t), int(8 * t), int(46 * t), 255))

    # One glowing ghost peering out per half (Blinky on left, Inky on right)
    ex, ey = (76, 82) if side == "left" else (52, 82)
    aura = (255, 45, 45, 78) if side == "left" else (0, 235, 255, 78)
    cv.radial_glow(ex, ey + 6, 30, aura, power=1.9)
    # Soft silhouette of peeking ghost head
    body_c = (255, 45, 45, 145) if side == "left" else (24, 224, 255, 145)
    cv.fill_ellipse(ex, ey + 14, 22, 26, body_c)
    cv.fill_rect(ex - 22, ey + 14, ex + 22, ey + 44, body_c)
    for ox in (-9, 9):
        cv.fill_ellipse(ex + ox, ey, 6.5, 8.5, (255, 255, 255, 255))
        cv.fill_circle(ex + ox + (1.5 if side == "left" else -1.5), ey + 1.0, 3.2, (30, 68, 255, 255))

    # Top glowing neon blue lintel
    cv.fill_rect(0, 0, 128, 18, (33, 66, 255, 255))
    cv.fill_rect(0, 16, 128, 20, (135, 200, 255, 255))

    # Outer pillar only on the outer side so the two halves merge seamlessly!
    if side == "left":
        cv.fill_rect(0, 0, 16, 128, (33, 66, 255, 255))
        cv.fill_rect(14, 18, 18, 128, (135, 200, 255, 255))
        bar_x0, bar_x1 = 16, 128
    else:
        cv.fill_rect(112, 0, 128, 128, (33, 66, 255, 255))
        cv.fill_rect(110, 18, 114, 128, (135, 200, 255, 255))
        bar_x0, bar_x1 = 0, 112
    # Glowing yellow arcade trim dots across lintel (never mirrors!)
    for lx in range(bar_x0 + 14, bar_x1 - 6, 22):
        cv.fill_circle(lx, 9, 3.2, (255, 221, 0, 255))

    # Iconic bright pink horizontal Ghost House gate bar!
    cv.fill_rect(bar_x0, 38, bar_x1, 58, (255, 110, 205, 95))
    cv.fill_rect(bar_x0, 43, bar_x1, 53, (255, 184, 222, 255))
    cv.fill_rect(bar_x0, 45, bar_x1, 49, (255, 236, 248, 255))

    # Subtle vertical energy bars below the gate
    for vx in range(bar_x0 + 12, bar_x1 - 4, 20):
        cv.fill_rect(vx, 53, vx + 2, 126, (255, 184, 222, 85))

    cv.add_scanlines(0.12)
    return cv


def make_warp_tunnel_texture():
    """Swirling cyan/magenta retro Warp Tunnel portal at both maze tunnel ends."""
    cv = Canvas(128, 128, (2, 3, 14, 255))
    # Concentric hypnotic neon tunnel rings
    rings = [
        (58, (33, 66, 255, 255)),
        (48, (0, 210, 255, 240)),
        (38, (140, 60, 255, 220)),
        (28, (255, 100, 220, 200)),
        (18, (80, 250, 255, 220)),
        (9, (255, 255, 255, 255)),
    ]
    for r, col in rings:
        cv.radial_glow(64, 64, r + 6, (col[0], col[1], col[2], 95), power=2.0)
        for deg in range(0, 360, 2):
            rad = math.radians(deg)
            x = 64 + math.cos(rad) * r
            y = 64 + math.sin(rad) * r
            cv.fill_circle(x, y, 2.2, col)
    # Stars inside tunnel
    for sx, sy in ((22, 24), (104, 22), (18, 96), (110, 92), (38, 110), (88, 108)):
        cv.fill_circle(sx, sy, 2.0, (220, 245, 255, 255))
    cv.stroke_round_rect(4, 4, 124, 124, 10, 6, (44, 108, 255, 255))
    draw_text(cv, "TUNNEL", 64, 10, 2, (255, 221, 0, 255), (0, 0, 0, 220))
    cv.add_scanlines(0.12)
    return cv


def make_cherry_sprite():
    """Classic twin arcade red Bonus Cherries (transparent PNG)."""
    cv = Canvas(128, 128, (0, 0, 0, 0))
    cv.radial_glow(64, 72, 54, (255, 50, 70, 95), power=2.2)
    # Green stems meeting at top right
    cv.draw_line(40, 66, 72, 22, 6.5, (28, 196, 56, 255))
    cv.draw_line(86, 76, 72, 22, 6.5, (28, 196, 56, 255))
    cv.draw_line(70, 22, 82, 20, 7, (62, 232, 86, 255))
    # Tiny bright leaf highlight
    cv.draw_line(41, 64, 68, 26, 2.5, (128, 255, 140, 220))
    # Left & right glossy red cherries with dark outline
    for cx, cy in ((40, 76), (84, 86)):
        cv.fill_circle(cx, cy, 25, (72, 6, 16, 255))
        cv.fill_circle(cx, cy, 22, (238, 24, 42, 255))
        cv.fill_circle(cx - 4, cy - 5, 14, (255, 62, 72, 255))
        # Crisp retro pixel highlight
        cv.fill_circle(cx - 8, cy - 8, 5.5, (255, 235, 238, 255))
        cv.fill_rect(cx - 4, cy - 2, cx - 1, cy + 1, (255, 255, 255, 240))
    return cv


def make_cherry_plaque():
    """Neon arcade BONUS cherry mural facing Pac-Man's start corridor."""
    cv = Canvas(128, 128, (6, 8, 28, 255))
    cv.stroke_round_rect(6, 6, 122, 122, 12, 6, (255, 221, 0, 255))
    cv.stroke_round_rect(14, 14, 114, 114, 8, 3, (255, 64, 96, 255))
    # Scaled-down cherry centered
    cherry = make_cherry_sprite()
    for y in range(68):
        for x in range(68):
            sx = min(127, int(x * 128 / 68))
            sy = min(127, int(y * 128 / 68))
            col = cherry.get_px(sx, sy)
            if col[3] > 0:
                cv.blend_px(30 + x, 20 + y, col)
    draw_text(cv, "BONUS", 64, 94, 3, (255, 221, 0, 255), (120, 20, 30, 220))
    cv.add_scanlines(0.12)
    return cv


def make_arcade_furniture():
    """Retro arcade fruit pedestal billboard (transparent PNG)."""
    cv = Canvas(128, 128, (0, 0, 0, 0))
    # Pedestal base
    cv.fill_round_rect(28, 86, 100, 120, 8, (26, 46, 140, 255))
    cv.stroke_round_rect(28, 86, 100, 120, 8, 4, (90, 180, 255, 255))
    cv.fill_rect(42, 64, 86, 88, (33, 66, 255, 255))
    cv.fill_rect(34, 58, 94, 68, (255, 221, 0, 255))
    # Floating cherry icon on top
    cherry = make_cherry_sprite()
    for y in range(54):
        for x in range(54):
            sx = min(127, int(x * 128 / 54))
            sy = min(127, int(y * 128 / 54))
            col = cherry.get_px(sx, sy)
            if col[3] > 0:
                cv.blend_px(37 + x, 8 + y, col)
    return cv


GHOST_BITMAP = [
    ".....1111.....",
    "...11111111...",
    "..1111111111..",
    ".111WW111WW11.",
    ".11WWWW1WWWW1.",
    ".11WWBB1WWBB1.",
    ".111WW111WW11.",
    ".111111111111.",
    ".111111111111.",
    ".111111111111.",
    ".111111111111.",
    ".111111111111.",
    ".11.111111.11.",
    ".1...1111...1.",
]


def make_ghost_mural(body_color, name):
    """Retro glowing Pac-Man Ghost mural framed as an arcade wall screen."""
    cv = Canvas(128, 128, (5, 8, 26, 255))
    cv.radial_glow(64, 56, 56, (body_color[0], body_color[1], body_color[2], 95), power=2.0)
    cv.stroke_round_rect(6, 6, 122, 122, 12, 6, (body_color[0], body_color[1], body_color[2], 255))
    cv.stroke_round_rect(13, 13, 115, 115, 8, 2.5, (180, 215, 255, 190))
    pal = {
        "1": (body_color[0], body_color[1], body_color[2], 255),
        "W": (255, 255, 255, 255),
        "B": (32, 64, 255, 255),
    }
    scale = 5
    bw = len(GHOST_BITMAP[0]) * scale
    draw_pixel_bitmap(cv, GHOST_BITMAP, (128 - bw) // 2, 18, scale, pal)
    draw_text(cv, name, 64, 96, 2, (255, 255, 255, 255), (body_color[0], body_color[1], body_color[2], 200))
    cv.add_scanlines(0.12)
    return cv


def make_pacbot_nose():
    """Pac-Bot MK-I yellow arcade rover chassis nose (256x160 transparent)."""
    cv = Canvas(256, 160, (0, 0, 0, 0))
    # Main rounded Pac-Man yellow hood
    hood = [(16, 160), (42, 108), (78, 86), (178, 86), (214, 108), (240, 160)]
    cv.fill_poly(hood, (242, 196, 8, 255), outline=(18, 24, 72, 255), outline_w=5)
    # Bright glossy top deck plate
    top = [(54, 112), (82, 92), (174, 92), (202, 112), (190, 148), (66, 148)]
    cv.fill_poly(top, (255, 224, 24, 255), outline=(180, 130, 0, 220), outline_w=2.5)
    # Specular highlight bar
    cv.fill_round_rect(86, 98, 170, 110, 5, (255, 250, 165, 220))
    # Dark navy arcade visor strip
    cv.fill_round_rect(64, 122, 192, 144, 6, (10, 16, 48, 255))
    cv.stroke_round_rect(64, 122, 192, 144, 6, 2.5, (58, 125, 255, 255))
    # Corner glowing blue headlights
    for hx in (46, 210):
        cv.radial_glow(hx, 124, 16, (65, 200, 255, 200), power=2.0)
        cv.fill_circle(hx, 124, 6.5, (140, 235, 255, 255))
        cv.fill_circle(hx, 124, 3.2, (255, 255, 255, 255))
    # Retro LED name on visor
    draw_text(cv, "PAC-BOT", 128, 128, 2, (255, 221, 0, 255), (20, 40, 120, 200))
    return cv


def make_pacbot_gripper(closed=False):
    """Custom Pac-Bot Yellow Arcade Chomp-Jaw Gripper (384x224 transparent)."""
    cv = Canvas(384, 224, (0, 0, 0, 0))
    tip = 152 if closed else 118  # mirror distance from center (192)
    outline = (16, 22, 64, 255)
    arm_yellow = (232, 182, 8, 255)
    jaw_yellow = (255, 222, 18, 255)
    pad_blue = (36, 98, 255, 255)
    pad_glow = (120, 215, 255, 255)

    for sign in (-1, 1):
        cx = 192
        def px(dx):
            return cx + sign * dx

        # Lower curved mechanical arm housing positioned wide to frame PAC-BOT visor
        arm = [(px(176), 224), (px(164), 156), (px(126), 116), (px(106), 132), (px(138), 174), (px(146), 224)]
        cv.fill_poly(arm, arm_yellow, outline=outline, outline_w=4.5)

        # Upper iconic Pac-Man yellow chomp-jaw blade
        tip_dx = 192 - tip
        jaw = [
            (px(126), 118),
            (px(104), 96),
            (px(tip_dx + 14), 86),
            (px(tip_dx + 2), 100),
            (px(tip_dx + 16), 116),
            (px(108), 134),
        ]
        cv.fill_poly(jaw, jaw_yellow, outline=outline, outline_w=4.5)

        # Glowing inner neon-blue grip cushion
        pad = [
            (px(tip_dx + 16), 92),
            (px(tip_dx + 0), 98),
            (px(tip_dx + 0), 116),
            (px(tip_dx + 14), 116),
        ]
        cv.fill_poly(pad, pad_blue, outline=pad_glow, outline_w=2.0)

        # Glossy yellow highlight slash on blade
        cv.draw_line(px(110), 102, px(tip_dx + 20), 94, 3.0, (255, 252, 175, 230))

        # Joint pivot rivet with electric blue center
        cv.fill_circle(px(122), 124, 11, outline)
        cv.fill_circle(px(122), 124, 8.5, (255, 232, 60, 255))
        cv.fill_circle(px(122), 124, 4.0, (56, 138, 255, 255))
    return cv


# ---------------------------------------------------------------------------
# Faithful 28 x 31 Classic Pac-Man Maze
# ---------------------------------------------------------------------------
# Row 12 cols 13..14 are '0' so the closed-door Ghost House Gate fixtures turn them into walls.
# Row 14 cols 0 & 27 are '0' so the closed-door Warp Tunnel Portal fixtures turn them into portal walls.
PACMAN_TILES = [
    "1111111111111111111111111111",  # 0
    "1000000000000110000000000001",  # 1
    "1011110111110110111110111101",  # 2
    "1011110111110110111110111101",  # 3  <- Power pellets at (1,3) & (26,3)
    "1011110111110110111110111101",  # 4
    "1000000000000000000000000001",  # 5
    "1011110110111111110110111101",  # 6
    "1011110110111111110110111101",  # 7
    "1000000110000110000110000001",  # 8
    "1111110111110110111110111111",  # 9
    "1111110111110110111110111111",  # 10
    "1111110110000000000110111111",  # 11 <- Ghost murals mounted on y=12 north faces
    "1111110110111001110110111111",  # 12 <- Ghost house gate at (13,12) & (14,12)
    "1111110110100000010110111111",  # 13
    "0000000000100000010000000000",  # 14 <- Warp tunnel portals at (0,14) & (27,14)
    "1111110110100000010110111111",  # 15
    "1111110110111111110110111111",  # 16
    "1111110110000000000110111111",  # 17 <- Bonus cherry plaque at y=18 north face
    "1111110110111111110110111111",  # 18
    "1111110110111111110110111111",  # 19
    "1000000000000110000000000001",  # 20
    "1011110111110110111110111101",  # 21
    "1011110111110110111110111101",  # 22
    "1000110000000000000000110001",  # 23 <- Power pellets at (1,23) & (26,23); Start/Zone at (14.0, 23.5)
    "1110110110111111110110110111",  # 24
    "1110110110111111110110110111",  # 25
    "1000000110000110000110000001",  # 26
    "1011111111110110111111111101",  # 27
    "1011111111110110111111111101",  # 28
    "1000000000000000000000000001",  # 29
    "1111111111111111111111111111",  # 30
]


# ---------------------------------------------------------------------------
# Uncompressed STORE-only ZIP Writer (exact match to ChiBots mission-zip.js)
# ---------------------------------------------------------------------------

def write_store_zip(entries):
    """entries: list of (path_str, bytes_data)."""
    local_parts = []
    central_parts = []
    offset = 0
    for path, data in entries:
        name = path.encode("utf-8")
        crc = zlib.crc32(data) & 0xFFFFFFFF
        length = len(data)
        local_header = struct.pack(
            "<IHHHHHIIIHH",
            0x04034B50, 20, 0, 0, 0, 33, crc, length, length, len(name), 0
        ) + name
        local_parts.append(local_header)
        local_parts.append(data)

        central_header = struct.pack(
            "<IHHHHHHIIIHHHHHII",
            0x02014B50, 20, 20, 0, 0, 0, 33, crc, length, length, len(name), 0, 0, 0, 0, 0, offset
        ) + name
        central_parts.append(central_header)
        offset += len(local_header) + length

    central_bytes = b"".join(central_parts)
    eocd = struct.pack(
        "<IHHHHIIH",
        0x06054B50, 0, 0, len(entries), len(entries), len(central_bytes), offset, 0
    )
    return b"".join(local_parts) + central_bytes + eocd


# ---------------------------------------------------------------------------
# Validation & Preview Renderer
# ---------------------------------------------------------------------------

def apply_fixtures_and_check(mission):
    tiles = [list(r) for r in mission["floors"][0]["tiles"]]
    render_tiles = [list(r) for r in mission["floors"][0]["tiles"]]
    w, h = len(tiles[0]), len(tiles)
    assert all(len(r) == w for r in tiles), "Non-rectangular grid"
    assert 3 <= w <= 32 and 3 <= h <= 32, f"Invalid grid size {w}x{h}"

    obstacle_tiles = set()
    obstacle_art = {}
    for fx in mission["fixtures"]:
        x, y = fx["x"], fx["y"]
        col, row = int(math.floor(x)), int(math.floor(y))
        assert tiles[row][col] == "0", f"Fixture {fx['id']} placed on wall ({col},{row})"
        if fx["type"] in ("obstacle", "closed-door", "furniture", "object"):
            obstacle_tiles.add((col, row))
            if "artworkRef" in fx:
                obstacle_art[(col, row)] = fx["artworkRef"]
            tiles[row][col] = "1"
            if fx["type"] in ("obstacle", "closed-door"):
                render_tiles[row][col] = "1"

    def clear_at(x, y, r):
        for dx, dy in ((-r, -r), (-r, r), (r, -r), (r, r), (0, 0)):
            cx, cy = int(math.floor(x + dx)), int(math.floor(y + dy))
            if cy < 0 or cy >= h or cx < 0 or cx >= w or tiles[cy][cx] != "0":
                return False
        return True

    robot = mission["customRobots"][0]
    rad = robot["radius"]
    sp = mission["spawn"]
    assert clear_at(sp["x"], sp["y"], rad), "Robot spawn blocked!"
    zn = mission["zone"]
    assert clear_at(zn["x"], zn["y"], 0), "Zone blocked!"

    # BFS reachability from spawn cell
    start = (int(math.floor(sp["x"])), int(math.floor(sp["y"])))
    visited = {start}
    q = deque([start])
    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
            if 0 <= nx < w and 0 <= ny < h and (nx, ny) not in visited and tiles[ny][nx] == "0":
                visited.add((nx, ny))
                q.append((nx, ny))

    for t in mission["targets"]:
        tc = (int(math.floor(t["x"])), int(math.floor(t["y"])))
        assert clear_at(t["x"], t["y"], 0), f"Target {t['id']} blocked!"
        assert tc in visited, f"Target {t['id']} unreachable from spawn!"

    # Check wallSurface assignment matches engine priority
    wall_surfaces = {}
    dirs = [(1, 0, "west"), (0, 1, "north"), (-1, 0, "east"), (0, -1, "south")]
    for fx in mission["fixtures"]:
        if fx["type"] in ("door", "window"):
            ix, iy = int(math.floor(fx["x"])), int(math.floor(fx["y"]))
            key = None
            for dist in range(1, max(w, h) + 1):
                for dx, dy, face in dirs:
                    xx, yy = ix + dx * dist, iy + dy * dist
                    if 0 <= yy < h and 0 <= xx < w and render_tiles[yy][xx] == "1":
                        key = (xx, yy, face)
                        break
                if key:
                    break
            assert key is not None, f"No wall surface for {fx['id']}"
            assert key not in wall_surfaces, f"Duplicate wall surface {key} for {fx['id']}"
            wall_surfaces[key] = fx
            print(f"  Wall surface: {fx['id']:16s} -> {key[0]}:{key[1]}:{key[2]}")

    print(f"BFS verified: {len(visited)} reachable open cells, all {len(mission['targets'])} targets reachable!")
    return tiles, render_tiles, obstacle_tiles, obstacle_art, wall_surfaces


def render_topdown_preview(mission, tiles, obstacle_tiles):
    cell = 16
    w, h = len(tiles[0]), len(tiles)
    cv = Canvas(w * cell, h * cell, (4, 6, 20, 255))
    for y in range(h):
        for x in range(w):
            x0, y0 = x * cell, y * cell
            if (x, y) in obstacle_tiles:
                cv.fill_rect(x0, y0, x0 + cell, y0 + cell, (255, 130, 200, 255))
            elif tiles[y][x] == "1":
                cv.fill_rect(x0 + 1, y0 + 1, x0 + cell - 1, y0 + cell - 1, (22, 48, 175, 255))
                cv.stroke_round_rect(x0 + 1, y0 + 1, x0 + cell - 1, y0 + cell - 1, 2, 1.2, (88, 160, 255, 255))
            else:
                cv.fill_rect(x0, y0, x0 + cell, y0 + cell, (8, 11, 30, 255))
                cv.fill_circle(x0 + cell / 2, y0 + cell / 2, 1.6, (255, 210, 150, 200))

    # Draw zone
    zn = mission["zone"]
    cv.fill_circle(zn["x"] * cell, zn["y"] * cell, zn["radius"] * cell, (70, 255, 170, 95))
    cv.stroke_round_rect((zn["x"] - zn["radius"]) * cell, (zn["y"] - zn["radius"]) * cell,
                         (zn["x"] + zn["radius"]) * cell, (zn["y"] + zn["radius"]) * cell,
                         zn["radius"] * cell, 2.0, (70, 255, 170, 255))

    # Draw power pellet targets
    for t in mission["targets"]:
        cv.radial_glow(t["x"] * cell, t["y"] * cell, 12, (255, 220, 90, 180), power=1.8)
        cv.fill_circle(t["x"] * cell, t["y"] * cell, 5.5, (255, 240, 180, 255))

    # Draw Pac-Bot spawn
    sp = mission["spawn"]
    cv.fill_circle(sp["x"] * cell, sp["y"] * cell, 5.0, (255, 221, 0, 255))
    return cv


def render_artwork_sheet(art_canvases, grip_open, grip_closed):
    cols = 6
    cell = 136
    pad = 12
    items = list(art_canvases.items()) + [("grip-open", grip_open), ("grip-closed", grip_closed)]
    rows = math.ceil(len(items) / cols)
    cv = Canvas(cols * cell + pad, rows * (cell + 18) + pad, (12, 16, 36, 255))
    for idx, (label, img) in enumerate(items):
        r, c = divmod(idx, cols)
        ox = pad + c * cell
        oy = pad + r * (cell + 18)
        cv.fill_round_rect(ox, oy, ox + cell - 8, oy + cell - 8, 8, (22, 28, 56, 255))
        # Fit img inside 118x118
        max_s = 116
        scale = min(max_s / img.w, max_s / img.h)
        dw, dh = int(img.w * scale), int(img.h * scale)
        dx = ox + (cell - 8 - dw) // 2
        dy = oy + (cell - 8 - dh) // 2
        for py in range(dh):
            for px in range(dw):
                sx = min(img.w - 1, int(px / scale))
                sy = min(img.h - 1, int(py / scale))
                col = img.get_px(sx, sy)
                if col[3] > 0:
                    cv.blend_px(dx + px, dy + py, col)
        short = label.replace("art-", "A")[:10]
        draw_text(cv, short, ox + (cell - 8) // 2, oy + cell - 4, 2, (255, 221, 0, 255))
    return cv


def render_fpv_preview(pose, render_tiles, obstacle_tiles, obstacle_art, wall_surfaces,
                       mission, art_by_id, grip_img):
    """Lightweight software raycaster matching ChiBots Rescue Mission renderer."""
    W, H = 640, 360
    FOV = math.pi / 3.0
    horizon = H * 0.48
    proj = W / (2.0 * math.tan(FOV / 2.0))
    cv = Canvas(W, H, (8, 12, 32, 255))
    depth = [1e9] * W

    # Ceiling & floor base gradients
    for y in range(int(horizon)):
        t = y / max(1, horizon)
        r = int(10 + 18 * t)
        g = int(16 + 26 * t)
        b = int(38 + 44 * t)
        for x in range(W):
            cv.set_px(x, y, (r, g, b, 255))
    for y in range(int(horizon), H):
        t = (y - horizon) / max(1, H - horizon)
        r = int(20 * (1 - 0.5 * t))
        g = int(24 * (1 - 0.5 * t))
        b = int(52 * (1 - 0.4 * t))
        for x in range(W):
            cv.set_px(x, y, (r, g, b, 255))

    floor_img = art_by_id[mission["artLibraryOverrides"]["floor"]]
    zone_img = art_by_id[mission["artLibraryOverrides"]["zone"]]
    wall_img = art_by_id[mission["artLibraryOverrides"]["wall"]]
    px, py, ph = pose["x"], pose["y"], pose["heading"]
    zn = mission["zone"]

    # Floor projection (matches game's 4x3 pixel block sampler)
    cos_h, sin_h = math.cos(ph), math.sin(ph)
    for sy in range(int(math.ceil(horizon)) + 2, H, 3):
        dist = 0.5 * proj / (sy - horizon)
        for sx in range(0, W, 4):
            lateral = (sx - W / 2.0) / proj * dist
            wx = px + cos_h * dist - sin_h * lateral
            wy = py + sin_h * dist + cos_h * lateral
            in_z = math.hypot(wx - zn["x"], wy - zn["y"]) < zn["radius"]
            pic = zone_img if in_z else floor_img
            u = int((wx - math.floor(wx)) * pic.w)
            v = int((wy - math.floor(wy)) * pic.h)
            col = pic.get_px(u, v)
            cv.fill_rect(sx, sy, sx + 4, sy + 3, col)

    # DDA wall raycaster
    rows = len(render_tiles)
    cols = len(render_tiles[0])
    for x in range(0, W, 2):
        angle = ph + math.atan((x - W / 2.0) / proj)
        dx, dy = math.cos(angle), math.sin(angle)
        mx, my = int(math.floor(px)), int(math.floor(py))
        ddx = abs(1.0 / dx) if abs(dx) > 1e-9 else 1e9
        ddy = abs(1.0 / dy) if abs(dy) > 1e-9 else 1e9
        if dx < 0:
            stepx, sdx = -1, (px - mx) * ddx
        else:
            stepx, sdx = 1, (mx + 1.0 - px) * ddx
        if dy < 0:
            stepy, sdy = -1, (py - my) * ddy
        else:
            stepy, sdy = 1, (my + 1.0 - py) * ddy
        side = 0
        dist_raw = 30.0
        for _ in range(rows + cols + 4):
            if sdx < sdy:
                sdx += ddx
                mx += stepx
                side = 0
                dist_raw = sdx - ddx
            else:
                sdy += ddy
                my += stepy
                side = 1
                dist_raw = sdy - ddy
            if my < 0 or my >= rows or mx < 0 or mx >= cols or render_tiles[my][mx] == "1":
                break
        if side == 0:
            u = py + dist_raw * dy
        else:
            u = px + dist_raw * dx
        frac = u - math.floor(u)
        distance = max(0.04, dist_raw * math.cos(angle - ph))
        depth[x] = depth[x + 1] = distance
        height = proj / distance
        top = horizon - height / 2.0
        shade = max(0.24, 1.0 / (1.0 + distance * 0.14)) * (0.78 if side else 1.0)
        mat_ref = obstacle_art.get((mx, my)) if (mx, my) in obstacle_tiles else None
        mat = art_by_id[mat_ref] if mat_ref else wall_img
        face = ("west" if dx > 0 else "east") if side == 0 else ("north" if dy > 0 else "south")
        feat = wall_surfaces.get((mx, my, face))
        fpic = art_by_id.get(feat["artworkRef"]) if feat else None

        y0 = max(0, int(top))
        y1 = min(H, int(top + height))
        su = min(mat.w - 1, int(frac * mat.w))
        for sy in range(y0, y1):
            t = (sy - top) / max(1.0, height)
            sv = min(mat.h - 1, int(t * mat.h))
            col = mat.get_px(su, sv)
            if fpic and 0.12 <= frac < 0.88 and 0.13 <= t < 0.87:
                fu = min(fpic.w - 1, int(((frac - 0.12) / 0.76) * fpic.w))
                fv = min(fpic.h - 1, int(((t - 0.13) / 0.74) * fpic.h))
                col = fpic.get_px(fu, fv)
            shaded = (int(col[0] * shade), int(col[1] * shade), int(col[2] * shade), 255)
            cv.set_px(x, sy, shaded)
            cv.set_px(x + 1, sy, shaded)

    # Billboards for visible Power Pellet targets
    target_img = art_by_id[mission["artLibraryOverrides"]["target"]]
    sprites = sorted(mission["targets"],
                     key=lambda s: -((s["x"] - px) * cos_h + (s["y"] - py) * sin_h))
    for sp in sprites:
        ddx, ddy = sp["x"] - px, sp["y"] - py
        z = ddx * cos_h + ddy * sin_h
        if z <= 0.05:
            continue
        lateral = -ddx * sin_h + ddy * cos_h
        size = proj * 0.62 / z
        left = W / 2.0 + proj * lateral / z - size / 2.0
        bottom = horizon + proj * 0.5 / z
        for x in range(max(0, int(math.ceil(left))), min(W, int(left + size))):
            if depth[x] < z:
                continue
            u = min(target_img.w - 1, int(((x - left) / max(1.0, size)) * target_img.w))
            for y in range(max(0, int(bottom - size)), min(H, int(bottom))):
                v = min(target_img.h - 1, int(((y - (bottom - size)) / max(1.0, size)) * target_img.h))
                col = target_img.get_px(u, v)
                if col[3] > 0:
                    cv.blend_px(x, y, col)

    # Robot nose & open gripper overlay
    robot_img = art_by_id[mission["robotArtRef"]]
    rw, rh = int(W * 0.54), int(H * 0.37)
    rx, ry = int(W * 0.23), int(H * 0.63)
    for y in range(rh):
        for x in range(rw):
            sx = min(robot_img.w - 1, int(x * robot_img.w / rw))
            sy = min(robot_img.h - 1, int(y * robot_img.h / rh))
            col = robot_img.get_px(sx, sy)
            if col[3] > 0:
                cv.blend_px(rx + x, ry + y, col)
    gw, gh = int(W * 0.46), int(H * 0.35)
    gx, gy = int(W * 0.27), int(H * 0.65)
    for y in range(gh):
        for x in range(gw):
            sx = min(grip_img.w - 1, int(x * grip_img.w / gw))
            sy = min(grip_img.h - 1, int(y * grip_img.h / gh))
            col = grip_img.get_px(sx, sy)
            if col[3] > 0:
                cv.blend_px(gx + x, gy + y, col)

    # Crosshair
    cv.fill_rect(W // 2 - 10, int(horizon), W // 2 + 10, int(horizon) + 2, (255, 221, 0, 200))
    cv.fill_rect(W // 2, int(horizon) - 10, W // 2 + 2, int(horizon) + 10, (255, 221, 0, 200))
    return cv


# ---------------------------------------------------------------------------
# Main Build
# ---------------------------------------------------------------------------

def main():
    print("Generating Pac-Man themed artwork library...")
    art_specs = [
        ("art-1",  "Pac-Maze Neon Blue Wall",         make_wall_texture()),
        ("art-2",  "Arcade Pac-Dot Floor",            make_floor_texture()),
        ("art-3",  "Pac-Man Start Pad",               make_zone_texture()),
        ("art-4",  "Power Pellet Energizer",          make_power_pellet_target()),
        ("art-5",  "Arcade Warp Lift Gate",           make_elevator_texture()),
        ("art-6",  "Neon Bumper Block",               make_obstacle_texture()),
        ("art-7",  "Ghost House Pink Gate",           make_pink_door_texture()),
        ("art-8",  "Warp Tunnel Portal",              make_warp_tunnel_texture()),
        ("art-9",  "Bonus Fruit Pedestal",            make_arcade_furniture()),
        ("art-10", "Classic Arcade Cherry",           make_cherry_sprite()),
        ("art-11", "Pac-Bot Chassis Nose",            make_pacbot_nose()),
        # Flip north-facing wall murals horizontally so text reads forwards in ChiBots' raycaster
        ("art-12", "Blinky Arcade Mural",             make_ghost_mural((255, 36, 36),   "BLINKY").flip_x()),
        ("art-13", "Pinky Arcade Mural",              make_ghost_mural((255, 166, 232), "PINKY").flip_x()),
        ("art-14", "Inky Arcade Mural",               make_ghost_mural((32, 232, 255),  "INKY").flip_x()),
        ("art-15", "Clyde Arcade Mural",              make_ghost_mural((255, 168, 40),  "CLYDE").flip_x()),
        ("art-16", "Ghost House Gate Left",           make_ghost_house_gate_half("left")),
        ("art-17", "Bonus Cherry Arcade Sign",        make_cherry_plaque().flip_x()),
        ("art-18", "Ghost House Gate Right",          make_ghost_house_gate_half("right")),
    ]

    grip_open_cv = make_pacbot_gripper(closed=False)
    grip_closed_cv = make_pacbot_gripper(closed=True)
    grip_open_bytes = grip_open_cv.to_png_bytes()
    grip_closed_bytes = grip_closed_cv.to_png_bytes()
    assert len(grip_open_bytes) <= 262144 and len(grip_closed_bytes) <= 262144

    art_canvases = {short: cv for short, _, cv in art_specs}
    art_by_id = {f"user-art/{short}": cv for short, _, cv in art_specs}

    artwork_manifest = []
    artwork_files = []
    library_bundle_artwork = []

    for short, title, cv in art_specs:
        png = cv.to_png_bytes()
        assert len(png) <= 2 * 1024 * 1024
        rel_path = f"artwork/{short}.png"
        meta = {
            "id": f"user-art/{short}",
            "title": title,
            "creator": "ChiBots / gurusoft242",
            "license": "CC BY 4.0 (original procedural art; trademarks excluded)",
            "mime": "image/png",
            "extension": "png",
            "width": cv.w,
            "height": cv.h,
            "path": rel_path,
        }
        artwork_manifest.append(meta)
        artwork_files.append((rel_path, png))
        if int(short.split("-")[1]) <= 11:
            library_bundle_artwork.append({
                "id": f"user-art/{short}",
                "title": title,
                "creator": "ChiBots / gurusoft242",
                "license": "CC BY 4.0 (original procedural art; trademarks excluded)",
                "mime": "image/png",
                "extension": "png",
                "width": cv.w,
                "height": cv.h,
                "data": base64.b64encode(png).decode("ascii"),
                "path": rel_path,
            })

    # Custom Robot: Pac-Bot MK-I
    pacbot = {
        "formatVersion": 1,
        "kind": "robot",
        "id": "user-robot/robot-1",
        "title": "Pac-Bot MK-I",
        "radius": 0.18,
        "speed": 3.1,
        "turnSpeed": 3.4,
        "gripperReach": 1.15,
        "presentation": {
            "skin": "night",
            "description": "Arcade maze chaser with glowing yellow chomp-jaws.",
            "accent": "#ffdd00",
            "panel": "#162266",
            "console": "#070b24",
            "edge": "#3b6cff",
            "background": "glow",
            "gripperStyle": "claw",
            "gripperImages": {
                "open": {
                    "mime": "image/png",
                    "width": grip_open_cv.w,
                    "height": grip_open_cv.h,
                    "data": base64.b64encode(grip_open_bytes).decode("ascii"),
                },
                "closed": {
                    "mime": "image/png",
                    "width": grip_closed_cv.w,
                    "height": grip_closed_cv.h,
                    "data": base64.b64encode(grip_closed_bytes).decode("ascii"),
                },
            },
        },
    }

    mission_title = "Pac-Man Maze Rescue"
    mission_def = {
        "title": mission_title,
        "robotRef": "user-robot/robot-1",
        "allowedRobotRefs": ["user-robot/robot-1", "core/compact-rover"],
        "capacityUnits": 1,
        "elevatorTiming": {"doorSeconds": 0.3, "travelSeconds": 0.9},
        "spawn": {
            "floorId": "arcade-maze",
            "x": 14.0,
            "y": 23.5,
            "heading": math.pi,  # Facing west, just like classic Pac-Man!
        },
        "floors": [
            {
                "id": "arcade-maze",
                "label": "Pac-Man Arcade Maze",
                "tiles": PACMAN_TILES,
                "wallArtRef": "user-art/art-1",
                "floorArtRef": "user-art/art-2",
            }
        ],
        "endpoints": [],
        "zone": {
            "id": "pacman-start",
            "floorId": "arcade-maze",
            "x": 14.0,
            "y": 23.5,
            "radius": 0.72,
            "artworkRef": "user-art/art-3",
        },
        "targets": [
            {
                "id": "pellet-nw",
                "floorId": "arcade-maze",
                "x": 1.5,
                "y": 3.5,
                "units": 1,
                "definitionRef": "core/victim",
                "appearanceRef": "user-art/art-4",
            },
            {
                "id": "pellet-ne",
                "floorId": "arcade-maze",
                "x": 26.5,
                "y": 3.5,
                "units": 1,
                "definitionRef": "core/victim",
                "appearanceRef": "user-art/art-4",
            },
            {
                "id": "pellet-sw",
                "floorId": "arcade-maze",
                "x": 1.5,
                "y": 23.5,
                "units": 1,
                "definitionRef": "core/victim",
                "appearanceRef": "user-art/art-4",
            },
            {
                "id": "pellet-se",
                "floorId": "arcade-maze",
                "x": 26.5,
                "y": 23.5,
                "units": 1,
                "definitionRef": "core/victim",
                "appearanceRef": "user-art/art-4",
            },
        ],
        "fixtures": [
            # Classic double-wide Ghost House gate (turns row 12 cols 13 & 14 into solid portal doors)
            {"id": "ghost-gate-left",  "type": "closed-door", "floorId": "arcade-maze", "x": 13.5, "y": 12.5, "artworkRef": "user-art/art-16"},
            {"id": "ghost-gate-right", "type": "closed-door", "floorId": "arcade-maze", "x": 14.5, "y": 12.5, "artworkRef": "user-art/art-18"},
            # Warp tunnel glowing portal ends (closes outer col 0 & 27 of row 14)
            {"id": "warp-portal-west", "type": "closed-door", "floorId": "arcade-maze", "x": 0.5,  "y": 14.5, "artworkRef": "user-art/art-8"},
            {"id": "warp-portal-east", "type": "closed-door", "floorId": "arcade-maze", "x": 27.5, "y": 14.5, "artworkRef": "user-art/art-8"},
            # Iconic Ghost murals mounted on the Ghost House north outer wall (y=12)
            {"id": "mural-blinky", "type": "window", "floorId": "arcade-maze", "x": 11.5, "y": 11.5, "artworkRef": "user-art/art-12"},
            {"id": "mural-pinky",  "type": "window", "floorId": "arcade-maze", "x": 12.5, "y": 11.5, "artworkRef": "user-art/art-13"},
            {"id": "mural-inky",   "type": "window", "floorId": "arcade-maze", "x": 15.5, "y": 11.5, "artworkRef": "user-art/art-14"},
            {"id": "mural-clyde",  "type": "window", "floorId": "arcade-maze", "x": 16.5, "y": 11.5, "artworkRef": "user-art/art-15"},
            # Bonus Cherry plaque right below the Ghost House (where Pac-Man bonus fruit appears)
            {"id": "mural-bonus-cherry", "type": "window", "floorId": "arcade-maze", "x": 13.5, "y": 17.5, "artworkRef": "user-art/art-17"},
            # Decorative bonus items tucked safely inside the sealed Ghost House
            {"id": "ghost-house-stand",  "type": "furniture", "floorId": "arcade-maze", "x": 12.5, "y": 14.5, "artworkRef": "user-art/art-9"},
            {"id": "ghost-house-cherry", "type": "object",    "floorId": "arcade-maze", "x": 15.5, "y": 14.5, "artworkRef": "user-art/art-10"},
        ],
        "objectives": [
            {
                "id": "recover-power-pellets",
                "title": "Return all 4 Power Pellets to Start",
                "type": "rescue",
                "targets": ["pellet-nw", "pellet-ne", "pellet-sw", "pellet-se"],
                "countState": "delivered",
                "requiredCount": 4,
                "zoneId": "pacman-start",
            }
        ],
        "rules": {
            "timerMode": "count-up",
            "timeLimitSeconds": 300,
            "failOnTimeout": False,
            "missLimit": 0,
        },
        "robotArtRef": "user-art/art-11",
        "artLibraryRef": "generic-starter",
        "artLibraryOverrides": {
            "wall": "user-art/art-1",
            "floor": "user-art/art-2",
            "zone": "user-art/art-3",
            "target": "user-art/art-4",
            "elevator": "user-art/art-5",
            "obstacle": "user-art/art-6",
            "door": "user-art/art-7",
            "window": "user-art/art-8",
            "furniture": "user-art/art-9",
            "object": "user-art/art-10",
            "robot": "user-art/art-11",
        },
    }

    manifest = {
        "formatVersion": 1,
        "kind": "missionPackage",
        "packageId": "community/pac-man-maze-rescue",
        "packageVersion": "1.0.0",
        "title": mission_title,
        "entry": "mission.json",
        "dependencies": [
            {"id": "core/foundation", "version": "0.2.0"},
            {"id": "chibots-artwork", "version": "0.2.0"},
        ],
        "artwork": artwork_manifest,
        "robots": ["robots/robot-1.json"],
    }

    # Verify with temporary customRobots attached
    check_mission = {**mission_def, "customRobots": [pacbot]}
    tiles, render_tiles, obstacle_tiles, obstacle_art, wall_surfaces = apply_fixtures_and_check(check_mission)

    # 1. Primary Deliverable: Loadable Mission ZIP
    mission_zip_entries = [
        ("manifest.json", json.dumps(manifest, indent=2).encode("utf-8")),
        ("mission.json", json.dumps(mission_def, indent=2).encode("utf-8")),
        ("robots/robot-1.json", json.dumps(pacbot, indent=2).encode("utf-8")),
    ] + artwork_files
    mission_zip_bytes = write_store_zip(mission_zip_entries)
    mission_zip_path = os.path.join(OUT_DIR, "pacman-rescue-mission.zip")
    with open(mission_zip_path, "wb") as f:
        f.write(mission_zip_bytes)

    # 2. Bonus Standalone Artwork Library ZIP (chibots-art-library-v1)
    lib_manifest = {
        "format": "chibots-art-library-v1",
        "name": "Pac-Man Arcade Theme",
        "base": "generic-starter",
        "overrides": {
            "wall": "user-art/art-1",
            "floor": "user-art/art-2",
            "zone": "user-art/art-3",
            "target": "user-art/art-4",
            "elevator": "user-art/art-5",
            "obstacle": "user-art/art-6",
            "door": "user-art/art-7",
            "window": "user-art/art-8",
            "furniture": "user-art/art-9",
            "object": "user-art/art-10",
            "robot": "user-art/art-11",
        },
        "artwork": [
            {k: v for k, v in item.items() if k != "data"}
            for item in library_bundle_artwork
        ],
    }
    lib_zip_entries = [("library.json", json.dumps(lib_manifest, indent=2).encode("utf-8"))] + [
        (p, b) for p, b in artwork_files if int(p.split("-")[1].split(".")[0]) <= 11
    ]
    lib_zip_bytes = write_store_zip(lib_zip_entries)
    lib_zip_path = os.path.join(OUT_DIR, "pacman-art-library.zip")
    with open(lib_zip_path, "wb") as f:
        f.write(lib_zip_bytes)

    # 3. Bonus Standalone Robot ZIP (chibots-robot-v1)
    robot_transfer = {"format": "chibots-robot-v1", "robot": pacbot}
    robot_zip_bytes = write_store_zip([("robot.json", json.dumps(robot_transfer, indent=2).encode("utf-8"))])
    robot_zip_path = os.path.join(OUT_DIR, "pac-bot-robot.zip")
    with open(robot_zip_path, "wb") as f:
        f.write(robot_zip_bytes)

    # Also save visual previews to artifact dir
    topdown = render_topdown_preview(check_mission, tiles, obstacle_tiles)
    with open(os.path.join(PREVIEW_DIR, "preview_topdown.png"), "wb") as f:
        f.write(topdown.to_png_bytes())

    sheet = render_artwork_sheet(art_canvases, grip_open_cv, grip_closed_cv)
    with open(os.path.join(PREVIEW_DIR, "preview_artwork.png"), "wb") as f:
        f.write(sheet.to_png_bytes())

    # View 1: Facing east along the bottom-west corridor toward Power Pellet SW?
    # Better: standing at (3.5, 23.5) facing west straight at SW Power Pellet (1.5, 23.5)
    fpv_pellet = render_fpv_preview(
        {"x": 3.5, "y": 23.5, "heading": math.pi},
        render_tiles, obstacle_tiles, obstacle_art, wall_surfaces, check_mission, art_by_id, grip_open_cv
    )
    with open(os.path.join(PREVIEW_DIR, "preview_fpv_pellet.png"), "wb") as f:
        f.write(fpv_pellet.to_png_bytes())

    # View 2: Angled view along row 11 looking at the seamless Ghost House gate + Blinky/Pinky/Inky/Clyde murals
    fpv_gate = render_fpv_preview(
        {"x": 10.6, "y": 11.4, "heading": math.radians(17)},
        render_tiles, obstacle_tiles, obstacle_art, wall_surfaces, check_mission, art_by_id, grip_open_cv
    )
    with open(os.path.join(PREVIEW_DIR, "preview_fpv_ghosthouse.png"), "wb") as f:
        f.write(fpv_gate.to_png_bytes())

    # View 3: Standing at Pac-Man spawn (14.0, 23.5) facing west inside the Start Zone
    fpv_spawn = render_fpv_preview(
        {"x": 14.0, "y": 23.5, "heading": math.pi},
        render_tiles, obstacle_tiles, obstacle_art, wall_surfaces, check_mission, art_by_id, grip_open_cv
    )
    with open(os.path.join(PREVIEW_DIR, "preview_fpv_spawn.png"), "wb") as f:
        f.write(fpv_spawn.to_png_bytes())

    print(f"Wrote {mission_zip_path} ({len(mission_zip_bytes):,} bytes)")
    print(f"Wrote {lib_zip_path} ({len(lib_zip_bytes):,} bytes)")
    print(f"Wrote {robot_zip_path} ({len(robot_zip_bytes):,} bytes)")
    print("Wrote preview PNGs to", PREVIEW_DIR)


if __name__ == "__main__":
    main()
