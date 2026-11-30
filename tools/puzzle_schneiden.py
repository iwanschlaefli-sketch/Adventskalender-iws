#!/usr/bin/env python3
"""Schneidet ein Bild in 24 Puzzleteile (mit Nasen und Buchten) für den Adventskalender.

Aufruf:
    python3 tools/puzzle_schneiden.py quelle/gutschein.jpg

Optionen:
    --zuletzt "2,1 2,2 3,1"   Teile (Zeile,Spalte, ab 0), die erst an den letzten Tagen
                              freigeschaltet werden, z.B. wo der Gutschein-Text steht.
    --seed 2026               Zufallswert für Nasenrichtung und Reihenfolge.

Ergebnis: site/teile/*.webp und site/teile.json. Das Originalbild landet NICHT auf der Website.
"""
import argparse
import json
import random
import secrets
import shutil
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

SPALTEN, ZEILEN = 4, 6
ZELLE = 300  # Pixel pro Zelle -> Bild 1200 x 1800
NASE = 0.25  # Höhe der Nase relativ zur Zelle
RAND = int(ZELLE * 0.28)  # transparenter Rand um jede Zelle, Platz für Nasen
SUPERSAMPLING = 4

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"

# Kubische Bézier-Segmente einer Kante von (0,0) nach (1,0); y > 0 zeigt nach aussen.
KANTE = [
    ((0.00, 0.00), (0.25, 0.00), (0.40, -0.02), (0.38, 0.08)),
    ((0.38, 0.08), (0.30, 0.14), (0.32, NASE), (0.50, NASE)),
    ((0.50, NASE), (0.68, NASE), (0.70, 0.14), (0.62, 0.08)),
    ((0.62, 0.08), (0.60, -0.02), (0.75, 0.00), (1.00, 0.00)),
]


def bezier(p0, p1, p2, p3, n=24):
    pts = []
    for i in range(n + 1):
        t = i / n
        a, b, c, d = (1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t**2, t**3
        pts.append((a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
                    a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]))
    return pts


KANTEN_PUNKTE = [pt for seg in KANTE for pt in bezier(*seg)]


def kante(start, ende, richtung):
    """Punkte einer Kante. richtung: 0 = gerade, +1 = Nase nach aussen, -1 = Bucht."""
    (sx, sy), (ex, ey) = start, ende
    dx, dy = ex - sx, ey - sy
    if richtung == 0:
        return [start, ende]
    # Aussen-Normale bei Umlauf im Uhrzeigersinn (y nach unten): (dy, -dx)
    nx, ny = dy, -dx
    return [(sx + u * dx + v * richtung * nx, sy + u * dy + v * richtung * ny)
            for u, v in KANTEN_PUNKTE]


def umriss(z, s, h, v):
    """Polygon eines Teils in Teil-Koordinaten (Zelle beginnt bei RAND,RAND)."""
    x0, y0, x1, y1 = RAND, RAND, RAND + ZELLE, RAND + ZELLE
    oben = 0 if z == 0 else -h[z - 1][s]
    rechts = 0 if s == SPALTEN - 1 else v[z][s]
    unten = 0 if z == ZEILEN - 1 else h[z][s]
    links = 0 if s == 0 else -v[z][s - 1]
    pts = []
    pts += kante((x0, y0), (x1, y0), oben)
    pts += kante((x1, y0), (x1, y1), rechts)[1:]
    pts += kante((x1, y1), (x0, y1), unten)[1:]
    pts += kante((x0, y1), (x0, y0), links)[1:]
    return pts


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("bild")
    ap.add_argument("--zuletzt", default="", help='z.B. "2,1 2,2 3,1 3,2"')
    ap.add_argument("--seed", type=int, default=2026)
    args = ap.parse_args()

    rnd = random.Random(args.seed)
    breite, hoehe = SPALTEN * ZELLE, ZEILEN * ZELLE
    quelle = ImageOps.fit(ImageOps.exif_transpose(Image.open(args.bild)).convert("RGBA"),
                          (breite, hoehe), Image.LANCZOS)
    leinwand = Image.new("RGBA", (breite + 2 * RAND, hoehe + 2 * RAND), (0, 0, 0, 0))
    leinwand.paste(quelle, (RAND, RAND))

    h = [[rnd.choice((-1, 1)) for _ in range(SPALTEN)] for _ in range(ZEILEN - 1)]
    v = [[rnd.choice((-1, 1)) for _ in range(SPALTEN - 1)] for _ in range(ZEILEN)]

    ziel = SITE / "teile"
    if ziel.exists():
        shutil.rmtree(ziel)
    ziel.mkdir(parents=True)

    groesse = ZELLE + 2 * RAND
    teile = []
    for z in range(ZEILEN):
        for s in range(SPALTEN):
            pts = umriss(z, s, h, v)
            maske = Image.new("L", (groesse * SUPERSAMPLING,) * 2, 0)
            ImageDraw.Draw(maske).polygon([(x * SUPERSAMPLING, y * SUPERSAMPLING) for x, y in pts], fill=255)
            maske = maske.resize((groesse, groesse), Image.LANCZOS)

            ausschnitt = leinwand.crop((s * ZELLE, z * ZELLE, s * ZELLE + groesse, z * ZELLE + groesse))
            teil = Image.new("RGBA", (groesse, groesse), (0, 0, 0, 0))
            teil.paste(ausschnitt, (0, 0), maske)

            # feine helle Kontur für die Puzzle-Optik
            kontur = Image.new("RGBA", (groesse * SUPERSAMPLING,) * 2, (0, 0, 0, 0))
            ImageDraw.Draw(kontur).line([(x * SUPERSAMPLING, y * SUPERSAMPLING) for x, y in pts + pts[:1]],
                                        fill=(255, 255, 255, 90), width=2 * SUPERSAMPLING)
            teil = Image.alpha_composite(teil, kontur.resize((groesse, groesse), Image.LANCZOS))

            datei = f"{secrets.token_hex(6)}.webp"
            teil.save(ziel / datei, "WEBP", quality=88, method=6)
            teile.append({"datei": f"teile/{datei}", "zeile": z, "spalte": s})

    # Reihenfolge der Tage: gemischt, ausgewählte Teile ans Ende
    zuletzt = [tuple(int(x) for x in p.split(",")) for p in args.zuletzt.split()]
    rnd.shuffle(teile)
    spaet = [t for t in teile if (t["zeile"], t["spalte"]) in zuletzt]
    frueh = [t for t in teile if (t["zeile"], t["spalte"]) not in zuletzt]
    teile = frueh + spaet

    meta = {"breite": breite, "hoehe": hoehe, "spalten": SPALTEN, "zeilen": ZEILEN,
            "zelle": ZELLE, "rand": RAND, "teile": teile}
    (SITE / "teile.json").write_text(json.dumps(meta, indent=1), encoding="utf-8")
    print(f"{len(teile)} Teile nach {ziel} geschrieben.")


if __name__ == "__main__":
    main()
