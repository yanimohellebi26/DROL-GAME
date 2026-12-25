// Séries, corps projetés, médailles et sillage : ce qui récompense une belle partie.
import { describe, expect, it } from 'vitest'
import { chemin } from '../e2e/pilote.mjs'
import { CASE, CASES_EN_HAUTEUR, VIDE } from '../src/sim/collisions'
import { ameliorer, Greffier, medailles, PAS_SILLAGE, relire, Sillage } from '../src/sim/defis'
import { COUPS, DEGATS_PROJETE, DELAI_SERIE, FICHES, MULTIPLE_MAX, Monde, RECUL_PROJETE, type Ennemi } from '../src/sim/monde'
import { CHRONOS, NIVEAUX, type Espece, type Niveau } from '../src/sim/niveaux'

const SOL = 4 * CASE
function salle(ennemis: [Espece, number][], plus: Partial<Niveau> = {}): Monde {
  const carte = Array.from({ length: CASES_EN_HAUTEUR }, (_, y) => Array.from({ length: 40 }, (_, x) => (y % 4 === 0 || x === 39 ? 0 : VIDE)))
  return new Monde({
    carte, depart: { x: 200, y: SOL - 55 }, portes: [], equipage: [{ x: 20 * CASE, y: 15 * CASE, genre: 'grenouille' }],
    ennemis: ennemis.map(([espece, x]) => ({ x: x * CASE, y: 3 * CASE, espece, sens: -1 })),
    barils: [], pieces: [], coffres: [], potions: [], fanaux: [], aides: [], decor: ['cabines', 'cabines', 'cale'], ambiance: 1, vague: 14, ...plus,
  })
}
/** Abat un ennemi par le chemin normal, avec le recul voulu. */
const abattre = (m: Monde, e: Ennemi, recul = 1) => (m as unknown as { toucher(e: Ennemi, d: number, r: number): void }).toucher(e, 99, recul)
const blesser = (m: Monde) => (m as unknown as { blesser(d: number, r: number): void }).blesser(5, 0)
const avancer = (m: Monde, n: number) => {
  for (let i = 0; i < n; i++) m.avancer()
}

describe('séries', () => {
  it('multiplie les points de chaque ennemi de plus, jusqu\'au plafond', () => {
    const m = salle(Array.from({ length: 7 }, (_, i) => ['canon', 20 + i * 2] as [Espece, number]))
    for (const e of [...m.ennemis]) abattre(m, e)
    const rangs = [1, 2, 3, 4, 5, 5, 5]
    expect(MULTIPLE_MAX).toBe(5)
    expect(m.joueur.score).toBe(rangs.reduce((a, r) => a + r * FICHES.canon.points, 0))
    expect(m.serieMax).toBe(7)
  })

  it('s\'arrête quand le délai passe', () => {
    const m = salle([['canon', 30], ['canon', 34]])
    const [a, b] = m.ennemis as [Ennemi, Ennemi]
    abattre(m, a)
    avancer(m, DELAI_SERIE - 1)
    expect(m.serie).toBe(1)
    avancer(m, 1)
    expect(m.serie).toBe(0)
    abattre(m, b)
    expect(m.joueur.score).toBe(2 * FICHES.canon.points)
  })

  it('s\'arrête au premier coup reçu, mais la meilleure série reste au bilan', () => {
    const m = salle([['canon', 30], ['canon', 34]])
    for (const e of [...m.ennemis]) abattre(m, e)
    blesser(m)
    expect([m.serie, m.serieMax]).toEqual([0, 2])
  })
})

describe('corps projetés', () => {
  it('le troisième coup projette, les deux premiers non', () => {
    expect([COUPS.un, COUPS.deux].every((c) => c.recul < RECUL_PROJETE)).toBe(true)
    expect([COUPS.trois, COUPS.charge].every((c) => c.recul >= RECUL_PROJETE)).toBe(true)
  })

  it('un vaincu renverse ceux qui sont derrière lui et rien devant', () => {
    const m = salle([['crabe', 10], ['dent', 12], ['dent', 7]])
    const [crabe, derriere, devant] = m.ennemis as [Ennemi, Ennemi, Ennemi]
    abattre(m, crabe, RECUL_PROJETE)
    expect(m.projetes).toHaveLength(1)
    avancer(m, 160)
    expect(derriere.pv).toBe(FICHES.dent.pv - DEGATS_PROJETE)
    expect(devant.pv).toBe(FICHES.dent.pv)
    expect(m.projetes).toHaveLength(0)
    expect(m.evenements.filter((e) => e.type === 'retombe')).toHaveLength(1)
  })

  it('abat des crabes en chaîne', () => {
    const m = salle([['crabe', 10], ['crabe', 12], ['crabe', 14]])
    abattre(m, m.ennemis[0]!, RECUL_PROJETE)
    avancer(m, 300)
    expect(m.ennemis).toHaveLength(0)
    expect(m.serieMax).toBe(3)
  })

  it('un coup léger, un canon ou un totem ne projettent rien', () => {
    const m = salle([['crabe', 10], ['canon', 14], ['totem', 18]])
    const [a, b, c] = m.ennemis as [Ennemi, Ennemi, Ennemi]
    abattre(m, a, COUPS.un.recul)
    abattre(m, b, RECUL_PROJETE)
    abattre(m, c, RECUL_PROJETE)
    expect(m.projetes).toHaveLength(0)
  })

  it('s\'arrête contre un mur et allume un baril au passage', () => {
    const m = salle([['crabe', 35]], { barils: [{ x: 37 * CASE, y: 3 * CASE }] })
    abattre(m, m.ennemis[0]!, RECUL_PROJETE)
    avancer(m, 160)
    expect(m.projetes).toHaveLength(0)
    expect(m.barils[0]!.meche).toBeGreaterThan(0)
  })
})

describe('médailles', () => {
  const r = { temps: 50, butin: 32, total: 32, debout: true }
  it('demandent tout le butin, aucune défaite et un bon temps', () => {
    expect(medailles(r, 1)).toEqual({ butin: true, debout: true, chrono: true })
    expect(medailles({ temps: CHRONOS[0]! + 0.1, butin: 31, total: 32 }, 1)).toEqual({ butin: false, debout: false, chrono: false })
    expect(medailles(undefined, 1)).toEqual({ butin: false, debout: false, chrono: false })
  })

  it('s\'additionnent d\'une partie à l\'autre', () => {
    const a = ameliorer({ temps: 40, butin: 3, total: 32 }, { temps: 300, butin: 32, total: 32, debout: true })
    expect(a).toEqual({ temps: 40, butin: 32, total: 32, debout: true })
  })

  it.each(NIVEAUX.map((f, i) => [i + 1, f] as const))('tout le butin du galion %i se trouve sur un chemin praticable', (_, faire) => {
    const n = faire()
    const c0 = Math.floor((n.depart.x + 20) / CASE)
    const e0 = Math.floor((n.depart.y + 52) / CASE / 4)
    for (const p of [...n.pieces, ...n.coffres]) {
      const but = { c: Math.round(p.x / CASE), e: Math.floor(p.y / CASE / 4) }
      expect(n.carte[Math.round(p.y / CASE)]![but.c], `case de ${JSON.stringify(but)}`).toBe(VIDE)
      // Une pièce au-dessus d'une trappe se prend en sautant depuis le bord
      const cotes = [0, -1, 1, -2, 2].map((d) => ({ c: but.c + d, e: but.e })).filter((b) => n.carte[b.e * 4 + 4]![b.c] !== VIDE)
      expect(chemin(n.carte, c0, e0, cotes), `butin ${JSON.stringify(but)}`).not.toBeNull()
    }
  })
})

describe('sillage du meilleur temps', () => {
  function courir(): [Monde, Greffier] {
    const m = salle([], { equipage: [{ x: 8 * CASE, y: 3 * CASE, genre: 'grenouille' }, { x: 20 * CASE, y: 15 * CASE, genre: 'roi' }] })
    const g = new Greffier(m)
    m.commandes.droite = true
    for (let i = 0; i < 400; i++) {
      m.avancer()
      g.suivre(m)
    }
    return [m, g]
  }

  it('redonne la position du capitaine après un aller-retour par la sauvegarde', () => {
    const [m, g] = courir()
    const s = relire(JSON.stringify(g.trace))!
    expect(s.a(0)).toMatchObject({ x: 200 })
    expect(s.a(PAS_SILLAGE * 5)!.x).toBeCloseTo(400, 0)
    expect(s.a(PAS_SILLAGE * 5 + 10)!.x).toBeCloseTo(420, 0)
    expect(s.a(m.maj + 1)).toBeNull()
  })

  it('compare chaque sauvetage au même rang', () => {
    const [m, g] = courir()
    const s = new Sillage(g.trace)
    expect(m.aSauver).toBe(1)
    expect(g.trace.s).toHaveLength(1)
    expect(s.ecart(1, g.trace.s[0]! - 100)).toBe(-100)
    expect(s.ecart(2, 500)).toBeNull()
  })

  it('saute d\'un point à l\'autre après une reprise, sans traverser le navire', () => {
    const s = new Sillage({ v: 1, p: [100, 100, 3, 900, 400, 3, 2, 0, 3], s: [] })
    expect(s.a(10)).toMatchObject({ x: 100, y: 100 })
    expect(s.a(PAS_SILLAGE)).toMatchObject({ x: 1000, y: 500 })
  })

  it('ignore une sauvegarde absente ou abîmée', () => {
    for (const t of [null, '', '{', '{}', '{"v":1,"p":[1,2],"s":[]}', '{"v":2,"p":[],"s":[]}', '{"v":1,"p":["a",1,1,1,1,1],"s":[]}']) expect(relire(t)).toBeNull()
  })
})
