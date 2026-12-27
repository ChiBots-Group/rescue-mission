"""Original 128px themed illustrations. No external image dependencies."""
import base64
import math
import random

KINDS = ("wall", "floor", "target", "elevator", "obstacle", "door", "zone",
         "robot", "window", "furniture", "object")

PALETTES = {
    "classic-inspired": dict(base="#a65d39", light="#d59a61", dark="#543a30",
                             metal="#a9b7b7", accent="#367fac", signal="#c83e30", floor="#b88b59"),
    "warehouse": dict(base="#637b80", light="#a4b5b4", dark="#354448",
                      metal="#83969c", accent="#e5a832", signal="#db6334", floor="#788386"),
    "garage": dict(base="#507b73", light="#91aaa0", dark="#293d3b",
                   metal="#a4b2af", accent="#d6ac46", signal="#b74539", floor="#66716d"),
    "generic-starter": dict(base="#527681", light="#90b7bd", dark="#30464d",
                            metal="#9bb2b8", accent="#e6aa51", signal="#4e9dbe", floor="#647e83"),
}


def rgb(color):
    if isinstance(color, tuple):
        return color
    return tuple(int(color[i:i + 2], 16) for i in (1, 3, 5))


def shade(color, amount):
    return tuple(max(0, min(255, round(v * amount))) for v in rgb(color))


class Canvas:
    size = 128

    def __init__(self):
        self.rows = [[(0, 0, 0, 0)] * self.size for _ in range(self.size)]

    def rect(self, x, y, w, h, color, gradient=0):
        for yy in range(max(0, int(y)), min(self.size, int(y + h))):
            c = (*shade(color, 1 - gradient * (yy - y) / max(1, h)), 255)
            for xx in range(max(0, int(x)), min(self.size, int(x + w))):
                self.rows[yy][xx] = c

    def ellipse(self, x, y, rx, ry, color):
        for yy in range(max(0, int(y - ry)), min(self.size, int(y + ry + 1))):
            extent = rx * math.sqrt(max(0, 1 - ((yy - y) / ry) ** 2))
            self.rect(x - extent, yy, extent * 2 + 1, 1, color)

    def poly(self, points, color):
        for y in range(max(0, min(p[1] for p in points)), min(self.size, max(p[1] for p in points) + 1)):
            hits = []
            for (x0, y0), (x1, y1) in zip(points, points[1:] + points[:1]):
                if min(y0, y1) <= y < max(y0, y1):
                    hits.append(x0 + (y - y0) * (x1 - x0) / (y1 - y0))
            hits.sort()
            for x0, x1 in zip(hits[::2], hits[1::2]):
                self.rect(x0, y, x1 - x0 + 1, 1, color)


def draw(theme, kind):
    c = Canvas()
    p = PALETTES[theme]
    base, light, dark, metal, accent, signal, floor = (p[k] for k in
        ("base", "light", "dark", "metal", "accent", "signal", "floor"))
    r, e, poly = c.rect, c.ellipse, c.poly
    rng = random.Random(42)
    if kind == "wall":
        r(0, 0, 128, 128, dark)
        if theme == "classic-inspired":
            for row in range(8):
                for x in range(-16 if row % 2 else 0, 128, 32):
                    tone = shade(base, rng.uniform(.88, 1.14))
                    r(x + 1, row * 16 + 1, 30, 14, tone, .17)
                    r(x + 2, row * 16 + 2, 28, 2, light)
        else:
            for y in (0, 64):
                r(1, y + 2, 126, 60, base, .13)
                r(2, y + 3, 124, 3, light)
                for x in (4, 60, 120):
                    r(x, y + 7, 3, 48, dark)
                    e(x + 1, y + 9, 2, 2, metal)
        for _ in range(240):
            x, y = rng.randrange(128), rng.randrange(128)
            col = c.rows[y][x][:3]
            r(x, y, rng.randrange(1, 4), 1, shade(col, rng.uniform(.91, 1.09)))
    elif kind == "floor":
        r(0, 0, 128, 128, floor, .1)
        for y in range(0, 128, 16 if theme == "classic-inspired" else 64):
            r(0, y, 128, 2, dark)
            r(0, y + 2, 128, 1, light)
            if theme == "classic-inspired":
                r((y * 3 + 19) % 126, y + 2, 2, 14, dark)
        for _ in range(700):
            x, y = rng.randrange(128), rng.randrange(128)
            r(x, y, rng.randrange(1, 12 if theme == "classic-inspired" else 4), 1,
              shade(floor, rng.uniform(.8, 1.13)))
        if theme == "warehouse":
            r(0, 57, 128, 5, accent)
            for x in range(0, 128, 20):
                r(x, 57, 8, 5, dark)
        elif theme == "garage":
            r(62, 0, 3, 128, shade(floor, .7))
            e(28, 91, 12, 5, shade(floor, .78))
    elif kind == "target":
        if theme != "classic-inspired":
            r(20, 48, 88, 66, dark)
            r(24, 52, 80, 58, base, .2)
            r(38, 40, 52, 14, metal)
            r(44, 43, 40, 8, dark)
            r(28, 68, 72, 8, accent)
            r(52, 79, 24, 15, light)
            return c.rows
        e(64, 113, 36, 9, dark)
        r(38, 106, 52, 8, floor, .2)
        poly([(26, 61), (102, 61), (78, 105), (50, 105)], metal)
        poly([(32, 64), (96, 64), (75, 100), (53, 100)], "#79a0ac")
        e(64, 57, 22, 25, "#d99266")
        e(61, 48, 19, 20, "#efb283")
        e(53, 48, 2, 3, dark); e(68, 48, 2, 3, dark)
        r(57, 58, 10, 2, "#b46b57")
        poly([(44, 70), (84, 70), (75, 89), (53, 89)], signal)
        r(26, 60, 76, 4, "#b9d1d4")
    elif kind == "robot":
        poly([(6, 127), (14, 70), (33, 54), (44, 65), (34, 99),
              (94, 99), (84, 65), (95, 54), (114, 70), (122, 127)], dark)
        poly([(10, 120), (19, 72), (32, 62), (40, 68), (29, 104),
              (99, 104), (88, 68), (96, 62), (109, 72), (118, 120)], signal)
        r(28, 111, 72, 17, signal, .3)
        r(42, 117, 44, 5, metal, .2)
        for x in (22, 102):
            e(x, 82, 4, 4, metal); e(x, 82, 2, 2, dark)
    elif kind in ("elevator", "door", "window"):
        r(5, 5, 118, 123, dark)
        r(9, 9, 110, 119, accent if kind != "door" else base, .22)
        r(16, 17, 96, 103, dark)
        if kind == "door":
            r(20, 21, 88, 99, base, .25)
            if theme in ("warehouse", "garage"):
                for y in range(26, 114, 10):
                    r(23, y, 82, 2, dark)
                    r(23, y + 2, 82, 2, metal)
            else:
                r(28, 29, 72, 38, light, .25)
                r(28, 73, 72, 37, light, .25)
                r(88, 66, 12, 4, metal)
        elif kind == "window":
            r(20, 21, 88, 91, "#446d83", .4)
            poly([(22, 55), (49, 23), (62, 23), (22, 73)], "#86b6c5")
            r(62, 20, 5, 94, metal); r(18, 65, 92, 5, metal)
        else:
            r(20, 21, 88, 88, base, .28)
            r(25, 23, 4, 82, metal); r(99, 23, 4, 82, metal)
            r(18, 99, 92, 18, accent, .2)
        r(7, 118, 114, 8, metal, .3)
    elif kind == "furniture":
        if theme == "warehouse":
            r(8, 15, 7, 111, dark); r(113, 15, 7, 111, dark)
            for y in (27, 67, 107):
                r(12, y, 104, 6, accent)
            for y in (34, 74):
                for x in (20, 55, 90):
                    r(x, y, 26, 31, "#ad8354", .2)
                    r(x + 10, y, 5, 30, "#d3ae78")
            return c.rows
        r(9, 101, 13, 24, dark); r(106, 101, 13, 24, dark)
        r(5, 46, 118, 59, base, .25)
        r(2, 38, 124, 13, light, .25)
        for y in (56, 76):
            r(13, y, 102, 16, dark); r(16, y + 2, 96, 12, base, .2)
            r(53, y + 5, 22, 3, metal)
    elif kind == "object":
        if theme == "garage":
            e(64, 111, 31, 10, dark)
            r(34, 35, 60, 75, base, .25)
            e(64, 35, 30, 9, metal)
            for y in (54, 91):
                r(33, y, 62, 5, dark)
            r(48, 68, 32, 16, accent)
            return c.rows
        r(25, 33, 78, 82, dark)
        r(29, 37, 70, 74, base, .3)
        r(25, 31, 78, 12, light, .25)
        r(36, 42, 7, 66, accent, .2); r(85, 42, 7, 66, accent, .2)
        r(49, 57, 30, 16, metal); r(53, 61, 22, 3, dark)
    elif kind == "obstacle":
        r(8, 32, 112, 88, dark); r(12, 36, 104, 78, base, .25)
        for x in (16, 96):
            r(x, 37, 14, 75, accent, .2)
        r(12, 72, 104, 10, light, .2)
    elif kind == "zone":
        zone_colors = {
            "classic-inspired": ("#327952", "#65a66e"), "warehouse": ("#287253", "#83ad71"),
            "garage": ("#346f57", "#70ae91"), "generic-starter": ("#286c56", "#57b18a"),
        }
        ground, stripe = zone_colors[theme]
        r(0, 0, 128, 128, ground)
        for x in range(-128, 256, 24):
            poly([(x, 0), (x + 8, 0), (x - 120, 128), (x - 128, 128)], stripe)
    else:
        raise ValueError(kind)
    return c.rows


def wall_variant(theme, number):
    c = Canvas()
    r, e, poly = c.rect, c.ellipse, c.poly
    p = PALETTES[theme]
    base, light, dark, metal, accent = (p[k] for k in ("base", "light", "dark", "metal", "accent"))
    r(0, 0, 128, 128, dark)
    r(2, 3, 124, 120, base, .23)
    r(3, 4, 122, 4, light)
    r(0, 117, 128, 11, dark)
    r(0, 116, 128, 3, metal)
    if theme == "warehouse" and number == 2:
        # Recessed loading-bay shutter.
        r(12, 15, 104, 101, dark)
        r(17, 20, 94, 94, metal, .27)
        for y in range(24, 111, 9):
            r(18, y, 92, 2, dark); r(18, y+2, 92, 2, light)
        for x in range(-8, 128, 16):
            poly([(x, 108), (x+7, 108), (x+15, 116), (x+8, 116)], accent)
    elif theme == "warehouse":
        # Industrial wall with conduit and a safety stripe.
        for x in (5, 62, 119):
            r(x, 8, 4, 108, dark); r(x+1, 8, 2, 108, metal)
            for y in (14, 55, 106): e(x+2, y, 2, 2, light)
        r(0, 77, 128, 12, accent)
        for x in range(-8, 128, 16):
            poly([(x, 77), (x+7, 77), (x+15, 89), (x+8, 89)], dark)
        r(20, 23, 33, 24, dark); r(22, 25, 29, 20, metal)
        r(26, 29, 21, 3, accent); r(26, 35, 15, 2, dark)
    elif number == 2:
        # Workshop pegboard with hanging tools.
        r(9, 14, 110, 91, dark); r(13, 18, 102, 83, base)
        for y in range(23, 98, 7):
            for x in range(18, 112, 7): e(x, y, 1, 1, dark)
        for x in (32, 62, 92):
            r(x-3, 38, 6, 39, metal, .2)
            e(x, 38, 9, 9, metal); e(x, 34, 4, 5, dark)
            e(x, 77, 5, 5, accent)
        r(6, 103, 116, 7, metal)
    else:
        # Ribbed service panels and overhead utility pipe.
        for x in (6, 46, 86):
            r(x, 26, 36, 84, dark); r(x+2, 28, 32, 80, base, .2)
            for y in range(39, 61, 5):
                r(x+6, y, 24, 2, dark); r(x+6, y+2, 24, 1, light)
            r(x+25, 75, 4, 13, metal)
        r(0, 10, 128, 10, dark); r(0, 11, 128, 7, metal, .3)
        for x in (19, 75, 112): r(x, 9, 4, 12, accent)
    return c.rows

def encode_rows(rows, chunk, struct, zlib):
    raw = b"".join(b"\0" + bytes(v for pixel in row for v in pixel) for row in rows)
    header = struct.pack(">IIBBBBB", 128, 128, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")

def png(theme, kind, chunk, struct, zlib):
    rows = draw(theme, kind)
    raw = b"".join(b"\0" + bytes(v for pixel in row for v in pixel) for row in rows)
    header = struct.pack(">IIBBBBB", 128, 128, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")


def add_themes(catalog, chunk, struct, zlib):
    catalog["version"] = "0.2.0"
    catalog["libraries"].extend([
        {"id": "warehouse", "title": "Warehouse", "description": "Industrial storage, steel panels and safety markings."},
        {"id": "garage", "title": "Garage", "description": "Workshop panels, cabinets and equipment."},
    ])
    catalog["assets"] = []
    titles = {"wall": "Wall", "floor": "Floor", "target": "Rescue target", "elevator": "Elevator",
              "obstacle": "Obstacle", "door": "Closed door", "zone": "Safety zone", "robot": "Robot overlay",
              "window": "Window", "furniture": "Furniture", "object": "Object"}
    for theme in PALETTES:
        for kind in KINDS:
            catalog["assets"].append({
                "id": theme + "/" + kind, "library": theme, "usage": kind, "title": titles[kind],
                "width": 128, "height": 128, "mime": "image/png", "creator": "ChiBots project preview",
                "license": "Preview artwork; publication license pending ChiBots review",
                "provenance": ("Original procedural illustration. " +
                    ("Inspired by VID-001 at 00:48, 01:12, 02:00 and 03:37; see classic-artwork.md. "
                     "Details and added furnishings are interpretive." if theme == "classic-inspired"
                     else "Original themed design; illustrative and invented for playability.")),
                "data": base64.b64encode(png(theme, kind, chunk, struct, zlib)).decode("ascii"),
            })

    for theme in ("warehouse", "garage"):
        library = next(entry for entry in catalog["libraries"] if entry["id"] == theme)
        library["wallVariants"] = [theme + "/wall", theme + "/wall-2", theme + "/wall-3"]
        for number in (2, 3):
            data = encode_rows(wall_variant(theme, number), chunk, struct, zlib)
            catalog["assets"].append({
                "id": theme + "/wall-" + str(number), "library": theme, "usage": "wall",
                "title": "Wall variation " + str(number), "width": 128, "height": 128,
                "mime": "image/png", "creator": "ChiBots project preview",
                "license": "Preview artwork; publication license pending ChiBots review",
                "provenance": "Original procedural industrial illustration.",
                "data": base64.b64encode(data).decode("ascii"),
            })
