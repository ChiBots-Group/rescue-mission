"""Generate the original, offline PNG artwork catalog."""
import json
import struct
import zlib
from pathlib import Path
from themed_artwork import add_themes

def chunk(kind, data):
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

catalog = {
    "formatVersion": 1,
    "id": "chibots-artwork",
    "version": "0.2.0",
    "libraries": [
        {"id": "generic-starter", "title": "Generic Starter", "description": "General purpose mission artwork."},
        {"id": "classic-inspired", "title": "Classic-Inspired · provisional",
         "description": "Brick, wood and rescue hardware inspired by the historical recording."},
    ],
    "assets": [],
}
add_themes(catalog, chunk, struct, zlib)
output = Path(__file__).resolve().parents[1] / "content" / "artwork-library.json"
output.write_text(json.dumps(catalog, indent=2) + "\n", encoding="utf-8")
