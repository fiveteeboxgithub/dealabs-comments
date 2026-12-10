#!/usr/bin/env python3
"""Génère les PNG (fond transparent) de l'icône, sans dépendance. Usage : python3 make_icons.py"""
import zlib, struct

def rrect(x0, y0, x1, y1, r):
    def inside(x, y):
        if not (x0 <= x <= x1 and y0 <= y <= y1): return False
        cx = min(max(x, x0 + r), x1 - r); cy = min(max(y, y0 + r), y1 - r)
        return (x - cx) ** 2 + (y - cy) ** 2 <= r * r
    return inside

def poly(pts):
    def inside(x, y):
        c = False; n = len(pts)
        for i in range(n):
            xi, yi = pts[i]; xj, yj = pts[(i + 1) % n]
            if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi: c = not c
        return c
    return inside

def lerp(a, b, t): return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))
hexc = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
A, B = hexc("#f08a5d"), hexc("#c8573a")

bg = rrect(0, 0, 128, 128, 28)
bubble = rrect(16, 30, 112, 90, 10)
tail = poly([(70, 90), (48, 110), (48, 90)])
layers = [
    (bg, lambda x, y: lerp(A, B, (x + y) / 256)),
    (lambda x, y: bubble(x, y) or tail(x, y), lambda x, y: (255, 255, 255)),
    (rrect(30, 44, 82, 52, 4), lambda x, y: hexc("#d97757")),
    (rrect(30, 58, 66, 66, 4), lambda x, y: hexc("#e9a68f")),
    (rrect(30, 72, 52, 80, 4), lambda x, y: hexc("#f3cdbf")),
    (poly([(96, 48), (99.5, 57.5), (109, 61), (99.5, 64.5), (96, 74), (92.5, 64.5), (83, 61), (92.5, 57.5)]),
     lambda x, y: B),
]

def render(size, ss=6):
    k = 128 / size; rows = []
    for py in range(size):
        row = bytearray([0])
        for px in range(size):
            R = G = Bc = 0.0; alpha = 0
            for sy in range(ss):
                for sx in range(ss):
                    x = (px + (sx + .5) / ss) * k; y = (py + (sy + .5) / ss) * k
                    col = None
                    for shape, color in layers:
                        if shape(x, y): col = color(x, y)
                    if col:
                        R += col[0]; G += col[1]; Bc += col[2]; alpha += 1
            n = ss * ss
            if alpha: row += bytes([round(R / alpha), round(G / alpha), round(Bc / alpha), round(255 * alpha / n)])
            else: row += bytes(4)
        rows.append(bytes(row))
    return b"".join(rows)

def png(size):
    raw = render(size)
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)) \
        + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")

for s in (16, 32, 48, 128):
    open(f"icon{s}.png", "wb").write(png(s))
print("ok")
