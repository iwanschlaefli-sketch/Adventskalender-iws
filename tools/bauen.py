#!/usr/bin/env python3
"""Baut die verschlüsselte Datei site/daten.bin für den Adventskalender.

Darin stecken die 24 Puzzleteile und alle Texte, verschlüsselt mit AES-GCM und
einem Schlüssel aus dem Passwort (PBKDF2). Ohne Passwort ist im öffentlichen Repo
und auf der Website nichts davon lesbar.

Beispiele:
    export ADVENT_PASSWORT='…'
    python3 tools/bauen.py --bild quelle/gutschein.jpg --texte quelle/texte.json
    python3 tools/bauen.py --texte quelle/texte.json          # nur Texte ändern
    ADVENT_PASSWORT_ALT='alt' ADVENT_PASSWORT='neu' python3 tools/bauen.py   # Passwort ändern

Optionen:
    --zuletzt "1,4 1,3"   Teile (Zeile,Spalte, ab 0), die an den letzten Tagen kommen.
    --seed 2026           Zufallswert für Nasenrichtung und Reihenfolge.

texte.json: {"einleitung": "…", "texte": ["…", … 24 Stück], "schlussTitel": "…", "schlussText": "…"}
"""
import argparse
import base64
import io
import json
import os
import random
import sys
from pathlib import Path

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parent.parent
DATEI = ROOT / "site" / "daten.bin"
ITERATIONEN = 600_000

ZELLE = 300
NASE = 0.25
RAND = int(ZELLE * 0.28)
SUPERSAMPLING = 4

# Kubische Bézier-Segmente einer Kante von (0,0) nach (1,0); y > 0 zeigt nach aussen.
KANTE = [
    ((0.00, 0.00), (0.25, 0.00), (0.40, -0.02), (0.38, 0.08)),
    ((0.38, 0.08), (0.30, 0.14), (0.32, NASE), (0.50, NASE)),
    ((0.50, NASE), (0.68, NASE), (0.70, 0.14), (0.62, 0.08)),
    ((0.62, 0.08), (0.60, -0.02), (0.75, 0.00), (1.00, 0.00)),
]

STANDARD_TEXTE = {
    "einleitung": "",
    "texte": [f"Text für den {i}. Dezember folgt ✨" for i in range(1, 25)],
    "schlussTitel": "Dein letzter Hinweis",
    "schlussText": "Hier steht bald dein letzter Hinweis ✨",
}


# ---------- Verschlüsselung ----------
def schluessel(passwort, salt):
    kdf = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=salt, iterations=ITERATIONEN)
    return kdf.derive(passwort.encode("utf-8"))


def entschluesseln(passwort):
    huelle = json.loads(DATEI.read_text())
    salt = base64.b64decode(huelle["salt"])
    iv = base64.b64decode(huelle["iv"])
    roh = AESGCM(schluessel(passwort, salt)).decrypt(iv, base64.b64decode(huelle["daten"]), None)
    return json.loads(roh)


def verschluesseln(passwort, inhalt, salt=None):
    # Gleicher Salt bei gleichem Passwort => gleicher Schlüssel, gemerkte Logins bleiben gültig.
    salt, iv = salt or os.urandom(16), os.urandom(12)
    roh = json.dumps(inhalt, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    daten = AESGCM(schluessel(passwort, salt)).encrypt(iv, roh, None)
    huelle = {"v": 1, "iterationen": ITERATIONEN,
              "salt": base64.b64encode(salt).decode(), "iv": base64.b64encode(iv).decode(),
              "daten": base64.b64encode(daten).decode()}
    DATEI.write_text(json.dumps(huelle))


# ---------- Puzzle schneiden ----------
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
    """richtung: 0 = gerade, +1 = Nase nach aussen, -1 = Bucht."""
    (sx, sy), (ex, ey) = start, ende
    dx, dy = ex - sx, ey - sy
    if richtung == 0:
        return [start, ende]
    nx, ny = dy, -dx  # Aussen-Normale bei Umlauf im Uhrzeigersinn
    return [(sx + u * dx + v * richtung * nx, sy + u * dy + v * richtung * ny) for u, v in KANTEN_PUNKTE]


def schneiden(bild_pfad, zuletzt, rnd):
    quelle = ImageOps.exif_transpose(Image.open(bild_pfad)).convert("RGBA")
    quer = quelle.width >= quelle.height
    spalten, zeilen = (6, 4) if quer else (4, 6)
    breite, hoehe = spalten * ZELLE, zeilen * ZELLE
    quelle = ImageOps.fit(quelle, (breite, hoehe), Image.LANCZOS)
    leinwand = Image.new("RGBA", (breite + 2 * RAND, hoehe + 2 * RAND), (0, 0, 0, 0))
    leinwand.paste(quelle, (RAND, RAND))

    h = [[rnd.choice((-1, 1)) for _ in range(spalten)] for _ in range(zeilen - 1)]
    v = [[rnd.choice((-1, 1)) for _ in range(spalten - 1)] for _ in range(zeilen)]
    groesse = ZELLE + 2 * RAND
    teile = []
    for z in range(zeilen):
        for s in range(spalten):
            x0, y0, x1, y1 = RAND, RAND, RAND + ZELLE, RAND + ZELLE
            pts = []
            pts += kante((x0, y0), (x1, y0), 0 if z == 0 else -h[z - 1][s])
            pts += kante((x1, y0), (x1, y1), 0 if s == spalten - 1 else v[z][s])[1:]
            pts += kante((x1, y1), (x0, y1), 0 if z == zeilen - 1 else h[z][s])[1:]
            pts += kante((x0, y1), (x0, y0), 0 if s == 0 else -v[z][s - 1])[1:]
            gross = [(x * SUPERSAMPLING, y * SUPERSAMPLING) for x, y in pts]

            maske = Image.new("L", (groesse * SUPERSAMPLING,) * 2, 0)
            ImageDraw.Draw(maske).polygon(gross, fill=255)
            maske = maske.resize((groesse, groesse), Image.LANCZOS)
            ausschnitt = leinwand.crop((s * ZELLE, z * ZELLE, s * ZELLE + groesse, z * ZELLE + groesse))
            teil = Image.new("RGBA", (groesse, groesse), (0, 0, 0, 0))
            teil.paste(ausschnitt, (0, 0), maske)

            kontur = Image.new("RGBA", (groesse * SUPERSAMPLING,) * 2, (0, 0, 0, 0))
            ImageDraw.Draw(kontur).line(gross + gross[:1], fill=(255, 255, 255, 90), width=2 * SUPERSAMPLING)
            teil = Image.alpha_composite(teil, kontur.resize((groesse, groesse), Image.LANCZOS))

            puffer = io.BytesIO()
            teil.save(puffer, "WEBP", quality=88, method=6)
            url = "data:image/webp;base64," + base64.b64encode(puffer.getvalue()).decode()
            teile.append({"datei": url, "zeile": z, "spalte": s})

    rnd.shuffle(teile)
    spaet = [t for t in teile if (t["zeile"], t["spalte"]) in zuletzt]
    teile = [t for t in teile if (t["zeile"], t["spalte"]) not in zuletzt] + spaet
    meta = {"breite": breite, "hoehe": hoehe, "spalten": spalten, "zeilen": zeilen,
            "zelle": ZELLE, "rand": RAND}
    return meta, teile


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--bild")
    ap.add_argument("--texte")
    ap.add_argument("--zuletzt", default="")
    ap.add_argument("--seed", type=int, default=2026)
    args = ap.parse_args()

    passwort = os.environ.get("ADVENT_PASSWORT")
    if not passwort:
        sys.exit("Bitte das Passwort in ADVENT_PASSWORT setzen.")

    inhalt = {}
    alter_salt = None
    if DATEI.exists():
        try:
            inhalt = entschluesseln(os.environ.get("ADVENT_PASSWORT_ALT") or passwort)
            if not os.environ.get("ADVENT_PASSWORT_ALT"):
                alter_salt = base64.b64decode(json.loads(DATEI.read_text())["salt"])
        except Exception:
            if not args.bild:
                sys.exit("Bestehende daten.bin lässt sich nicht entschlüsseln (falsches Passwort? "
                         "Zum Ändern ADVENT_PASSWORT_ALT setzen).")
            print("Hinweis: alte daten.bin nicht lesbar, wird neu aufgebaut.")

    if args.bild:
        zuletzt = [tuple(int(x) for x in p.split(",")) for p in args.zuletzt.split()]
        inhalt["meta"], inhalt["teile"] = schneiden(args.bild, zuletzt, random.Random(args.seed))
    if "teile" not in inhalt:
        sys.exit("Noch keine Puzzleteile vorhanden: bitte --bild angeben.")

    if args.texte:
        texte = json.loads(Path(args.texte).read_text(encoding="utf-8"))
        if len(texte.get("texte", [])) != 24:
            sys.exit("texte.json braucht genau 24 Einträge in \"texte\".")
        inhalt.update(texte)
    for k, v in STANDARD_TEXTE.items():
        inhalt.setdefault(k, v)

    verschluesseln(passwort, inhalt, alter_salt)
    print(f"{DATEI.relative_to(ROOT)} geschrieben ({DATEI.stat().st_size // 1024} KB, "
          f"{inhalt['meta']['spalten']}×{inhalt['meta']['zeilen']} Teile).")


if __name__ == "__main__":
    main()
