// Le galion en coupe, peint une seule fois par niveau dans une grande toile.
// Chaque étage de la carte est un pont : dunette, batterie, cabines, cale.
import { caseSolide, VIDE } from '../sim/collisions'
import { CAISSE, ECHELLE, type Ambiance, type Decor, type Niveau } from '../sim/niveaux'
import { ecrire, morceau, poser, T, taille, toile, type Ctx, type Nom } from './atlas'

export const MARGE = { gauche: 200, droite: 260, haut: 340, bas: 130 }
export const COULEUR = {
  goudron: '#3a2a2e', goudronClair: '#4c383a', goudronSombre: '#281d24', planche: '#b0735a', trait: '#33323d',
  lanterne: '#f2b45a', flamme: '#fff0c4', mer: '#2f6f7e', ecume: '#eaf2e3', voile: '#e9dcc0', voileOmbre: '#c7b394', voilePli: '#a48f78', or: '#e3b562',
}
export const NOMS = ['GOELAND', 'TONNERRE', 'MARMITE', 'BALEINE', 'SORCIERE', 'CORBEAU']
/** De nuit, le gréement et la lisse passent au bleu sombre. */
export const deNuit = (a: Ambiance): boolean => a >= 5
/** Teinte vers laquelle le ciel tire tout ce qui est en plein air. */
const PLEIN_AIR: Record<Ambiance, [number, number, number]> = {
  1: [132, 140, 138], 2: [128, 142, 146], 3: [126, 112, 110], 4: [108, 122, 122], 5: [40, 52, 66], 6: [44, 58, 82],
}
/** Ligne de flottaison : juste au-dessus du plafond de la cale. */
export const FLOTTAISON = 11 * T + 12
export const EAU_CALE = 16 * T - 9

export interface Navire {
  toile: HTMLCanvasElement
  largeur: number
  hauteur: number
  bougies: { x: number; y: number }[]
  hublots: { x: number; y: number }[]
  feux: { x: number; y: number }[]
  drapeaux: number[]
  /** Silhouettes d'avant-plan, pendues sous les ponts : toujours au-dessus des têtes. */
  pendus: { x: number; y: number; img: HTMLCanvasElement }[]
}

/** Assourdit une zone : moins de couleur, moins d'écart entre clair et sombre, autour du ton `vers`. */
function assourdir(g: Ctx, x: number, y: number, l: number, h: number, couleur: number, ecart: number, vers: [number, number, number]): void {
  const d = g.getImageData(x, y, l, h)
  const p = d.data
  for (let i = 0; i < p.length; i += 4) {
    if (!p[i + 3]) continue
    const gris = p[i]! * 0.3 + p[i + 1]! * 0.59 + p[i + 2]! * 0.11
    for (let v = 0; v < 3; v++) p[i + v] = vers[v]! + (gris + (p[i + v]! - gris) * couleur - vers[v]!) * ecart
  }
  g.putImageData(d, x, y)
}

/** Tirage reproductible : le même niveau a toujours le même décor. */
export function des(graine: number): () => number {
  let s = graine * 7919 + 17
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
}

export function bordages(g: Ctx, x: number, y: number, l: number, h: number, fond: string, clair: string, joint: string, r: () => number, long = 34): void {
  g.fillStyle = fond
  g.fillRect(x, y, l, h)
  for (let j = 0; j < h; j += 8) {
    g.fillStyle = clair
    g.fillRect(x, y + j, l, 1)
    g.fillStyle = joint
    g.fillRect(x, y + j + 7, l, 1)
    for (let i = Math.floor(r() * 40); i < l; i += long + Math.floor(r() * long)) {
      g.fillRect(x + i, y + j, 1, 7)
      g.fillRect(x + i + 3, y + j + 3, 1, 1)
      g.fillRect(x + i - 4, y + j + 3, 1, 1)
    }
  }
}

/** Bords de la coque vue de profil, pour chaque ligne : poupe à gauche, proue à droite. */
function profil(y: number, L: number, H: number): [number, number] | null {
  if (y < 26 || y > H + 58) return null
  if (y <= H) {
    const t = y / H
    const poupe = y < 4 * T ? -58 : -58 + (y - 4 * T) * 0.1
    return [Math.round(poupe), Math.round(L + 22 + 92 * Math.pow(1 - t, 1.5))]
  }
  const t = (y - H) / 58
  return [Math.round(-14 + 190 * t * t), Math.round(L + 22 - 260 * t * t)]
}

function coque(g: Ctx, L: number, H: number, r: () => number): void {
  const [c, k] = toile(L + 460, H + 80)
  const ox = 200
  bordages(k, 0, 0, c.width, c.height, COULEUR.goudron, COULEUR.goudronClair, COULEUR.goudronSombre, r)
  // Œuvres vives, sous la flottaison : plus sombres
  k.globalAlpha = 0.45
  k.fillStyle = '#16242c'
  k.fillRect(0, FLOTTAISON, c.width, c.height)
  k.globalAlpha = 1
  for (const [y, e] of [[26, 5], [4 * T + 6, 4], [8 * T + 6, 3], [FLOTTAISON - 5, 3]] as const) {
    k.fillStyle = COULEUR.or
    k.fillRect(0, y, c.width, e)
    k.fillStyle = '#8d5c3f'
    k.fillRect(0, y + e - 1, c.width, 1)
  }
  for (let y = 0; y < c.height; y++) {
    const p = profil(y, L, H)
    if (!p) {
      k.clearRect(0, y, c.width, 1)
      continue
    }
    k.clearRect(0, y, ox + p[0], 1)
    k.clearRect(ox + p[1], y, c.width, 1)
    k.fillStyle = COULEUR.trait
    const q = profil(y + 1, L, H) ?? p
    k.fillRect(ox + p[0], y, Math.max(3, q[0] - p[0] + 2), 1)
    const d = Math.max(3, p[1] - q[1] + 2)
    k.fillRect(ox + p[1] - d, y, d, 1)
  }
  g.drawImage(c, -ox, 0)
  // Beaupré et fenêtres de la poupe
  g.fillStyle = COULEUR.trait
  for (let i = 0; i < 128; i++) g.fillRect(L + 92 + i, 34 - Math.floor(i * 0.42), 1, 11 - Math.floor(i / 22))
  g.fillStyle = COULEUR.planche
  for (let i = 0; i < 126; i++) g.fillRect(L + 92 + i, 36 - Math.floor(i * 0.42), 1, 7 - Math.floor(i / 22))
  for (const y of [5 * T + 8, 9 * T + 4]) {
    g.fillStyle = COULEUR.trait
    g.fillRect(-46, y, 26, 34)
    g.fillStyle = COULEUR.lanterne
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) g.fillRect(-43 + i * 11, y + 3 + j * 10, 9, 8)
    g.fillStyle = COULEUR.flamme
    g.fillRect(-43, y + 3, 4, 3)
  }
}

export function voile(g: Ctx, x: number, y: number, l: number, h: number, teinte: 0 | 1, crane = false): void {
  const [clair, ombre, pli] = teinte ? ['#7a6a86', '#5d5070', '#463c58'] : [COULEUR.voile, COULEUR.voileOmbre, COULEUR.voilePli]
  for (let j = 0; j < h; j++) {
    const t = j / h
    const creux = Math.round(Math.sin(t * Math.PI) * 7)
    const larg = l + Math.round(t * 14)
    const gx = x - Math.round(t * 7) + creux
    g.fillStyle = COULEUR.trait
    g.fillRect(gx - 2, y + j, larg + 4, 1)
    g.fillStyle = clair!
    g.fillRect(gx, y + j, larg, 1)
    g.fillStyle = ombre!
    g.fillRect(gx + Math.round(larg * 0.78), y + j, larg - Math.round(larg * 0.78), 1)
    if (h - j < 9 && j % 2) g.fillRect(gx, y + j, larg, 1)
    g.fillStyle = pli!
    for (let k = 1; k < 5; k++) if (j % 5 < 3) g.fillRect(gx + Math.round((larg * k) / 5), y + j, 1, 1)
  }
  g.fillStyle = COULEUR.trait
  g.fillRect(x - 11, y + h, l + 22, 2)
  if (crane) {
    // Le crâne du pavillon du pack, décalqué au goudron et agrandi
    const [c, k] = toile(34, 24)
    poser(k, 'drapeau', 0, 0, 0)
    const d = k.getImageData(0, 0, 34, 24)
    let [x0, x1, y0, y1] = [34, 0, 24, 0]
    for (let i = 0; i < d.data.length; i += 4) {
      const [a, b] = [(i / 4) % 34, Math.floor(i / 136)]
      const os = d.data[i]! > 175 && a > 5
      if (os) [x0, x1, y0, y1] = [Math.min(x0, a), Math.max(x1, a), Math.min(y0, b), Math.max(y1, b)]
      d.data.set(os ? [90, 66, 66, 255] : [0, 0, 0, 0], i)
    }
    k.putImageData(d, 0, 0)
    const z = h > 90 ? 5 : 3
    const [w, v] = [x1 - x0 + 1, y1 - y0 + 1]
    g.drawImage(c, x0, y0, w, v, x + Math.round((l - w * z) / 2) + 2, y + Math.round((h - v * z) / 2), w * z, v * z)
  }
}

function mat(g: Ctx, x: number, haut: number, bas: number): void {
  g.fillStyle = COULEUR.trait
  g.fillRect(x - 8, haut, 16, bas - haut)
  g.fillStyle = '#8a5648'
  g.fillRect(x - 6, haut, 12, bas - haut)
  g.fillStyle = COULEUR.planche
  g.fillRect(x - 5, haut, 5, bas - haut)
  g.fillStyle = COULEUR.trait
  for (let y = haut + 18; y < bas; y += 46) g.fillRect(x - 8, y, 16, 4)
}

function vergue(g: Ctx, x: number, y: number, l: number): void {
  g.fillStyle = COULEUR.trait
  g.fillRect(x, y, l, 8)
  g.fillStyle = COULEUR.planche
  g.fillRect(x + 2, y + 2, l - 4, 3)
}

/** Un mât tous les dix-sept pas de pont. */
function matures(L: number): number[] {
  const n = Math.max(3, Math.round(L / T / 17))
  return Array.from({ length: n }, (_, i) => Math.round(L * (0.17 + (0.65 * i) / (n - 1))))
}

function greement(g: Ctx, L: number, nuit: boolean): void {
  const sombre = nuit ? 1 : 0
  const mats = matures(L)
  const grand = Math.floor(mats.length / 2)
  g.strokeStyle = COULEUR.trait
  for (const [i, x] of mats.entries()) {
    const haut = i === grand ? -330 : -270
    // Haubans : échelles de corde de part et d'autre
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        for (let y = -190; y < 100; y++) {
          g.fillStyle = COULEUR.trait
          g.fillRect(x + s * Math.round(6 + ((y + 190) / 290) * (58 + k * 18)), y, 1, 1)
        }
      }
      for (let y = -150; y < 90; y += 12) {
        const a = 6 + ((y + 190) / 290) * 58
        const b = 6 + ((y + 190) / 290) * 94
        g.fillRect(s > 0 ? x + a : x - b, y, b - a, 1)
      }
    }
    mat(g, x, haut, 4 * T)
    vergue(g, x - 92, haut + 34, 190)
    voile(g, x - 74, haut + 42, 150, 74, sombre as 0 | 1)
    vergue(g, x - 126, haut + 134, 258)
    voile(g, x - 104, haut + 142, 212, i === grand ? 126 : 92, sombre as 0 | 1, i === grand)
  }
}

/** Bastingage de la dunette, en arrière-plan. */
function bastingage(g: Ctx, x0: number, x1: number, y: number): void {
  g.fillStyle = COULEUR.trait
  g.fillRect(x0, y - 27, x1 - x0, 6)
  g.fillStyle = '#7d4f45'
  g.fillRect(x0, y - 26, x1 - x0, 3)
  for (let x = x0 + 6; x < x1; x += 18) {
    g.fillStyle = COULEUR.trait
    g.fillRect(x - 1, y - 22, 6, 22)
    g.fillStyle = '#6b443f'
    g.fillRect(x, y - 22, 3, 22)
  }
}

function pont(g: Ctx, carte: number[][], ligne: number, r: () => number): void {
  const large = carte[0]!.length
  for (let x = 0; x < large; x++) {
    if (!caseSolide(x, ligne, carte)) continue
    const gauche = x === 0 || carte[ligne]![x - 1] !== VIDE
    const droite = x === large - 1 || carte[ligne]![x + 1] !== VIDE
    const col = gauche && droite ? 1 : gauche ? 2 : 0
    morceau(g, 'tuiles', T + col * T, 5 * T, T, T, x * T, ligne * T)
  }
  // Entre les filets dorés du pack, de longues planches de pont
  let debut = -1
  for (let x = 0; x <= large; x++) {
    const plein = x < large && caseSolide(x, ligne, carte)
    if (plein && debut < 0) debut = x
    if (plein || debut < 0) continue
    const x0 = debut * T + (debut ? 12 : 0)
    const x1 = x * T - (x < large ? 12 : 0)
    bordages(g, x0, ligne * T + 6, x1 - x0, 20, COULEUR.planche, '#cd9170', '#6b3f3f', r, 110)
    debut = -1
  }
}

/** Une cloison ou une caisse occupe-t-elle la travée de l'abscisse x ? */
function barre(niveau: Niveau, e: number, x: number): boolean {
  const c = Math.floor(x / T)
  return [c - 1, c, c + 1].some((k) => niveau.carte[e * 4 + 3]![k] !== VIDE)
}

/** Caisse sur laquelle on monte : pleine case, dessus clair comme le bord des ponts. */
function caisse(g: Ctx, x: number, y: number): void {
  g.fillStyle = COULEUR.trait
  g.fillRect(x, y, T, T)
  for (let j = 0; j < 4; j++) {
    g.fillStyle = '#8f5c4c'
    g.fillRect(x + 2, y + 3 + j * 7, T - 4, 6)
    g.fillStyle = '#a56e59'
    g.fillRect(x + 2, y + 3 + j * 7, T - 4, 1)
  }
  g.fillStyle = '#6f463f'
  for (let i = 0; i < 24; i++) g.fillRect(x + 4 + i, y + 27 - i, 3, 3)
  for (const dx of [2, T - 7]) {
    g.fillStyle = COULEUR.trait
    g.fillRect(x + dx - 1, y + 2, 7, T - 3)
    g.fillStyle = '#b0735a'
    g.fillRect(x + dx, y + 2, 5, T - 4)
    g.fillStyle = COULEUR.trait
    g.fillRect(x + dx + 2, y + 6, 1, 1)
    g.fillRect(x + dx + 2, y + 25, 1, 1)
  }
  g.fillStyle = '#d3a684'
  g.fillRect(x + 1, y, T - 2, 2)
}

/** Échelle de bois, du pont (y) jusqu'au plancher du dessous. */
function echelle(g: Ctx, x: number, y: number, h: number): void {
  g.fillStyle = '#1c161b'
  g.fillRect(x + 4, y + 2, T - 8, T - 4)
  for (let j = y + 6; j < y + h; j += 9) {
    g.fillStyle = COULEUR.trait
    g.fillRect(x + 6, j - 1, T - 12, 5)
    g.fillStyle = '#c48a66'
    g.fillRect(x + 7, j, T - 14, 2)
  }
  for (const dx of [4, T - 9]) {
    g.fillStyle = COULEUR.trait
    g.fillRect(x + dx - 1, y - 2, 7, h + 2)
    g.fillStyle = '#b57c5c'
    g.fillRect(x + dx, y - 1, 5, h)
    g.fillStyle = '#dcae86'
    g.fillRect(x + dx, y - 1, 2, h)
  }
}

/** Fourneau de brique : le feu est la lumière du pont. */
function fourneau(g: Ctx, x: number, bas: number): void {
  g.fillStyle = COULEUR.trait
  g.fillRect(x, bas - 46, 60, 46)
  for (let j = 0; j < 7; j++) {
    for (let i = 0; i < 5; i++) {
      g.fillStyle = (i + j) % 3 ? '#8a5a52' : '#9c6a5e'
      g.fillRect(x + 2 + i * 12 - (j % 2) * 4 + (i === 0 && j % 2 ? 4 : 0), bas - 40 + j * 6, i === 0 && j % 2 ? 7 : 11, 5)
    }
  }
  g.fillStyle = COULEUR.trait
  g.fillRect(x - 3, bas - 48, 66, 7)
  g.fillStyle = '#b9a79a'
  g.fillRect(x - 2, bas - 47, 64, 3)
  // Conduit
  g.fillStyle = COULEUR.trait
  g.fillRect(x + 38, bas - 96, 16, 49)
  g.fillStyle = '#6d6f7e'
  g.fillRect(x + 40, bas - 96, 6, 48)
  // Gueule du four
  g.fillStyle = '#1c161b'
  g.fillRect(x + 12, bas - 28, 26, 24)
  g.fillRect(x + 15, bas - 31, 20, 4)
  for (const [i, h, c] of [[0, 12, '#d9713f'], [6, 17, '#f2b45a'], [12, 14, '#d9713f'], [18, 9, '#f2b45a'], [8, 9, '#fff0c4']] as const) {
    g.fillStyle = c
    g.fillRect(x + 14 + i, bas - 5 - h, 5, h)
  }
  // Marmite
  g.fillStyle = COULEUR.trait
  g.fillRect(x + 8, bas - 66, 26, 19)
  g.fillRect(x + 5, bas - 68, 32, 4)
  g.fillStyle = '#5b5f73'
  g.fillRect(x + 10, bas - 64, 22, 15)
  g.fillStyle = '#8389a0'
  g.fillRect(x + 11, bas - 63, 4, 10)
}

/** Poêles, louches et jambons pendus à une barre. */
function batterieDeCuisine(g: Ctx, x: number, y: number): void {
  g.fillStyle = COULEUR.trait
  g.fillRect(x, y, 80, 4)
  for (let i = 0; i < 5; i++) {
    const cx = x + 8 + i * 16
    g.fillStyle = COULEUR.trait
    g.fillRect(cx, y + 3, 2, 14)
    if (i % 3 === 0) {
      g.fillRect(cx - 6, y + 16, 14, 14)
      g.fillStyle = '#7d8196'
      g.fillRect(cx - 5, y + 17, 12, 12)
      g.fillStyle = '#a9adbd'
      g.fillRect(cx - 4, y + 18, 3, 7)
    } else if (i % 3 === 1) {
      g.fillRect(cx - 5, y + 12, 12, 22)
      g.fillStyle = '#b5665a'
      g.fillRect(cx - 4, y + 16, 10, 17)
      g.fillStyle = '#e0b7a0'
      g.fillRect(cx - 1, y + 13, 4, 5)
    } else {
      g.fillRect(cx - 1, y + 12, 4, 16)
      g.fillRect(cx - 4, y + 26, 10, 7)
      g.fillStyle = '#d0a45c'
      g.fillRect(cx - 3, y + 27, 8, 5)
    }
  }
}

function cloison(g: Ctx, x: number, y0: number, y1: number): void {
  for (let y = y0; y < y1; y++) {
    const bout = y === y0 ? 1 : y === y1 - 1 ? 3 : 2
    morceau(g, 'tuiles', 5 * T, bout * T, T, T, x * T, y * T)
  }
  // Un poteau : le fil du bois est vertical
  const [h0, h1] = [y0 * T + 9, y1 * T - 9]
  for (const [i, c] of ['#cd9170', COULEUR.planche, COULEUR.planche, '#9a5f50', '#6b3f3f', '#c48566', COULEUR.planche, '#9a5f50'].entries()) {
    g.fillStyle = c
    g.fillRect(x * T + 4 + i * 3, h0, 3, h1 - h0)
  }
  g.fillStyle = COULEUR.trait
  for (let y = h0 + 40; y < h1 - 10; y += 64) g.fillRect(x * T + 2, y, 28, 5)
}

interface Lumiere {
  x: number
  y: number
  r: number
  chaude: boolean
}

/** Fond d'un pont : le mur du pack, assombri puis éclairé par paliers tramés. */
function eclairer(g: Ctx, x: number, y: number, l: number, h: number, lumieres: Lumiere[], froid: number): void {
  const d = g.getImageData(x, y, l, h)
  const p = d.data
  const trame = [0, 0.5, 0.75, 0.25]
  for (let j = 0; j < h; j++) {
    const wy = y - MARGE.haut + j
    for (let i = 0; i < l; i++) {
      const wx = x - MARGE.gauche + i
      let chaud = 0
      let bleu = 0
      for (const s of lumieres) {
        const dx = wx - s.x
        if (dx > s.r || dx < -s.r) continue
        const v = 1 - Math.hypot(dx, (wy - s.y) * 1.15) / s.r
        if (s.chaude) chaud = Math.max(chaud, v)
        else bleu = Math.max(bleu, v)
      }
      const seuil = trame[(i & 1) + (j & 1) * 2]!
      const palier = (v: number) => (v <= 0 ? 0 : Math.min(4, Math.floor(v * 5 + seuil)) / 4)
      const a = palier(chaud)
      const b = palier(bleu)
      const k = (j * l + i) * 4
      // Ombre goudronnée : on garde peu de lumière du mur, puis on en rend près des sources
      const m = 0.24 + 0.24 * a + 0.08 * b
      p[k] = p[k]! * m * (1 + 0.1 * a - froid * 0.18) + 10 * a
      p[k + 1] = p[k + 1]! * m * (1 + 0.02 * a) + 6 * a + 5 * b
      p[k + 2] = p[k + 2]! * m * (0.98 - 0.22 * a + 0.16 * b + froid * 0.12) + 10 * b
    }
  }
  g.putImageData(d, x, y)
}

function hamac(g: Ctx, x: number, y: number, r: () => number): void {
  g.fillStyle = COULEUR.trait
  for (let i = 0; i < 64; i++) {
    const c = Math.round(Math.sin((i / 63) * Math.PI) * 15)
    g.fillStyle = COULEUR.trait
    g.fillRect(x + i, y + c - 1, 1, i > 12 && i < 52 ? 9 : 3)
    if (i > 12 && i < 52) {
      g.fillStyle = i % 9 < 2 ? '#9d8f86' : '#cfc0a8'
      g.fillRect(x + i, y + c, 1, 7)
    }
  }
  if (r() > 0.4) {
    g.fillStyle = COULEUR.trait
    g.fillRect(x + 17, y + 5, 15, 7)
    g.fillStyle = '#8fa9b0'
    g.fillRect(x + 18, y + 6, 13, 5)
  }
}

/** Écouvillons et refouloirs, rangés debout contre la muraille. */
function ratelier(g: Ctx, x: number, bas: number): void {
  for (let i = 0; i < 4; i++) {
    g.fillStyle = COULEUR.trait
    g.fillRect(x + i * 12, bas - 56, 5, 56)
    g.fillStyle = COULEUR.planche
    g.fillRect(x + i * 12 + 1, bas - 55, 2, 55)
    g.fillStyle = COULEUR.trait
    g.fillRect(x + i * 12 - 3, bas - 60, 11, i % 2 ? 12 : 7)
    g.fillStyle = i % 2 ? '#cfc0a8' : COULEUR.planche
    g.fillRect(x + i * 12 - 2, bas - 59, 9, i % 2 ? 10 : 5)
  }
  g.fillStyle = COULEUR.trait
  g.fillRect(x - 6, bas - 34, 54, 5)
}

const NOIR = '#191319'
const REFLET = '#453338'
/** Cordage lové, poulie ou filet, en silhouette. Aucun ne descend à plus de 34 px du plafond. */
function pendu(genre: number): HTMLCanvasElement {
  const [c, g] = toile(40, 36)
  g.fillStyle = NOIR
  if (genre === 0) {
    g.fillRect(19, 0, 2, 14)
    const anneau = (de: number, a: number, e: number) => {
      for (let i = de; i < a; i++) {
        const t = (i / 26) * Math.PI * 2
        g.fillRect(Math.round(20 + Math.cos(t) * 7) - 2, Math.round(22 + Math.sin(t) * 9) - 2, e, e)
      }
    }
    anneau(0, 26, 4)
    g.fillStyle = REFLET
    anneau(14, 20, 2)
  } else if (genre === 1) {
    g.fillRect(12, 0, 2, 12)
    g.fillRect(24, 0, 2, 34)
    g.fillRect(8, 11, 18, 14)
    g.fillRect(10, 9, 14, 18)
    g.fillStyle = REFLET
    g.fillRect(10, 11, 2, 12)
    g.fillRect(15, 16, 4, 4)
  } else {
    for (let x = 0; x < 40; x++) {
      const bas = Math.round(10 + Math.sin((x / 39) * Math.PI) * 16)
      for (let y = 0; y < bas; y++) if ((x + y) % 7 < 1 || (x - y + 70) % 7 < 1 || y > bas - 3) g.fillRect(x, y, 1, 1)
    }
  }
  return c
}

function etagere(g: Ctx, x: number, y: number, r: () => number): void {
  for (const dy of [0, 26]) {
    morceau(g, 'poutres', T, T, 3 * T, T, x, y + dy)
    for (let i = 0; i < 4; i++) poser(g, 'fut', 2 + Math.floor(r() * 4), x + 2 + i * 21, y + dy - 22)
  }
}

export function peindreNavire(niveau: Niveau, numero: number): Navire {
  const large = niveau.carte[0]!.length
  const L = large * T
  const H = 17 * T
  const [c, g] = toile(MARGE.gauche + L + MARGE.droite, MARGE.haut + H + MARGE.bas)
  const r = des(numero)
  const nuit = deNuit(niveau.ambiance)
  const nav: Navire = { toile: c, largeur: L, hauteur: H, bougies: [], hublots: [], feux: [], drapeaux: [L - 2.4 * T], pendus: [] }
  g.translate(MARGE.gauche, MARGE.haut)

  greement(g, L, nuit)
  coque(g, L, H, r)

  // Dunette : le ciel passe par-dessus le bastingage
  g.clearRect(T, 26, L - 2 * T, 3 * T + 6)
  for (const x of matures(L)) mat(g, x, 26, 4 * T)
  bastingage(g, T, L - T, 4 * T)

  // Intérieurs
  const libre = (x: number, etage: number, marge = 40) =>
    !niveau.portes.some((p) => Math.floor(p.y / 58 / 4) === etage && Math.abs((p.x / 58) * T + 22 - x) < marge)
  const lumieres: Lumiere[] = []
  const y0 = (e: number) => (e * 4 + 1) * T
  for (let e = 1; e < 4; e++) {
    bordages(g, T, y0(e) - T, L - 2 * T, 4 * T, '#a87f78', '#bb9087', '#74535a', r, 90)
    // Membrures : les côtes du navire rythment la coupe
    for (let x = 4 * T; x < L - T; x += 5 * T) {
      g.fillStyle = '#6b4a4c'
      g.fillRect(x - 5, y0(e), 10, 3 * T)
      g.fillStyle = '#8a5f5a'
      g.fillRect(x - 4, y0(e), 3, 3 * T)
      for (let i = 0; i < 12; i++) {
        g.fillStyle = '#6b4a4c'
        g.fillRect(x - 5 - (12 - i), y0(e) + i, 34 - 2 * i, 1)
      }
    }
  }
  const sol = (nom: Nom, i: number, x: number, e: number, miroir = false, dy = 0) => {
    const [, h] = taille(nom)
    poser(g, nom, i, x, y0(e) + 3 * T - h + dy, miroir)
  }

  const travee: Record<Decor, (x: number, e: number, n: number) => void> = {
    batterie: (x, e, n) => {
      nav.hublots.push({ x: x - 16, y: y0(e) + 22 })
      lumieres.push({ x: x - 8, y: y0(e) + 58, r: 66, chaude: false })
      if (n % 2) for (const [i, j] of [[0, 0], [11, 0], [22, 0], [5, -9], [16, -9]] as const) poser(g, 'boulet', 0, x - 20 + i, y0(e) + 3 * T - 14 + j)
      else ratelier(g, x - 22, y0(e) + 3 * T)
    },
    cabines: (x, e, n) => {
      const genre = (n + numero) % 4
      if (genre === 0) hamac(g, x - 32, y0(e) + 30, r)
      else if (genre === 1) {
        nav.hublots.push({ x: x - 16, y: y0(e) + 18 })
        lumieres.push({ x: x - 6, y: y0(e) + 56, r: 64, chaude: false })
        sol('fut', 3, x + 12, e)
      } else if (genre === 2) etagere(g, x - 48, y0(e) + 30, r)
      else for (const dx of [-34, 2]) poser(g, 'carte', 0, x + dx, y0(e) + 20)
    },
    cuisine: (x, e, n) => {
      if (n % 3 === 0) {
        fourneau(g, x - 30, y0(e) + 3 * T)
        nav.feux.push({ x: x - 16, y: y0(e) + 3 * T - 5 })
        lumieres.push({ x, y: y0(e) + 3 * T - 16, r: 92, chaude: true })
      } else if (n % 3 === 1) batterieDeCuisine(g, x - 40, y0(e) + 14)
      else etagere(g, x - 48, y0(e) + 26, r)
    },
    cale: (x, e, n) => {
      if ((n + numero) % 3 === 2) {
        poser(g, 'chaine_g', 0, x - 28, y0(e))
        poser(g, 'chaine_p', 0, x + 4, y0(e))
        return
      }
      // Cargaison contre la muraille. Pas de baril ici : un baril visible est toujours un baril de poudre
      const [l, h] = taille('caisse')
      for (const [i, j] of [[-1.5, 0], [-0.5, 0], [0.5, 0], [-1, 1], [0, 1], [-0.5, 2]] as const) {
        if (j < 2 || r() > 0.4) poser(g, 'caisse', 0, x + i * (l + 1), y0(e) + 3 * T - h - (h - 5) * j)
      }
    },
  }
  // Chaque travée reçoit le mobilier de son pont : sabords, hamacs, fourneaux ou cargaison
  for (let e = 1; e < 4; e++) {
    const genre = niveau.decor[e - 1]!
    for (let x = 6.5 * T, n = 0; x < L - 3 * T; x += 5 * T, n++) {
      if (libre(x, e, 60) && !barre(niveau, e, x)) travee[genre](x, e, n)
    }
  }
  // Lanternes, au milieu des membrures
  for (let e = 1; e < 4; e++) {
    for (let x = (e % 2 ? 4 : 9) * T; x < L - T; x += 10 * T) {
      if (niveau.carte[e * 4]![Math.floor(x / T)] === VIDE || barre(niveau, e, x)) x += T * 3
      poser(g, 'chaine_p', 0, x - 16, y0(e))
      nav.bougies.push({ x, y: y0(e) + 38 })
      lumieres.push({ x, y: y0(e) + 36, r: e === 3 ? 118 : 146, chaude: true })
    }
    for (const p of niveau.portes) {
      if (Math.floor(p.y / 58 / 4) === e) lumieres.push({ x: (p.x / 58) * T + 22, y: y0(e) + 54, r: 62, chaude: true })
    }
  }
  g.setTransform(1, 0, 0, 1, 0, 0)
  for (let e = 1; e < 4; e++) eclairer(g, MARGE.gauche + T, MARGE.haut + y0(e) - T, L - 2 * T, 4 * T, lumieres, e === 3 ? 1 : 0)
  assourdir(g, MARGE.gauche + T, MARGE.haut + 4 * T, L - 2 * T, 13 * T, 0.62, 0.72, [36, 31, 40])
  g.translate(MARGE.gauche, MARGE.haut)

  // Ossature : tout ce qui arrête le joueur est clair, doré et cerné
  cloison(g, 0, 1, 17)
  cloison(g, large - 1, 1, 17)
  for (const ligne of [4, 8, 12, 16]) pont(g, niveau.carte, ligne, r)
  for (let e = 1; e < 4; e++) for (let x = 1; x < large - 1; x++) if (niveau.carte[e * 4 + 1]![x] !== VIDE) cloison(g, x, e * 4 + 1, e * 4 + 4)
  g.setTransform(1, 0, 0, 1, 0, 0)
  // Le gréement et la lisse s'effacent derrière la dunette ; l'ossature garde un ton moyen
  assourdir(g, 0, 0, c.width, MARGE.haut + 4 * T, 0.6, 0.55, PLEIN_AIR[niveau.ambiance])
  assourdir(g, 0, MARGE.haut + 4 * T, MARGE.gauche + T, H + MARGE.bas - 4 * T, 0.7, 0.75, [44, 36, 42])
  assourdir(g, MARGE.gauche + L - T, MARGE.haut + 4 * T, MARGE.droite + T, H + MARGE.bas - 4 * T, 0.7, 0.75, [44, 36, 42])
  for (const ligne of [4, 8, 12, 16]) assourdir(g, MARGE.gauche + T, MARGE.haut + ligne * T, L - 2 * T, T, 0.62, 0.62, [66, 50, 52])
  g.translate(MARGE.gauche, MARGE.haut)
  // Le bord où l'on marche est la ligne la plus claire du décor
  for (const ligne of [4, 8, 12, 16]) {
    for (let x = 1; x < large - 1; x++) {
      if (!caseSolide(x, ligne, niveau.carte)) continue
      g.fillStyle = '#d3a684'
      g.fillRect(x * T, ligne * T, T, 1)
      g.fillStyle = '#9a7262'
      g.fillRect(x * T, ligne * T + 1, T, 1)
    }
  }
  for (let y = 1; y < 16; y++) {
    for (let x = 1; x < large - 1; x++) {
      if (niveau.carte[y]![x] === CAISSE) caisse(g, x * T, y * T)
      else if (niveau.carte[y]![x] === ECHELLE) echelle(g, x * T, y * T, 4 * T)
    }
  }
  const silhouettes = [0, 1, 2].map(pendu)
  for (let e = 1; e < 4; e++) {
    for (let x = (3 + e * 2) * T, n = e; x < L - 3 * T; x += (6 + (n % 3)) * T, n++) {
      if (niveau.carte[e * 4]![Math.floor(x / T)] === 0) nav.pendus.push({ x, y: y0(e), img: silhouettes[n % 3]! })
    }
  }
  // La ligne 0 est solide : c'est la grande vergue, voile ferlée
  for (let x = 0; x < L; x += 4 * T) morceau(g, 'poutres', T, 2 * T, 4 * T, T, x, 14)
  for (let x = 6; x < L - 6; x++) {
    const v = Math.round(Math.abs(Math.sin(x / 13)) * 5)
    g.fillStyle = COULEUR.trait
    g.fillRect(x, 6 - v, 1, 15 + v)
    g.fillStyle = nuit ? (x % 41 < 26 ? '#7a6a86' : '#5d5070') : x % 41 < 26 ? COULEUR.voile : COULEUR.voileOmbre
    g.fillRect(x, 8 - v, 1, 11 + v)
    if (x % 41 < 2) {
      g.fillStyle = COULEUR.trait
      g.fillRect(x, 6 - v, 1, 17 + v)
    }
  }
  g.setTransform(1, 0, 0, 1, 0, 0)
  assourdir(g, MARGE.gauche, MARGE.haut, L, 26, 0.6, 0.5, PLEIN_AIR[niveau.ambiance])
  g.translate(MARGE.gauche, MARGE.haut)
  // Une porte sur la dunette ouvre dans un roufle, pas dans le vide
  for (const p of niveau.portes) {
    if (p.y / 58 > 4) continue
    const x = Math.round((p.x / 58) * T + 22) - 44
    const l = Math.min(88, L - T - x)
    bordages(g, x, 4 * T - 66, l, 66, '#5c3f42', '#6f4d4d', COULEUR.goudron, r, 60)
    g.fillStyle = COULEUR.trait
    g.fillRect(x - 5, 4 * T - 73, Math.min(98, L - T - x + 5), 9)
    g.fillStyle = COULEUR.or
    g.fillRect(x - 4, 4 * T - 72, Math.min(96, L - T - x + 4), 3)
    g.fillStyle = COULEUR.trait
    g.fillRect(x, 4 * T - 66, 2, 66)
    if (l === 88) g.fillRect(x + l - 2, 4 * T - 66, 2, 66)
  }
  // Barre sur la dunette
  if (libre(3 * T, 0)) {
    g.fillStyle = COULEUR.trait
    g.fillRect(2 * T - 2, 4 * T - 16, 8, 16)
    poser(g, 'barre', 0, 2 * T - 14, 4 * T - 42)
  }
  // Le nom, sur le flanc
  ecrire(g, NOMS[numero - 1]!, L + 18, 5 * T + 4, 1, 10)
  return nav
}
