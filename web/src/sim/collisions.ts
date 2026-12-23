// Portage de utils.HelpMethods et Niveaux.Level (Java). Mêmes unités : des pixels de la fenêtre
// Java, avec des cases de 58 px. Les positions passent par Math.fround, car Java les garde en float.

export const CASE = 58
export const CASES_EN_LARGEUR = 30
export const CASES_EN_HAUTEUR = 17
export const HAUTEUR = CASE * CASES_EN_HAUTEUR
export const VIDE = 11

export interface Boite {
  x: number
  y: number
  l: number
  h: number
}

export type Carte = number[][]

export interface Point {
  x: number
  y: number
}

export interface Niveau {
  carte: Carte
  portes: Point[]
  rois: Point[]
  grenouilles: Point[]
}

const f = Math.fround
const ent = Math.trunc

/** Rouge : décor. Vert à 1 : porte. Bleu à 0 : roi, bleu à 1 : grenouille. */
export function lireNiveau(rgba: ArrayLike<number>, largeur: number, hauteur: number): Niveau {
  const n: Niveau = { carte: [], portes: [], rois: [], grenouilles: [] }
  for (let y = 0; y < hauteur; y++) {
    const ligne: number[] = []
    for (let x = 0; x < largeur; x++) {
      const i = (y * largeur + x) * 4
      const rouge = rgba[i]!
      ligne.push(rouge >= 48 ? 0 : rouge)
      const p = { x: x * CASE, y: y * CASE }
      if (rgba[i + 1] === 1) n.portes.push(p)
      if (rgba[i + 2] === 0) n.rois.push(p)
      if (rgba[i + 2] === 1) n.grenouilles.push(p)
    }
    n.carte.push(ligne)
  }
  return n
}

export function caseSolide(cx: number, cy: number, carte: Carte): boolean {
  return carte[cy]![cx] !== VIDE
}

function solide(x: number, y: number, carte: Carte): boolean {
  if (x < 0 || x >= carte[0]!.length * CASE) return true
  if (y < 0 || y >= HAUTEUR) return true
  return caseSolide(ent(x / CASE), ent(y / CASE), carte)
}

export function peutAller(x: number, y: number, l: number, h: number, carte: Carte): boolean {
  x = f(x)
  y = f(y)
  return !solide(x, y, carte) && !solide(f(x + l), f(y + h), carte) && !solide(f(x + l), y, carte) && !solide(x, f(y + h), carte)
}

export function xContreMur(b: Boite, vx: number): number {
  const bord = ent(ent(b.x) / CASE) * CASE
  return vx > 0 ? bord + ent(CASE - b.l) - 1 : bord
}

export function ySousPlafondOuSurSol(b: Boite, vy: number): number {
  const bord = ent(ent(b.y) / CASE) * CASE
  return vy > 0 ? bord + ent(CASE - b.h) - 1 : bord
}

export function auSol(b: Boite, carte: Carte): boolean {
  const bas = f(f(b.y + b.h) + 1)
  return solide(b.x, bas, carte) || solide(f(b.x + b.l), bas, carte)
}

/** Reste-t-il du sol devant, dans le sens de la marche ? */
export function solDevant(b: Boite, vx: number, carte: Carte): boolean {
  const bas = f(f(b.y + b.h) + 1)
  return solide(f(vx > 0 ? b.x + b.l : b.x + vx), bas, carte)
}

/** Ni mur ni trou entre les deux boîtes, sur la ligne `cy`. */
export function vueDegagee(carte: Carte, a: Boite, b: Boite, cy: number): boolean {
  const xa = ent(a.x / CASE)
  const xb = ent(b.x / CASE)
  for (let x = Math.min(xa, xb); x < Math.max(xa, xb); x++) {
    if (caseSolide(x, cy, carte) || !caseSolide(x, cy + 1, carte)) return false
  }
  return true
}

export function seTouchent(a: Boite, b: Boite): boolean {
  return a.x + a.l > b.x && a.y + a.h > b.y && a.x < b.x + b.l && a.y < b.y + b.h
}
