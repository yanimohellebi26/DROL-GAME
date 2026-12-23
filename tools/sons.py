#!/usr/bin/env python3
"""Synthétise les trois musiques et deux effets du jeu, en timbres de console 8 bits.

    python3 tools/sons.py            # écrit res/audioRes/{menu,level1,level2,touche,sauvetage}.wav

Deux voix carrées, une basse triangle et une percussion de bruit. Partitions écrites pour ce jeu.
Le résultat est identique à chaque exécution. Dépendance : numpy.
"""
import re
import wave
from pathlib import Path

import numpy as np

FE = 22050
SORTIE = Path(__file__).resolve().parent.parent / "res" / "audioRes"
DEMI_TONS = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
ACCORDS = {
    "Dm": ("D", "F", "A"), "C": ("C", "E", "G"), "Am": ("A", "C", "E"), "F": ("F", "A", "C"),
    "G": ("G", "B", "D"), "Em": ("E", "G", "B"), "D": ("D", "F#", "A"), "E": ("E", "G#", "B"),
}


def freq(note):
    nom, octave = re.fullmatch(r"([A-G]#?)(\d)", note).groups()
    midi = 12 * (int(octave) + 1) + DEMI_TONS[nom[0]] + (len(nom) == 2)
    return 440.0 * 2 ** ((midi - 69) / 12)


def onde(f, n, forme, vibrato=0.0):
    t = np.arange(n) / FE
    phase = f * t
    if vibrato:
        phase = phase + vibrato * f / 5.5 / (2 * np.pi) * np.sin(2 * np.pi * 5.5 * t) * np.minimum(1, t / 0.25)
    p = phase % 1
    if forme == "triangle":
        return np.round((4 * np.abs(p - 0.5) - 1) * 7.5) / 7.5  # 16 paliers, comme la NES
    # Somme d'harmoniques d'un signal carré : pas de repliement dans l'aigu
    s = np.zeros(n)
    k = 1
    while k * f < FE * 0.45 and k < 40:
        s += 2 / (np.pi * k) * np.sin(np.pi * k * forme) * np.cos(2 * np.pi * k * (phase - forme / 2))
        k += 1
    return s


def enveloppe(n, attaque=0.004, chute=0.12, tenue=0.55, fin=0.03):
    t = np.arange(n) / FE
    e = tenue + (1 - tenue) * np.exp(-t / chute)
    e *= np.minimum(1, t / attaque)
    return e * np.minimum(1, (n - np.arange(n)) / (fin * FE))


class Piste:
    """Tampon circulaire : ce qui dépasse la fin revient au début, la boucle est sans couture."""

    def __init__(self, unites, duree_unite):
        self.u = duree_unite
        self.s = np.zeros(round(unites * duree_unite * FE))

    def pose(self, debut, son, volume):
        i = round(debut * self.u * FE)
        np.add.at(self.s, (i + np.arange(len(son))) % len(self.s), son * volume)

    def note(self, debut, unites, note, forme, volume, vibrato=0.0, **env):
        n = int(unites * self.u * FE * 0.94)
        self.pose(debut, onde(freq(note), n, forme, vibrato) * enveloppe(n, **env), volume)


def bruit(duree, chute, grave, graine):
    n = int(duree * FE)
    b = np.repeat(np.random.default_rng(graine).choice([-1.0, 1.0], n // grave + 1), grave)[:n]
    return b * np.exp(-np.arange(n) / FE / chute)


def decouper(mesures):
    for m, mesure in enumerate(mesures):
        pos = 0
        for jeton in mesure.split():
            note, duree = jeton.split(":")
            yield m, pos, int(duree), note
            pos += int(duree)
        yield m, pos, 0, "fin"


def composer(mesures, accords, par_mesure, duree_unite, basse, arpege, frappe, formes=(0.25, 0.125)):
    assert len(mesures) == len(accords)
    p = Piste(len(mesures) * par_mesure, duree_unite)
    for m, pos, duree, note in decouper(mesures):
        if note == "fin":
            assert pos == par_mesure, f"mesure {m + 1} : {pos} unités au lieu de {par_mesure}"
        elif note != "r":
            p.note(m * par_mesure + pos, duree, note, formes[0], 0.30, vibrato=0.006 if duree > 2 else 0)
    for m, accord in enumerate(accords):
        tons = ACCORDS[accord]
        d = m * par_mesure
        for pos, duree, degre in basse:
            octave = 2 if tons[degre][0] in "GAB" else 3
            p.note(d + pos, duree, f"{tons[degre]}{octave}", "triangle", 0.42, tenue=0.8)
        for pos, degre in arpege:
            p.note(d + pos, 1, f"{tons[degre % 3]}{4 + degre // 3}", formes[1], 0.10, tenue=0.2, chute=0.06)
        for pos, son, volume in frappe:
            p.pose(d + pos, son, volume)
    return p.s


def ecrire(nom, s, crete):
    s = s - s.mean()
    s = s / np.abs(s).max() * crete
    with wave.open(str(SORTIE / f"{nom}.wav"), "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(FE)
        f.writeframes((s * 32767).astype("<i2").tobytes())
    print(f"{nom:10} {len(s) / FE:5.1f} s  crête {np.abs(s).max():.2f}  efficace {np.sqrt((s ** 2).mean()):.3f}")


CAISSE, CHARLEY, GRAVE = bruit(0.09, 0.03, 2, 1), bruit(0.03, 0.01, 1, 2), bruit(0.12, 0.035, 14, 3)

# Menu : valse lente au mouillage, en mi mineur.
MENU = [
    "B4:3 E5:1 G5:2", "F#5:4 D5:2", "E5:3 D5:1 C5:2", "B4:6", "C5:3 E5:1 A5:2", "G5:4 E5:2", "E5:2 D5:2 C5:2", "D5:6",
    "G5:3 B5:1 D6:2", "A5:4 F#5:2", "G5:3 F#5:1 E5:2", "G5:4 E5:2", "A5:2 G5:2 E5:2", "G5:2 F#5:2 E5:2",
    "F#5:2 E5:2 D5:2", "E5:6",
]
MENU_ACCORDS = "Em D C G Am Em C D G D Em C Am Em D Em".split()

# Niveau 1 : gigue à 6/8, en ré dorien.
GIGUE_A = [
    "D5:1 E5:1 F5:1 A5:2 F5:1", "E5:2 C5:1 G4:2 C5:1", "D5:1 F5:1 A5:1 D6:2 C6:1", "A5:3 E5:2 r:1",
    "F5:1 G5:1 A5:1 F5:2 D5:1", "E5:1 F5:1 G5:1 E5:2 C5:1", "A4:1 C5:1 E5:1 G5:1 E5:1 C5:1", "D5:4 r:1 A4:1",
]
GIGUE_B = [
    "F5:2 A5:1 C6:2 A5:1", "G5:2 E5:1 C5:2 E5:1", "G5:1 B5:1 D6:1 B5:2 G5:1", "A5:3 F5:2 D5:1",
    "C6:2 A5:1 F5:2 A5:1", "G5:1 A5:1 G5:1 E5:2 C5:1", "E5:1 D5:1 C5:1 A4:2 C5:1", "D5:5 r:1",
]
GIGUE_AA, GIGUE_BB = "Dm C Dm Am Dm C Am Dm".split(), "F C G Dm F C Am Dm".split()

# Niveau 2 : plus sombre, en la mineur harmonique.
CALE = [
    "A4:2 C5:1 E5:1 D5:1 C5:1 B4:2", "C5:3 B4:1 A4:4", "A4:2 C5:1 F5:1 E5:1 D5:1 C5:2", "B4:3 C5:1 B4:2 G#4:2",
    "A4:1 E5:1 r:1 E5:1 D5:1 C5:1 B4:1 C5:1", "E5:3 D5:1 C5:4", "F5:2 E5:1 D5:1 C5:2 A4:2", "G#4:2 B4:2 E5:4",
    "D5:2 F5:1 A5:1 G5:1 F5:1 E5:2", "E5:2 C5:2 A4:4", "B4:2 D5:1 G#4:1 B4:2 E5:2", "A4:6 r:2",
    "D5:1 E5:1 F5:2 A5:2 F5:2", "E5:3 D5:1 C5:2 E5:2", "F5:1 E5:1 D5:1 C5:1 D5:2 C5:2", "B4:4 E4:2 G#4:2",
]
CALE_ACCORDS = "Am Am F E Am Am F E Dm Am E Am Dm Am F E".split()


def glissando(f0, f1, duree, forme, chute):
    n = int(duree * FE)
    f = np.geomspace(f0, f1, n)
    p = np.cumsum(f) / FE % 1
    return np.where(p < forme, 1.0, -1.0) * np.exp(-np.arange(n) / FE / chute)


def main():
    ecrire("menu", composer(
        MENU, MENU_ACCORDS, 6, 60 / 96 / 2, basse=[(0, 2, 0), (2, 2, 2), (4, 2, 1)],
        arpege=[(1, 1), (2, 2), (3, 3), (4, 2), (5, 1)], frappe=[], formes=(0.5, 0.25)), 0.34)
    ecrire("level1", composer(
        GIGUE_A * 2 + GIGUE_B * 2, GIGUE_AA * 2 + GIGUE_BB * 2, 6, 60 / 116 / 3, basse=[(0, 2, 0), (2, 1, 0), (3, 2, 2), (5, 1, 0)],
        arpege=[(1, 1), (2, 2), (4, 1), (5, 2)],
        frappe=[(0, GRAVE, 0.22), (3, CAISSE, 0.11), (2, CHARLEY, 0.05), (5, CHARLEY, 0.05)]), 0.36)
    ecrire("level2", composer(
        CALE, CALE_ACCORDS, 8, 60 / 132 / 2, basse=[(0, 1, 0), (2, 1, 0), (3, 1, 0), (4, 1, 2), (6, 1, 0), (7, 1, 1)],
        arpege=[(1, 0), (3, 1), (5, 2), (7, 1)],
        frappe=[(0, GRAVE, 0.24), (3, GRAVE, 0.16), (4, CAISSE, 0.12), (2, CHARLEY, 0.05), (6, CHARLEY, 0.05)]), 0.36)

    coup = glissando(420, 90, 0.22, 0.5, 0.09)
    coup[: len(CAISSE)] += CAISSE * 0.8
    ecrire("touche", coup, 0.45)
    p = Piste(8, 0.07)
    for i, note in enumerate(("D5", "F5", "A5", "D6")):
        p.note(i, 1.6 if i < 3 else 4, note, 0.25, 0.5, chute=0.2, tenue=0.3)
    ecrire("sauvetage", p.s, 0.42)


if __name__ == "__main__":
    main()
