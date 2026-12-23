#!/usr/bin/env python3
"""Convertit res/audioRes/*.wav en MP3 pour la version web.

    python3 tools/sons_web.py [chemin/de/ffmpeg]

Un MP3 ajoute un court silence au début : une boucle naïve ferait un trou à chaque tour. Les musiques
sont donc entourées de MARGE secondes prises dans la boucle elle-même ; le jeu boucle entre les deux
marges, et le décalage du codec, identique aux deux bouts, s'annule.
"""
import json
import subprocess
import sys
import wave
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
SOURCE, SORTIE = RACINE / "res/audioRes", RACINE / "web/public/sons"
FFMPEG = sys.argv[1] if len(sys.argv) > 1 else "ffmpeg"
MARGE = 0.25
MUSIQUES = ("menu", "level1", "level2")

SORTIE.mkdir(parents=True, exist_ok=True)
durees = {}
for f in sorted(SOURCE.glob("*.wav")):
    with wave.open(str(f)) as w:
        fe, canaux, octets = w.getframerate(), w.getnchannels(), w.getsampwidth()
        donnees = w.readframes(w.getnframes())
    if f.stem in MUSIQUES:
        n = round(MARGE * fe) * canaux * octets
        durees[f.stem] = len(donnees) / (fe * canaux * octets)
        donnees = donnees[-n:] + donnees + donnees[:n]
    subprocess.run(
        [FFMPEG, "-y", "-v", "error", "-f", "s16le", "-ar", str(fe), "-ac", str(canaux), "-i", "-", "-ac", "1", "-ar", "22050",
         "-b:a", "56k", "-map_metadata", "-1", str(SORTIE / f"{f.stem}.mp3")],
        input=donnees, check=True)
(RACINE / "web/src/boucles.json").write_text(json.dumps({"marge": MARGE, "durees": durees}, indent=2) + "\n")
print(sum(f.stat().st_size for f in SORTIE.glob("*.mp3")) // 1024, "Ko au total ;", durees)
