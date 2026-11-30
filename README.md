# Adventskalender-Puzzle 🎄

Jeden Tag im Dezember öffnet sich ein Türchen mit einem Puzzleteil.
Am 24. ergeben alle 24 Teile zusammen das Bild des Gutscheins.

## Aufbau

- `site/`: die Website (reines HTML/CSS/JS, kein Build nötig)
  - `config.js`: öffentliche Einstellungen (Titel, Jahr, Zeitzone)
  - `daten.bin`: **verschlüsselt** (AES-256-GCM, Schlüssel per PBKDF2 aus dem Passwort):
    alle 24 Puzzleteile und alle Texte. Ohne Passwort ist nichts davon lesbar,
    weder im öffentlichen Repo noch auf der Website.
- `tools/bauen.py`: schneidet das Bild in 24 Teile und verschlüsselt alles in `daten.bin`
- `quelle/`: Originalbild und Texte, **wird nie committet** (siehe `.gitignore`)

## Bild, Texte oder Passwort ändern

```bash
pip install pillow cryptography
export ADVENT_PASSWORT='…'

# Bild schneiden (Querformat -> 6×4, Hochformat -> 4×6 Teile)
python3 tools/bauen.py --bild quelle/gutschein.jpg --zuletzt "0,4 1,4"

# Texte setzen: quelle/texte.json = {"texte": [24 Texte], "schlussTitel": "…", "schlussText": "…"}
python3 tools/bauen.py --texte quelle/texte.json

# Passwort ändern
ADVENT_PASSWORT_ALT='alt' ADVENT_PASSWORT='neu' python3 tools/bauen.py
```

`--zuletzt` nennt Teile (Zeile,Spalte, ab 0 gezählt), die erst an den letzten Tagen kommen.
Nach einer Passwortänderung muss es auf jedem Gerät einmal neu eingegeben werden.

## Lokal testen

```bash
cd site && python3 -m http.server 8000
```

Dann http://localhost:8000/?datum=2026-12-10 öffnen. Mit `?datum=` simulierst du einen beliebigen Tag.
Der Testmodus speichert getrennt vom echten Fortschritt und lässt sich zurücksetzen.

## Veröffentlichen (GitHub Pages)

1. In GitHub unter *Settings → Pages → Source* **GitHub Actions** wählen.
2. Auf `main` pushen. Der Workflow veröffentlicht den Ordner `site/`.

Freigeschaltet wird um Mitternacht nach Schweizer Zeit (`Europe/Zurich`).
Der Fortschritt wird im Browser gespeichert, also pro Gerät.
