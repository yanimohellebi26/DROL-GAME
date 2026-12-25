// Petits dessins posés dans les menus et les consignes : touches et médailles.
import type { Medaille } from '../sim/defis'
import type { Geste, Manette } from '../textes'
import { poser, toile, type Ctx } from './atlas'
import { COULEUR } from './navire'

type Bouton = 'gauche' | 'droite' | 'haut' | 'bas' | 'sauter' | 'frapper' | 'esquiver'
const BOUTONS: Partial<Record<Geste, Bouton>> = { saut: 'sauter', frappe: 'frapper', esquive: 'esquiver', gauche: 'gauche', droite: 'droite', haut: 'haut', bas: 'bas' }
const LETTRES: Record<'clavier' | 'manette', Partial<Record<Geste, string>>> = {
  clavier: { frappe: 'X', esquive: 'C' },
  manette: { saut: 'A', frappe: 'X', esquive: 'B', pause: 'START' },
}
const SENS: Partial<Record<Geste, [number, number]>> = { gauche: [-1, 0], droite: [1, 0], haut: [0, -1], bas: [0, 1] }

/** Une touche claire, vue de face : lettre, mot ou flèche. */
function touche(mot: string, sens?: [number, number]): HTMLCanvasElement {
  const l = sens ? 15 : Math.max(15, mot.length * 6 + 8)
  const [c, g] = toile(l, 15)
  g.fillStyle = COULEUR.trait
  g.fillRect(1, 0, l - 2, 15)
  g.fillRect(0, 1, l, 13)
  g.fillStyle = '#93a0a7'
  g.fillRect(1, 1, l - 2, 13)
  g.fillStyle = COULEUR.ecume
  g.fillRect(1, 1, l - 2, 10)
  if (!sens) {
    lettres(g, mot.normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase(), Math.round((l - mot.length * 6 + 1) / 2), 3)
    return c
  }
  const [sx, sy] = sens
  g.fillStyle = COULEUR.trait
  for (let k = 0; k < 4; k++) {
    const e = 3 - k
    if (sx) g.fillRect(7 + sx * (k - 1), 6 - e, 1, e * 2 + 1)
    else g.fillRect(7 - e, 6 + sy * (k - 1), e * 2 + 1, 1)
  }
  return c
}
function lettres(g: Ctx, mot: string, x: number, y: number): void {
  ;[...mot].forEach((m, i) => poser(g, 'petites', m.charCodeAt(0) - 65, x + i * 6, y, false, COULEUR.trait))
}

/** Remplace chaque [geste] d'un texte par la touche à presser, selon ce que le joueur a en main. */
export function capsules(phrase: string, mains: Manette, mots: Partial<Record<Geste, string>>, pinceau: (b: Bouton) => HTMLCanvasElement): (Node | string)[] {
  return phrase.split(/(\[\w+\])/).filter(Boolean).map((bout) => {
    if (bout[0] !== '[') return bout
    const g = bout.slice(1, -1) as Geste
    const c = mains === 'doigt' ? pinceau(BOUTONS[g]!) : touche(LETTRES[mains][g] ?? mots[g] ?? g, SENS[g])
    c.className = 'touche'
    c.setAttribute('role', 'img')
    c.setAttribute('aria-label', LETTRES[mains === 'manette' ? 'manette' : 'clavier'][g] ?? mots[g] ?? g)
    return c
  })
}

/** Médaille ronde de 18 pixels : dorée une fois gagnée, creuse sinon. */
export function dessinMedaille(m: Medaille, acquise: boolean): HTMLCanvasElement {
  const [c, g] = toile(18, 18)
  const disque = (r: number, teinte: string) => {
    g.fillStyle = teinte
    for (let j = 0; j < 18; j++) {
      const d = j + 0.5 - 9
      if (Math.abs(d) >= r) continue
      const l = Math.round(Math.sqrt(r * r - d * d))
      g.fillRect(9 - l, j, l * 2, 1)
    }
  }
  disque(9, COULEUR.goudronSombre)
  disque(8, acquise ? COULEUR.or : '#5e3f3c')
  disque(6.6, acquise ? '#c98a3f' : '#4b2f30')
  const dessin = {
    // Pièce, cœur, sablier
    butin: ['..###..', '.#...#.', '#..#..#', '#..#..#', '#..#..#', '.#...#.', '..###..'],
    debout: ['.##.##.', '#######', '#######', '#######', '.#####.', '..###..', '...#...'],
    chrono: ['#######', '.#...#.', '..###..', '...#...', '..#.#..', '.#.#.#.', '#######'],
  }[m]
  for (const [dx, dy, teinte] of [[1, 1, acquise ? '#8d5c3f' : ''], [0, 0, acquise ? COULEUR.flamme : '#7d5a52']] as const) {
    if (!teinte) continue
    g.fillStyle = teinte
    dessin.forEach((l, y) => [...l].forEach((p, x) => p === '#' && g.fillRect(5.5 + x + dx - 0.5, 5 + y + dy, 1, 1)))
  }
  c.setAttribute('aria-hidden', 'true')
  return c
}

export function barreMedailles(a: Record<Medaille, boolean>, mot: string): HTMLElement {
  const e = document.createElement('span')
  e.className = 'barre'
  e.setAttribute('role', 'img')
  e.setAttribute('aria-label', mot)
  e.append(...(Object.keys(a) as Medaille[]).map((m) => dessinMedaille(m, a[m])))
  return e
}
