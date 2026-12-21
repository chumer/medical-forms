#!/usr/bin/env python3
"""Write the icons in public/ from the drawing of the mark (needs rsvg-convert, e.g. `brew install librsvg`).

  python3 tools/make_icons.py

favicon.svg / favicon.ico   browser tab: the tick on a highlighter tile that fills the icon, so it
                            stays readable at 16 px on light and dark tab bars
apple-touch-icon.png        home screen on iOS (no transparency; iOS rounds the corners itself)
icon-192.png, icon-512.png  home screen elsewhere (site.webmanifest)
icon-maskable-512.png       the same for launchers that cut the icon to their own shape
"""
import struct
import subprocess
from pathlib import Path

PUBLIC = Path(__file__).resolve().parent.parent / "public"
YELLOW, BLUE = "#ffd84d", "#2540b5"
TICK = f'<path d="M8.5 16.5l5.5 5.5L24 9.5" fill="none" stroke="{BLUE}" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>'


def svg(body: str) -> str:
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">{body}</svg>\n'


TILE = svg(f'<rect x="1" y="1" width="30" height="30" rx="8" fill="{YELLOW}"/>{TICK}')
# Full bleed, the tick a little smaller: inside the safe zone of maskable icons.
BLEED = svg(f'<rect width="32" height="32" fill="{YELLOW}"/><g transform="translate(16 16) scale(0.78) translate(-16 -16)">{TICK}</g>')


def png(source: str, size: int) -> bytes:
    return subprocess.run(["rsvg-convert", "-w", str(size), "-h", str(size)], input=source.encode(), capture_output=True, check=True).stdout


def ico(images: dict[int, bytes]) -> bytes:
    """An .ico file that holds PNG images (understood by every current browser)."""
    header = struct.pack("<HHH", 0, 1, len(images))
    offset = len(header) + 16 * len(images)
    entries, data = b"", b""
    for size, image in images.items():
        entries += struct.pack("<BBBBHHII", size % 256, size % 256, 0, 0, 1, 32, len(image), offset + len(data))
        data += image
    return header + entries + data


(PUBLIC / "favicon.svg").write_text(TILE)
(PUBLIC / "favicon.ico").write_bytes(ico({size: png(TILE, size) for size in (16, 32, 48)}))
(PUBLIC / "apple-touch-icon.png").write_bytes(png(BLEED, 180))
(PUBLIC / "icon-192.png").write_bytes(png(TILE, 192))
(PUBLIC / "icon-512.png").write_bytes(png(TILE, 512))
(PUBLIC / "icon-maskable-512.png").write_bytes(png(BLEED, 512))
print("wrote", ", ".join(sorted(p.name for p in PUBLIC.iterdir())))
