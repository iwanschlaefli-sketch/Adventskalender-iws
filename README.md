# Adventskalender-Puzzle 🎄

Jeden Tag im Dezember öffnet sich ein Türchen mit einem Puzzleteil.
Am 24. ergeben alle 24 Teile zusammen das Bild des Gutscheins.

## Aufbau

- `site/`: die Website (reines HTML/CSS/JS, kein Build nötig)
  - `config.js`: **Texte pro Tag, Titel, Jahr**, hier anpassen
  - `teile/` + `teile.json`: die geschnittenen Puzzleteile (generiert)
- `tools/puzzle_schneiden.py`: schneidet ein Bild in 24 Teile
- `quelle/`: Originalbilder, **wird nicht committet** (siehe `.gitignore`)

## Eigenes Bild verwenden

```bash
pip install pillow
python3 tools/puzzle_schneiden.py quelle/gutschein.jpg --zuletzt "2,0 2,1 2,2 2,3"
```

Das Bild wird auf 1200 × 1800 (Hochformat 2:3) zugeschnitten, in ein Raster aus 4 Spalten × 6 Zeilen.
`--zuletzt` nennt die Teile (Zeile,Spalte, ab 0 gezählt), die erst an den letzten Tagen kommen,
z.B. dort, wo der Gutschein-Text steht.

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
