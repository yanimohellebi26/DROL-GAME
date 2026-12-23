#!/usr/bin/env python3
"""Assemble les images de la version web à partir des packs CC0 de Pixel Frog.

    python3 tools/atlas_web.py "<Treasure Hunters>" "<Kings and Pigs>" "<Pixel Adventure 1>" "<Pirate Bomb>"

Écrit web/public/atlas.png, web/src/rendu/atlas.json (nom -> [x, y, largeur, hauteur, images])
et web/public/ui/*.png (cadres découpés en neuf). Aucun pixel n'est modifié. Dépendance : Pillow.
"""
import json
import re
import sys
from pathlib import Path

from PIL import Image

TH, KP, PA, PB = (Path(p) for p in sys.argv[1:5])
WEB = Path(__file__).resolve().parent.parent / "web"
CAP = TH / "Captain Clown Nose/Sprites/Captain Clown Nose"
EPEE, SANS, FX = CAP / "Captain Clown Nose with Sword", CAP / "Captain Clown Nose without Sword", CAP / "Sword Effects"
CRABE = TH / "The Crusty Crew/Sprites/Crabby"
DENT, ETOILE = TH / "The Crusty Crew/Sprites/Fierce Tooth", TH / "The Crusty Crew/Sprites/Pink Star"
PIEGES, BUTIN = TH / "Shooter Traps/Sprites", TH / "Pirate Treasure/Sprites"
CHEF, BOMBE = PB / "Sprites/5-Enemy-Captain", PB / "Sprites/7-Objects/1-BOMB"
NAV, DECO = TH / "Merchant Ship/Sprites", TH / "Pirate Ship/Sprites/Decorations"
ILE, UI = TH / "Palm Tree Island/Sprites", TH / "Wood and Paper UI/Sprites"


def nombre(p):
    n = re.findall(r"\d+", p.stem)
    return int(n[-1]) if n else 0


def dossier(*chemins, motif="*.png"):
    r = []
    for c in chemins:
        f = sorted(Path(c).glob(motif), key=nombre)
        assert f, f"{c}/{motif} : aucune image"
        r += [Image.open(x).convert("RGBA") for x in f]
    return r


def bande(chemin, largeur):
    im = Image.open(chemin).convert("RGBA")
    return [im.crop((x, 0, x + largeur, im.height)) for x in range(0, im.width, largeur)]


def seule(*chemins):
    return [Image.open(c).convert("RGBA") for c in chemins]


def roi(nom):
    return bande(KP / f"Sprites/01-King Human/{nom} (78x58).png", 78)


def grenouille(nom):
    return bande(PA / f"Free/Main Characters/Ninja Frog/{nom} (32x32).png", 32)


def rogner(images, *cadre):
    """Retire la marge vide autour d'une animation."""
    return [im.crop(cadre) for im in images]


def marcheur(nom, d, images):
    images[f"{nom}_course"] = dossier(d / "02-Run")
    images[f"{nom}_arme"] = dossier(d / "06-Anticipation")
    images[f"{nom}_attaque"] = dossier(d / "07-Attack")
    images[f"{nom}_coup"] = dossier(d / "08-Hit")
    images[f"{nom}_mort"] = dossier(d / "09-Dead Hit", d / "10-Dead Ground")


poussiere = TH / "Captain Clown Nose/Sprites/Dust Particles"
bulle = TH / "The Crusty Crew/Sprites/Dialogue"
IMAGES = {
    "cap_repos": dossier(EPEE / "09-Idle Sword"), "cap_course": dossier(EPEE / "10-Run Sword"),
    "cap_saut": dossier(EPEE / "11-Jump Sword"), "cap_chute": dossier(EPEE / "12-Fall Sword"),
    "cap_sol": dossier(EPEE / "13-Ground Sword"), "cap_coup": dossier(EPEE / "14-Hit Sword"),
    "cap_att1": dossier(EPEE / "15-Attack 1"), "cap_att2": dossier(EPEE / "16-Attack 2"),
    "cap_att3": dossier(EPEE / "17-Attack 3"), "cap_air": dossier(EPEE / "18-Air Attack 1"),
    "cap_mort": dossier(SANS / "07-Dead Hit", SANS / "08-Dead Ground"),
    "fx_att1": dossier(FX / "24-Attack 1"), "fx_att2": dossier(FX / "25-Attack 2"), "fx_att3": dossier(FX / "26-Attack 3"),
    "fx_air": dossier(FX / "27-Air Attack 1"),
    "crabe_course": dossier(CRABE / "02-Run"), "crabe_chute": dossier(CRABE / "04-Fall"),
    "crabe_attaque": dossier(CRABE / "06-Anticipation", CRABE / "07-Attack"),
    "crabe_mort": dossier(CRABE / "09-Dead Hit", CRABE / "10-Dead Ground"), "fx_crabe": dossier(CRABE / "11-Attack Effect"),
    "pous_saut": dossier(poussiere, motif="Jump*.png"), "pous_sol": dossier(poussiere, motif="Fall*.png"),
    "pous_course": dossier(poussiere, motif="Run*.png"),
    "bulle_alerte": dossier(bulle / "Exclamation", motif="*In*.png") + dossier(bulle / "Exclamation", motif="*Out*.png"),
    "roi_course": roi("Run"), "roi_saut": roi("Jump"), "roi_chute": roi("Fall"), "roi_repos": roi("Idle"),
    "gre_course": grenouille("Run"), "gre_saut": grenouille("Double Jump"), "gre_chute": grenouille("Fall"), "gre_repos": grenouille("Idle"),
    "porte_ouvre": dossier(DECO / "Door/Opening"), "porte_ferme": dossier(DECO / "Door/Closing"),
    "bougie": dossier(DECO / "Candle/Candle"), "fenetre": dossier(DECO / "Window/Window"),
    "rai": dossier(DECO / "Window/Window Light")[:1],
    "chaine_g": dossier(DECO / "Chains/Big")[:1], "chaine_p": dossier(DECO / "Chains/Small")[:1],
    "fut": dossier(DECO / "Barrels and Bottles"),
    "caisse": dossier(NAV / "Box/Idle"), "baril": dossier(NAV / "Barrel/Idle"), "coffre": dossier(NAV / "Chest/Idle"),
    "coque": dossier(NAV / "Ship/Ship/Idle"), "ancre": dossier(NAV / "Ship/Anchor")[:1],
    "eau_haut": dossier(NAV / "Water/Water/Top"), "eclat_eau": dossier(NAV / "Water/Water Splash 1"),
    "canon": dossier(TH / "Shooter Traps/Sprites/Cannon/Cannon Idle"), "boulet": dossier(TH / "Shooter Traps/Sprites/Cannon/Cannon Ball Idle"),
    "carte": dossier(TH / "Pirate Treasure/Sprites/Big Map/Idle")[:1],
    "barre": dossier(ILE / "Objects/Ship Helm", motif="*Idle*.png")[:1], "drapeau": dossier(ILE / "Objects/Flag", motif="Flag*.png"),
    "nuages": seule(ILE / "Background/Big Clouds.png"), "nuage1": seule(ILE / "Background/Small Cloud 1.png"),
    "nuage2": seule(ILE / "Background/Small Cloud 2.png"), "nuage3": seule(ILE / "Background/Small Cloud 3.png"),
    "reflet": dossier(ILE / "Background", motif="Water Reflect Big*.png"),
    "palmier": dossier(ILE / "Back Palm Trees", motif="*Regular*.png")[:1],
    "ile": seule(ILE / "Terrain/Terrain (32x32).png"),
    "tuiles": seule(TH / "Pirate Ship/Sprites/Tilesets/Terrain and Back Wall (32x32).png"),
    "poutres": seule(TH / "Pirate Ship/Sprites/Tilesets/Platforms (32x32).png"),
    "lettres": dossier(UI / "Big Text"), "petites": dossier(UI / "Small Text/Small Text"),
    "vie": dossier(UI / "Life Bars/Big Bars"), "touches": dossier(UI / "Mobile Buttons/Mobile Buttons"),
}
marcheur("dent", DENT, IMAGES)
marcheur("etoile", ETOILE, IMAGES)
IMAGES |= {
    "cap_plongeon": dossier(EPEE / "19-Air Attack 2"), "fx_plongeon": dossier(FX / "28-Air Attack 2"),
    "crabe_coup": dossier(CRABE / "08-Hit"),
    "coq_repos": dossier(PIEGES / "Seashell/Seashell Idle"), "coq_ouvre": dossier(PIEGES / "Seashell/Seashell Opening"),
    "coq_tir": dossier(PIEGES / "Seashell/Seashell Fire"), "coq_mord": dossier(PIEGES / "Seashell/Seashell Bite"),
    "coq_coup": dossier(PIEGES / "Seashell/Seashell Hit"), "perle": dossier(PIEGES / "Seashell/Pearl Idle"),
    "canon_tir": dossier(PIEGES / "Cannon/Cannon Fire"), "canon_coup": dossier(PIEGES / "Cannon/Cannon Hit"),
    "fx_canon": dossier(PIEGES / "Cannon/Cannon Fire Effect"), "fx_boulet": dossier(PIEGES / "Cannon/Cannon Ball Explosion"),
    "totem_haut": dossier(PIEGES / "Totems/Head 1/Attack 1"), "totem_bas": dossier(PIEGES / "Totems/Head 2/Attack 2"),
    "pique": dossier(PIEGES / "Totems/Wood Spike/Idle"),
    "tresor": dossier(NAV / "Chest/Unlocked"), "piece": dossier(BUTIN / "Gold Coin"), "fx_piece": dossier(BUTIN / "Coin Effect"),
    "potion": dossier(BUTIN / "Red Potion"), "fx_potion": dossier(BUTIN / "Potion Effect"),
    "chef_repos": dossier(CHEF / "1-Idle"), "chef_course": dossier(CHEF / "2-Run"), "chef_attaque": dossier(CHEF / "7-Attack"),
    "chef_ruee": dossier(CHEF / "8-Scare Run"), "chef_coup": dossier(CHEF / "9-Hit"),
    "chef_mort": dossier(CHEF / "10-Dead Hit", CHEF / "11-Dead Ground"),
    "bombe": rogner(dossier(BOMBE / "2-Bomb On"), 33, 36, 65, 88), "explosion": dossier(BOMBE / "3-Explotion"),
}


def assembler(largeur=1024):
    planche, index = Image.new("RGBA", (largeur, 4096)), {}
    x = y = rang = 0
    for nom, images in sorted(IMAGES.items(), key=lambda k: -k[1][0].height):
        w, h = max(i.width for i in images), max(i.height for i in images)
        colonnes = min(len(images), largeur // w)
        lignes = -(-len(images) // colonnes)
        if x + colonnes * w > largeur:
            x, y, rang = 0, y + rang, 0
        for i, im in enumerate(images):
            planche.paste(im, (x + i % colonnes * w, y + i // colonnes * h))
        index[nom] = [x, y, w, h, len(images)] + ([colonnes] if lignes > 1 else [])
        x += colonnes * w
        rang = max(rang, lignes * h)
    planche = planche.crop((0, 0, largeur, y + rang))
    planche.save(WEB / "public/atlas.png", optimize=True)
    (WEB / "src/rendu/atlas.json").write_text("{\n" + ",\n".join(f'  "{k}": {json.dumps(v)}' for k, v in sorted(index.items())) + "\n}\n")
    print("atlas", planche.size, (WEB / "public/atlas.png").stat().st_size, "octets,", len(index), "entrées")


def cadre(nom, source, cote, premier=1, sombre=0):
    """Rassemble neuf morceaux qui se suivent d'un panneau du pack en une image 3 x 3, pour border-image."""
    im = Image.new("RGBA", (cote * 3, cote * 3))
    for i in range(9):
        im.paste(Image.open(UI / source / f"{i + premier}.png").convert("RGBA"), (i % 3 * cote, i // 3 * cote))
    if sombre:
        # Le panneau reçoit du texte clair et s'étire en largeur : ses planches sont foncées et sans
        # joint vertical. Le cadre du pack ne change pas.
        for y in range(sombre, im.height - sombre):
            ton = {0: (66, 40, 46), 1: (140, 94, 78)}.get(y % 8, (122, 80, 68))
            for x in range(sombre, im.width - sombre):
                im.putpixel((x, y), ton + (255,))
    im.save(WEB / f"public/ui/{nom}.png", optimize=True)
    print(nom, im.size, im.getchannel("A").getbbox())


for d in ("public/ui", "src/rendu"):
    (WEB / d).mkdir(parents=True, exist_ok=True)
assembler()
cadre("planche", "Yellow Board", 32, sombre=11)
cadre("papier", "Yellow Paper", 32)
cadre("bouton", "Yellow Button", 14, 8)
cadre("bouton-vert", "Green Button", 14, 8)
