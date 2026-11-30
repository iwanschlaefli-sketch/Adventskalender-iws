#!/usr/bin/env python3
"""Erzeugt ein Platzhalter-Gutscheinbild (1200 x 1800) in quelle/platzhalter.png."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

B, H = 1200, 1800
ziel = Path(__file__).resolve().parent.parent / "quelle" / "platzhalter.png"
ziel.parent.mkdir(exist_ok=True)

img = Image.new("RGB", (B, H))
d = ImageDraw.Draw(img)
for y in range(H):  # Verlauf dunkelrot -> tannengrün
    t = y / H
    d.line([(0, y), (B, y)], fill=(int(140 - 120 * t), int(30 + 40 * t), int(40 + 10 * t)))

gold = (232, 195, 114)
creme = (251, 246, 234)
for i in range(0, B, 60):  # Muster für mehr Wiedererkennbarkeit
    d.ellipse([i + 10, 40, i + 40, 70], outline=gold, width=3)
    d.ellipse([i + 10, H - 70, i + 40, H - 40], outline=gold, width=3)
d.rectangle([60, 110, B - 60, H - 110], outline=gold, width=8)
d.rectangle([84, 134, B - 84, H - 134], outline=gold, width=2)

serif = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
sans = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"


def mitte(text, y, groesse, farbe, font=serif):
    f = ImageFont.truetype(font, groesse)
    w = d.textlength(text, font=f)
    d.text(((B - w) / 2, y), text, font=f, fill=farbe)


# Stern
cx, cy, r = B / 2, 400, 150
import math
pts = []
for k in range(10):
    a = -math.pi / 2 + k * math.pi / 5
    rr = r if k % 2 == 0 else r * 0.42
    pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
d.polygon(pts, fill=gold)

mitte("GUTSCHEIN", 640, 130, creme)
mitte("für einen ganz", 860, 64, gold, sans)
mitte("besonderen Tag", 950, 64, gold, sans)
mitte("mit dir", 1040, 64, gold, sans)
d.line([(300, 1200), (900, 1200)], fill=gold, width=4)
mitte("(Platzhalter)", 1260, 56, creme, sans)
for i, x in enumerate(range(200, 1001, 200)):
    d.regular_polygon((x, 1500, 50), 6 if i % 2 else 5, rotation=i * 12, fill=creme if i % 2 else gold)

img.save(ziel)
print("geschrieben:", ziel)
