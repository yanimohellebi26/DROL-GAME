// Ciel et mer, derrière et devant le navire. Tout est posé au pixel d'art près.
import { poser, toile, type Ctx } from './atlas'
import { COULEUR, des, FLOTTAISON } from './navire'

export type Ambiance = 1 | 2 // 1 : fin d'après-midi, 2 : nuit

const BANDES: Record<Ambiance, string[]> = {
  1: ['#4a6a7f', '#64828f', '#87958f', '#a89f88', '#b79f7d', '#bd9973', '#b98f6c'],
  2: ['#101a2e', '#142238', '#1a2b45', '#213752', '#2a4660', '#35566d', '#42677a'],
}
const MER: Record<Ambiance, { fond: string[]; devant: string; crete: string }> = {
  1: { fond: ['#3f8590', '#2f6f7e', '#275f6e', '#1f4d5c', '#183d4b'], devant: '#2f6f7e', crete: COULEUR.ecume },
  2: { fond: ['#24505f', '#1d4351', '#183846', '#132d3a', '#0f242f'], devant: '#1d4351', crete: '#a9c6c9' },
}

/** Nuages d'une seule teinte, à peine plus clairs que le ciel : les acteurs passent devant. */
const BRUME = '#b9b39d'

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
  if (a === 2) {
    for (let i = 0; i < (L * H) / 1500; i++) {
      g.fillStyle = r() > 0.7 ? '#dfe9e2' : '#6f8ba0'
      g.fillRect(Math.floor(r() * L), Math.floor(r() * H * 0.7), 1, 1)
    }
  }
  const [x, y, d] = a === 1 ? [Math.round(L * 0.74), Math.round(H * 0.56), 23] : [Math.round(L * 0.78), Math.round(H * 0.24), 17]
  for (let j = -d; j <= d; j++) {
    const l = Math.round(Math.sqrt(d * d - j * j))
    g.fillStyle = a === 1 ? '#d9c79c' : '#e8ecdc'
    g.fillRect(x - l, y + j, l * 2, 1)
  }
  if (a === 2) {
    g.fillStyle = '#c3cfc8'
    for (const [i, j, l, h] of [[-8, -6, 6, 4], [2, 3, 8, 5], [-4, 8, 4, 3], [5, -9, 3, 3]] as const) g.fillRect(x + i, y + j, l, h)
  }
  cache = { cle, img: c }
  return c
}

/** Fond d'écran : ciel, soleil ou lune, nuages. cx et cy sont le coin haut gauche de la vue. */
export function peindreCiel(g: Ctx, L: number, H: number, cx: number, cy: number, t: number, a: Ambiance, horizon = FLOTTAISON - 24): void {
  g.drawImage(voute(L, H, a), 0, 0)
  const nuit = a === 2
  const sol = Math.round(horizon - cy)
  // Banc de nuages posé sur l'horizon, puis petits nuages qui dérivent
  const base = Math.min(sol, Math.round(H * 0.62 - cy * 0.15))
  for (let i = -1; i <= Math.ceil(L / 448) + 1; i++) {
    const x = i * 448 - (((cx * 0.12 + t * 0.002) % 448) + 448) % 448
    poser(g, 'nuages', 0, x, base - 101, false, nuit ? '#1f3350' : BRUME)
  }
  g.fillStyle = nuit ? '#1f3350' : BRUME
  if (sol > base) g.fillRect(0, base, L, sol - base)
  const large = L + 300
  for (const [n, k, dy, v] of [['nuage1', 60, 0.12, 0.006], ['nuage2', 330, 0.26, 0.004], ['nuage3', 560, 0.07, 0.005]] as const) {
    const x = ((((k + t * v - cx * 0.2) % large) + large) % large) - 150
    poser(g, n, 0, x, H * dy - cy * 0.1 + 10, false, nuit ? '#2b4362' : '#93a09b')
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
