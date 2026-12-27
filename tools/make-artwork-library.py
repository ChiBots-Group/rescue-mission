"""Generate original 16 × 16 RGBA artwork for the built-in preview libraries."""
import base64
import json
import struct
import zlib
from pathlib import Path

SIZE = 16
KINDS = {
    "wall": "Wall texture",
    "floor": "Floor texture",
    "target": "Rescue target",
    "elevator": "Elevator frame",
    "obstacle": "Solid obstacle",
    "door": "Decorative doorway",
    "zone": "Mission zone",
    "robot": "Robot gripper overlay",
}
PALETTES = {
    "generic-starter": ((54, 83, 91), (114, 157, 161), (236, 176, 78)),
    "classic-inspired": ((77, 69, 64), (167, 148, 117), (228, 136, 74)),
}


def pixel(kind, x, y, base, light, accent):
    if kind == "wall":
        return base if y % 4 == 0 or (x + 4 * (y // 4)) % 8 == 0 else light
    if kind == "floor":
        return base if (x // 4 + y // 4) % 2 == 0 else light
    if kind == "target":
        if (x - 7.5) ** 2 + (y - 4) ** 2 < 11:
            return light
        if 4 <= x <= 11 and 7 <= y <= 14:
            return accent if (x + y) % 4 else base
        return None
    if kind in ("elevator", "door"):
        if x in (2, 3, 12, 13) and y >= 2 or 2 <= x <= 13 and 2 <= y <= 4:
            return accent if (x + y) % 4 else light
        return None
    if kind == "obstacle":
        return light if x in (0, 15) or y in (0, 15) or abs(x - y) < 2 or abs(x + y - 15) < 2 else base
    if kind == "zone":
        return (39, 126, 80) if (x + y) % 8 < 5 else (82, 178, 112)
    if kind == "robot":
        if y >= 12 and 2 <= x <= 13 or 2 <= y <= 12 and x in (2, 3, 12, 13):
            return accent if y >= 12 else light
        return None
    raise ValueError(kind)


def chunk(kind, data):
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))


def image(kind, colors):
    rows = bytearray()
    for y in range(SIZE):
        rows.append(0)
        for x in range(SIZE):
            color = pixel(kind, x, y, *colors)
            rows.extend((*color, 255) if color else (0, 0, 0, 0))
    header = struct.pack(">IIBBBBB", SIZE, SIZE, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")


def classic_image(kind):
    """Original 16px illustrations based on the visible materials and hardware."""
    transparent = (0, 0, 0, 0)
    pixels = [[transparent for _ in range(SIZE)] for _ in range(SIZE)]
    mortar = (92, 77, 64)
    brick = (171, 98, 58)
    gold = (202, 137, 78)
    wood = (174, 132, 86)
    grain = (145, 103, 67)
    steel = (160, 178, 181)
    dark = (45, 54, 57)
    red = (192, 54, 42)
    blue = (46, 112, 164)

    def rect(x0, y0, x1, y1, color):
        for y in range(max(0, y0), min(SIZE, y1 + 1)):
            for x in range(max(0, x0), min(SIZE, x1 + 1)):
                pixels[y][x] = (*color, 255)

    if kind == "wall":
        rect(0, 0, 15, 15, mortar)
        for row in range(4):
            for x in range(-4 if row % 2 else 0, 16, 8):
                rect(x, row * 4 + 1, x + 6, row * 4 + 3, brick if row % 2 else gold)
                rect(x + 1, row * 4 + 1, x + 5, row * 4 + 1, (218, 157, 97))
    elif kind == "floor":
        rect(0, 0, 15, 15, wood)
        for y in range(0, 16, 4):
            rect(0, y, 15, y, grain)
            rect((y * 3 + 5) % 16, y + 1, (y * 3 + 5) % 16, y + 3, grain)
            rect(2, y + 2, 5, y + 2, (190, 148, 98))
            rect(10, y + 3, 13, y + 3, (159, 118, 76))
    elif kind == "target":
        rect(3, 13, 12, 14, grain)
        rect(5, 12, 10, 12, steel)
        for y in range(7, 12):
            inset = (y - 7) // 2
            rect(3 + inset, y, 12 - inset, y, (114, 158, 172))
            rect(5 + inset, y, 10 - inset, y, (190, 212, 213))
        rect(5, 5, 10, 8, (216, 121, 87))
        rect(5, 2, 10, 5, (238, 171, 121))
        rect(6, 1, 9, 2, (247, 193, 143))
        rect(6, 4, 6, 4, dark)
        rect(9, 4, 9, 4, dark)
    elif kind in ("elevator", "door"):
        color = blue if kind == "elevator" else gold
        rect(1, 1, 3, 15, dark)
        rect(12, 1, 14, 15, dark)
        rect(1, 1, 2, 14, color)
        rect(13, 1, 14, 14, color)
        rect(1, 1, 14, 3, color)
        if kind == "elevator":
            rect(3, 13, 12, 15, blue)
            rect(3, 12, 12, 12, steel)
            rect(2, 4, 2, 11, steel)
    elif kind == "obstacle":
        rect(1, 3, 14, 14, grain)
        rect(2, 4, 13, 12, wood)
        rect(2, 5, 3, 12, gold)
        rect(12, 5, 13, 12, gold)
        for y in range(5, 13):
            rect(y, y, y + 1, y, gold)
    elif kind == "zone":
        rect(0, 0, 15, 15, (38, 100, 75))
        for y in range(16):
            for x in range(16):
                if (x + y) % 8 < 3:
                    pixels[y][x] = (88, 165, 107, 255)
    elif kind == "robot":
        rect(2, 12, 13, 15, dark)
        rect(3, 13, 12, 15, red)
        rect(2, 9, 4, 13, red)
        rect(11, 9, 13, 13, red)
        rect(3, 8, 5, 10, (227, 83, 52))
        rect(10, 8, 12, 10, (227, 83, 52))
        rect(5, 14, 10, 14, steel)
    else:
        raise ValueError(kind)
    rows = b"".join(b"\x00" + bytes(channel for pixel in row for channel in pixel) for row in pixels)
    header = struct.pack(">IIBBBBB", SIZE, SIZE, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")


catalog = {
    "formatVersion": 1,
    "id": "chibots-artwork",
    "version": "0.1.0",
    "libraries": [
        {"id": "generic-starter", "title": "Generic Starter",
         "description": "Original training-course textures and sprites."},
        {"id": "classic-inspired", "title": "Classic-Inspired · provisional",
         "description": "Original preview artwork for the historical mission. Colors and details are illustrative."},
    ],
    "assets": [],
}
for library, colors in PALETTES.items():
    for kind, title in KINDS.items():
        provenance = "Original procedural pixel art made for the Stage 5 preview."
        if library == "classic-inspired":
            provenance = ("Original pixel illustration informed by VID-001 and ChiBots December 2026 "
                          "meeting recollections. Colors and shapes are interpretive. No source pixels reused.")
            references = {
                "wall": " Brick facade at 00:48.",
                "floor": " Wood surfaces at 00:48 and 03:37.",
                "target": " Doll and transparent holder at 02:00–02:48.",
                "elevator": " Blue platform and supports at 01:12 and 03:13.",
                "robot": " Red front assembly at 00:00 and 02:00.",
                "zone": " Safety-zone markings are invented for playability.",
                "door": " Brick opening at 00:48; doorway proportions are illustrative.",
                "obstacle": " Obstacle design is invented for playability.",
            }
            provenance += references[kind]
        catalog["assets"].append({
            "id": f"{library}/{kind}", "library": library, "usage": kind, "title": title,
            "width": SIZE, "height": SIZE, "mime": "image/png",
            "creator": "ChiBots project preview",
            "license": "Preview artwork; publication license pending ChiBots review",
            "provenance": provenance,
            "data": base64.b64encode(classic_image(kind) if library == "classic-inspired" else image(kind, colors)).decode("ascii"),
        })
output = Path(__file__).resolve().parents[1] / "content" / "artwork-library.json"
output.write_text(json.dumps(catalog, indent=2) + "\n", encoding="utf-8")
