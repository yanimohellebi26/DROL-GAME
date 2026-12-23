// Ciel et mer, derrière et devant le navire. Tout est posé au pixel d'art près.
import { poser, toile, type Ctx } from './atlas'
import type { Ambiance } from '../sim/niveaux'
import { COULEUR, des, FLOTTAISON } from './navire'

/** 1 : fin d'après-midi, 2 : matin clair, 3 : crépuscule, 4 : grisaille, 5 : orage de nuit, 6 : clair de lune. */
const BANDES: Record<Ambiance, string[]> = {
  1: ['#4a6a7f', '#64828f', '#87958f', '#a89f88', '#b79f7d', '#bd9973', '#b98f6c'],
  2: ['#5d7f90', '#6f909b', '#839fa5', '#97adac', '#a9b8b1', '#b8c1b4', '#c4c7b5'],
  3: ['#3d4358', '#4f4e62', '#665a68', '#7f676b', '#96756c', '#a8826c', '#b38c6c'],
  4: ['#4d5f66', '#586b70', '#647779', '#708381', '#7c8d89', '#869690', '#8f9d95'],
  5: ['#10161f', '#141c27', '#19232f', '#1f2b38', '#263441', '#2e3d4a', '#364752'],
  6: ['#101a2e', '#142238', '#1a2b45', '#213752', '#2a4660', '#35566d', '#42677a'],
}
interface Mer { fond: string[]; devant: string; crete: string }
const JOUR: Mer = { fond: ['#3f8590', '#2f6f7e', '#275f6e', '#1f4d5c', '#183d4b'], devant: '#2f6f7e', crete: COULEUR.ecume }
const GRIS: Mer = { fond: ['#4a7078', '#3b606a', '#30525c', '#27444e', '#1f3841'], devant: '#3b606a', crete: '#cfdcd4' }
const NUIT: Mer = { fond: ['#24505f', '#1d4351', '#183846', '#132d3a', '#0f242f'], devant: '#1d4351', crete: '#a9c6c9' }
const MER: Record<Ambiance, Mer> = { 1: JOUR, 2: JOUR, 3: GRIS, 4: GRIS, 5: NUIT, 6: NUIT }

/** Nuages d'une seule teinte, à peine plus clairs que le ciel : les acteurs passent devant. */
const BANC: Record<Ambiance, string> = { 1: '#b9b39d', 2: '#c3cabd', 3: '#a08478', 4: '#8d9a94', 5: '#253240', 6: '#1f3350' }
const PETITS: Record<Ambiance, string> = { 1: '#93a09b', 2: '#a9bab8', 3: '#77656c', 4: '#76867f', 5: '#1c2733', 6: '#2b4362' }

let cache: { cle: string; img: HTMLCanvasElement } | null = null

function voute(L: number, H: number, a: Ambiance): HTMLCanvasElement {
  const cle = `${L}x${H}/${a}`
  if (cache?.cle === cle) return cache.img
  const [c, g] = toile(L, H)
  const b = BANDES[a]
  const haut = Math.ceil(H / b.length)
  for (let i = 0; i < b.length; i++) {
    g.fillStyle = b[i]!
    g.fillRect(0, i * haut, L, haut)
    if (!i) continue
    // Passage tramé d'une bande à l'autre
    g.fillStyle = b[i - 1]!
    for (let x = 0; x < L; x += 2) {
      g.fillRect(x, i * haut, 1, 1)
      g.fillRect(x + 1, i * haut + 1, 1, 1)
      if (x % 4 === 0) g.fillRect(x, i * haut + 3, 1, 1)
    }
  }
  const r = des(a * 31)
  if (a === 6) {
    for (let i = 0; i < (L * H) / 1500; i++) {
      g.fillStyle = r() > 0.7 ? '#dfe9e2' : '#6f8ba0'
      g.fillRect(Math.floor(r() * L), Math.floor(r() * H * 0.7), 1, 1)
    }
  }
  // Soleil ou lune ; rien par temps couvert ni sous l'orage
  const astre = { 1: [0.74, 0.56, 23, '#d9c79c'], 2: [0.24, 0.3, 19, '#dfddc4'], 3: [0.7, 0.6, 26, '#cf9a72'], 6: [0.78, 0.24, 17, '#e8ecdc'] }[a as 1] as [number, number, number, string] | undefined
  if (astre) {
    const [fx, fy, d, teinte] = astre
    const [x, y] = [Math.round(L * fx), Math.round(H * fy)]
    g.fillStyle = teinte
    for (let j = -d; j <= d; j++) {
      const l = Math.round(Math.sqrt(d * d - j * j))
      g.fillRect(x - l, y + j, l * 2, 1)
    }
    if (a === 6) {
      g.fillStyle = '#c3cfc8'
      for (const [i, j, l, h] of [[-8, -6, 6, 4], [2, 3, 8, 5], [-4, 8, 4, 3], [5, -9, 3, 3]] as const) g.fillRect(x + i, y + j, l, h)
    }
  }
  cache = { cle, img: c }
  return c
}

/** Fond d'écran : ciel, soleil ou lune, nuages. cx et cy sont le coin haut gauche de la vue. */
export function peindreCiel(g: Ctx, L: number, H: number, cx: number, cy: number, t: number, a: Ambiance, horizon = FLOTTAISON - 24): void {
  g.drawImage(voute(L, H, a), 0, 0)
  const sol = Math.round(horizon - cy)
  // Banc de nuages posé sur l'horizon, puis petits nuages qui dérivent
  const base = Math.min(sol, Math.round(H * 0.62 - cy * 0.15))
  for (let i = -1; i <= Math.ceil(L / 448) + 1; i++) {
    const x = i * 448 - (((cx * 0.12 + t * 0.002) % 448) + 448) % 448
    poser(g, 'nuages', 0, x, base - 101, false, BANC[a])
  }
  g.fillStyle = BANC[a]
  if (sol > base) g.fillRect(0, base, L, sol - base)
  const large = L + 300
  for (const [n, k, dy, v] of [['nuage1', 60, 0.12, 0.006], ['nuage2', 330, 0.26, 0.004], ['nuage3', 560, 0.07, 0.005]] as const) {
    const x = ((((k + t * v - cx * 0.2) % large) + large) % large) - 150
    poser(g, n, 0, x, H * dy - cy * 0.1 + 10, false, PETITS[a])
  }
}

export function houle(x: number, t: number): number {
  return Math.round(Math.sin(x / 17 + t / 620) * 1.3 + Math.sin(x / 41 - t / 940) * 1.2)
}

/** Mer derrière le navire : l'horizon est un peu plus haut que la ligne de flottaison. */
export function peindreMer(g: Ctx, L: number, H: number, cx: number, cy: number, t: number, a: Ambiance, horizon = FLOTTAISON - 24): void {
  const y = Math.round(horizon - cy)
  if (y > H) return
  const m = MER[a]
  for (let i = 0; i < m.fond.length; i++) {
    const haut = y + (i ? 14 + (i - 1) * 46 : 0)
    g.fillStyle = m.fond[i]!
    g.fillRect(0, haut, L, H - haut)
  }
  g.fillStyle = m.crete
  for (let i = 0; i < 26; i++) {
    const w = 6 + ((i * 37) % 22)
    const x = ((((i * 149 - cx * (0.35 + (i % 4) * 0.12) + Math.sin(t / 1400 + i) * 6) % (L + 60)) + L + 60) % (L + 60)) - 30
    g.fillRect(Math.round(x), y + 2 + ((i * 53) % 22), w, 1)
  }
}

/** Mer au premier plan, sur la coque et non sur la coupe. `trous` : intervalles laissés secs. */
export function peindreFlots(g: Ctx, L: number, H: number, cx: number, cy: number, t: number, a: Ambiance, y0: number, sec: [number, number], fondSec: number): void {
  const m = MER[a]
  const y = Math.round(y0 - cy)
  if (y > H) return
  const [g0, d0] = [Math.round(sec[0] - cx), Math.round(sec[1] - cx)]
  const bas = Math.round(fondSec - cy)
  g.fillStyle = m.devant
  g.globalAlpha = 0.62
  if (g0 > 0) g.fillRect(0, y + 3, g0, H - y)
  if (d0 < L) g.fillRect(Math.max(0, d0), y + 3, L - Math.max(0, d0), H - y)
  if (bas < H) g.fillRect(Math.max(0, g0), bas, Math.min(L, d0) - Math.max(0, g0), H - bas)
  g.globalAlpha = 1
  for (let x = 0; x < L; x += 3) {
    if (x + 3 > g0 && x < d0) {
      x = Math.max(x, d0 - 3)
      continue
    }
    const h = houle(x + cx, t)
    g.fillStyle = m.crete
    g.fillRect(x, y + h, 3, 1)
    g.fillStyle = m.devant
    g.fillRect(x, y + h + 1, 3, 4 - h)
  }
}

/** Pluie oblique sur la dunette et la mer ; `sol` est le bord bas de la zone mouillée. */
export function peindrePluie(g: Ctx, L: number, sol: number, cx: number, t: number): void {
  if (sol <= 0) return
  g.fillStyle = '#7f9aa6'
  g.globalAlpha = 0.5
  for (let i = 0; i < Math.round(L / 5); i++) {
    const v = 0.42 + (i % 5) * 0.05
    const y = ((i * 97 + t * v) % (sol + 30)) - 20
    const x = ((((i * 53 - t * 0.12 - cx * 0.9) % (L + 40)) + L + 40) % (L + 40)) - 20
    for (let k = 0; k < 9; k += 3) if (y + k < sol) g.fillRect(Math.round(x - k / 3), Math.round(y + k), 1, 3)
  }
  g.globalAlpha = 1
}
