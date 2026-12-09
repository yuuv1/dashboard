#!/usr/bin/env python3
"""Gera os ícones raster do PWA financeiro usando apenas a biblioteca padrão."""
from pathlib import Path
import struct
import zlib

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'financeiro' / 'icons'
SIZE = 512


def rounded_rect(pixels, x0, y0, x1, y1, radius, color):
    x0, y0, x1, y1 = map(int, (x0, y0, x1, y1))
    radius = int(radius)
    width = x1 - x0
    for y in range(max(0, y0), min(SIZE, y1)):
        for x in range(max(0, x0), min(SIZE, x1)):
            cx = min(max(x, x0 + radius), x1 - radius - 1)
            cy = min(max(y, y0 + radius), y1 - radius - 1)
            if (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2:
                i = (y * SIZE + x) * 4
                pixels[i:i + 4] = bytes((*color, 255))


def circle(pixels, cx, cy, radius, color):
    r2 = radius * radius
    for y in range(max(0, cy - radius), min(SIZE, cy + radius + 1)):
        for x in range(max(0, cx - radius), min(SIZE, cx + radius + 1)):
            if (x - cx) ** 2 + (y - cy) ** 2 <= r2:
                i = (y * SIZE + x) * 4
                pixels[i:i + 4] = bytes((*color, 255))


def make_png(path):
    bg = (11, 13, 18)
    pixels = bytearray(bytes((*bg, 255)) * (SIZE * SIZE))
    rounded_rect(pixels, 38, 38, 474, 474, 96, (39, 50, 61))
    rounded_rect(pixels, 46, 46, 466, 466, 88, (18, 25, 34))

    green = (105, 226, 176)
    # Gráfico minimalista: três colunas com topo arredondado e base comum.
    for x0, x1, top in ((122, 164, 282), (215, 257, 211), (308, 350, 248)):
        rounded_rect(pixels, x0, top, x1, 367, 20, green)
        circle(pixels, (x0 + x1) // 2, top + 20, 21, green)
    rounded_rect(pixels, 122, 380, 390, 392, 6, (113, 128, 144))

    circle(pixels, 360, 153, 36, green)
    rounded_rect(pixels, 345, 148, 375, 158, 5, (8, 32, 22))
    rounded_rect(pixels, 355, 138, 365, 168, 5, (8, 32, 22))

    raw = bytearray()
    stride = SIZE * 4
    for y in range(SIZE):
        raw.append(0)  # PNG filter: None
        raw.extend(pixels[y * stride:(y + 1) * stride])

    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data) & 0xffffffff)

    png = b'\x89PNG\r\n\x1a\n'
    png += chunk(b'IHDR', struct.pack('>IIBBBBB', SIZE, SIZE, 8, 6, 0, 0, 0))
    png += chunk(b'IDAT', zlib.compress(bytes(raw), 9))
    png += chunk(b'IEND', b'')
    path.write_bytes(png)


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    master = OUT / 'icon-512.png'
    make_png(master)
    print(f'Ícone gerado: {master}')
