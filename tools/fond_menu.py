#!/usr/bin/env python3
"""Compose res/images/background_menu.png : le navire au mouillage, au crépuscule.

    python3 tools/fond_menu.py "chemin/vers/Treasure Hunters"

Éléments CC0 du pack Treasure Hunters de Pixel Frog (Merchant Ship et Palm Tree Island),
reteintés pour le soir. Dépendance : Pillow.
"""
import sys
from pathlib import Path

from PIL import Image

PACK = Path(sys.argv[1])
NAVIRE, ILE = PACK / "Merchant Ship/Sprites", PACK / "Palm Tree Island/Sprites"
SORTIE = Path(__file__).resolve().parent.parent / "res/images/background_menu.png"
L, H, MER = 290, 165, 112  # la fenêtre du jeu (1740 x 986) montre cette image à l'échelle 6
CIEL = [(0, "#233a45"), (26, "#2f4c56"), (48, "#4d6468"), (66, "#847a6c"), (82, "#b98b62"), (96, "#e0a35c"), (106, "#f2b45a")]
EAU = [(MER, "#3f7f8a"), (120, "#2f6f7e"), (138, "#275f6d"), (154, "#1f4e5b")]


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def charge(chemin, teinte=None, force=0.0):
    im = Image.open(chemin).convert("RGBA")
    if teinte:
        plat = Image.new("RGBA", im.size, rgb(teinte) + (255,))
        melange = Image.blend(im, plat, force)
        melange.putalpha(im.getchannel("A"))
        im = melange
    return im


def bandes(fond, paliers, bas):
    """Aplats, avec une ligne tramée d'un pixel sur deux à chaque raccord."""
    for (y0, c), suivant in zip(paliers, paliers[1:] + [(bas, None)]):
        fond.paste(rgb(c), (0, y0, L, suivant[0]))
        if suivant[1]:
            for x in range(L):
                for y in range(suivant[0] - 3, suivant[0]):
                    if (x + y) % 2 == 0 and (y > suivant[0] - 2 or x % 4 < 2):
                        fond.putpixel((x, y), rgb(suivant[1]))


fond = Image.new("RGB", (L, H))
bandes(fond, CIEL, MER)
bandes(fond, EAU, H)


def pose(im, x, y):
    fond.paste(im, (x, y), im)


nuage = charge(ILE / "Background/Big Clouds.png", "#8d7f70", 0.72)
pose(nuage.crop((0, 0, 448, 101)), -96, 66 - 22)
bas = Image.new("RGB", (L, H))
bandes(bas, EAU, H)
fond.paste(bas.crop((0, MER, L, H)), (0, MER))  # la mer recouvre le bas des nuages
pose(charge(ILE / "Background/Small Cloud 2.png", "#5d7073", 0.75), 84, 4)
pose(charge(ILE / "Background/Small Cloud 1.png", "#5d7073", 0.75), 6, 26)
for x in range(0, L, 1):
    fond.putpixel((x, MER), rgb("#f2cf94"))

# Île, à droite
ombre = ("#2c4750", 0.45)
for nom, x, y in (("Back Palm Trees/Back Palm Tree Regular 01.png", 214, 60), ("Back Palm Trees/Back Palm Tree Regular 01.png", 240, 47), ("Back Palm Trees/Back Palm Tree Right 01.png", 262, 66)):
    pose(charge(ILE / nom, *ombre), x, y)
terrain = charge(ILE / "Terrain/Terrain (32x32).png", "#1d3a44", 0.35)
for i, x in enumerate(range(222, 320, 32)):
    pose(terrain.crop((0 if i == 0 else 32, 0, 32 if i == 0 else 64, 32)), x, 104)
    pose(terrain.crop((0 if i == 0 else 32, 32, 32 if i == 0 else 64, 64)), x, 136)

# Navire, à gauche : trois voiles sur la coque du pack, ancre mouillée
coque = charge(NAVIRE / "Ship/Ship/Idle/1.png", "#3a2a2e", 0.18)
voile = charge(NAVIRE / "Ship/Sail/No Wind/1.png", "#3a2a2e", 0.14)
nx, ny = 8, MER - 10
for dx, dy in ((6, -44), (28, -48), (48, -44)):
    pose(voile, nx + dx, ny + dy)
pose(coque, nx, ny)
for y in range(ny + 14, ny + 46, 2):  # câble de l'ancre
    fond.putpixel((nx + 66, y), rgb("#1f2f38"))

# Lanternes et reflets
or_, or_doux = rgb("#f2b45a"), rgb("#c99a5b")
for lx, ly in ((nx + 9, ny + 1), (nx + 38, ny + 1), (nx + 63, ny + 1)):
    for x, y, c in ((0, 0, "#fff0c4"), (1, 0, "#fff0c4"), (0, 1, "#f2b45a"), (1, 1, "#f2b45a"), (0, -1, "#3a2a2e"), (1, -1, "#3a2a2e")):
        fond.putpixel((lx + x, ly + y), rgb(c))
    for k in range(0, 26, 3):
        larg = 1 + (k // 3) % 3
        for x in range(-larg, larg + 1):
            y = ny + 20 + k
            if y < H and (x + k) % 3:
                fond.putpixel((lx + x, y), or_ if k < 9 else or_doux)
for nom, x, y in (("Water Reflect Big 01.png", 50, 122), ("Water Reflect Medium 01.png", 20, 150), ("Water Reflect Small 01.png", 160, 144), ("Water Reflect Medium 03.png", 130, 156)):
    pose(charge(ILE / "Background" / nom, "#8fb0ad", 0.6), x, y)

grand = fond.resize((L * 3, H * 3), Image.NEAREST).crop((0, 0, 870, 493))
grand.quantize(64, dither=Image.Dither.NONE).save(SORTIE, optimize=True)
print(SORTIE, grand.size, SORTIE.stat().st_size, "octets")
