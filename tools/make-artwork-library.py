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
            provenance += " Provisional styling; colors and geometry are illustrative."
            if kind == "elevator":
                provenance += " The frame references an eyewitness account of an elevator button bar."
        catalog["assets"].append({
            "id": f"{library}/{kind}", "library": library, "usage": kind, "title": title,
            "width": SIZE, "height": SIZE, "mime": "image/png",
            "creator": "ChiBots project preview",
            "license": "Preview artwork; publication license pending ChiBots review",
            "provenance": provenance,
            "data": base64.b64encode(image(kind, colors)).decode("ascii"),
        })
output = Path(__file__).resolve().parents[1] / "content" / "artwork-library.json"
output.write_text(json.dumps(catalog, indent=2) + "\n", encoding="utf-8")
