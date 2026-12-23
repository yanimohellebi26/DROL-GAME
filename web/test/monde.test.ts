import { readFileSync } from 'node:fs'
import { PNG } from 'pngjs'
import { describe, expect, it } from 'vitest'
import { chemin, voisins } from '../e2e/pilote.mjs'
import { CASE, CASES_EN_HAUTEUR, VIDE, type Point } from '../src/sim/collisions'
import {
  ANNONCE_MIN, ANNONCE_PORTE, ANNONCES, CHARGE, COUPS, COYOTE, DEGATS_CRABE, DUREE_ESQUIVE, FICHES, MAJ_PAR_SECONDE, Monde, PIECES_PAR_COFFRE,
  PREMIERE_VAGUE, SOIN, SOUFFLE_MAX, type Evenement,
} from '../src/sim/monde'
import { CAISSE, ECHELLE, NIVEAUX, type Espece, type Niveau } from '../src/sim/niveaux'

const SOL = 4 * CASE
const ici = (x: number): Point => ({ x: x * CASE, y: 3 * CASE })

/** Un étage long de 40 cases, sol en ligne 4 ; un roi hors de portée empêche le niveau de finir. */
function plat(plus: Partial<Niveau> = {}): Niveau {
  const carte = Array.from({ length: CASES_EN_HAUTEUR }, (_, y) => Array.from({ length: 40 }, (_, x) => (y % 4 === 0 || x === 39 ? 0 : VIDE)))
  return {
    carte, depart: { x: 200, y: SOL - 55 }, portes: [], equipage: [{ x: 20 * CASE, y: 15 * CASE, genre: 'grenouille' }], ennemis: [], barils: [], pieces: [], coffres: [],
    potions: [], fanaux: [], aides: [], decor: ['cabines', 'cabines', 'cale'], ambiance: 1, vague: 14, ...plus,
  }
}
const face = (espece: Espece, x: number, sens: -1 | 1 = -1) => plat({ ennemis: [{ ...ici(x), espece, sens }] })

function avancer(m: Monde, n: number): Evenement[] {
  const avant = m.evenements.length
  for (let i = 0; i < n; i++) m.avancer()
  return m.evenements.slice(avant)
}
const types = (e: Evenement[]) => e.map((x) => x.type)
function jusque(m: Monde, type: string, max = 4000): number {
  for (let i = 1; i <= max; i++) if (types(avancer(m, 1)).includes(type as never)) return i
  throw new Error(`${type} attendu, jamais venu`)
}

function tantQue(m: Monde, vrai: () => boolean, max = 4000): void {
  for (let i = 0; vrai(); i++) {
    if (i > max) throw new Error('attente trop longue')
    m.avancer()
  }
}

describe('gestes du capitaine', () => {
  it('avance de 2 px par mise à jour', () => {
    const m = new Monde(plat())
    m.commandes.droite = true
    avancer(m, 50)
    expect(m.joueur.x).toBe(300)
  })

  it('saute plus haut si la touche reste enfoncée', () => {
    const sommet = (tenue: number) => {
      const m = new Monde(plat())
      m.commandes.saut = true
      m.sauter()
      let y = m.joueur.y
      for (let i = 0; i < 300; i++) {
        if (i === tenue) m.commandes.saut = false
        m.avancer()
        y = Math.min(y, m.joueur.y)
      }
      expect(m.joueur.y).toBe(SOL - 55)
      return SOL - 55 - y
    }
    expect(sommet(200)).toBeGreaterThan(sommet(4) * 1.6)
  })

  it('peut encore sauter 0,1 s après le bord, pas plus tard', () => {
    const apres = (n: number) => {
      const m = new Monde(plat())
      for (let x = 5; x < 9; x++) m.carte[4]![x] = VIDE
      m.commandes.droite = true
      tantQue(m, () => !m.joueur.enLAir)
      avancer(m, n)
      m.sauter()
      return types(avancer(m, 2)).includes('saut')
    }
    expect(COYOTE / MAJ_PAR_SECONDE).toBeCloseTo(0.1)
    expect(apres(COYOTE - 5)).toBe(true)
    expect(apres(COYOTE + 5)).toBe(false)
  })

  it('retient un saut demandé juste avant de toucher le sol', () => {
    const m = new Monde(plat({ depart: { x: 200, y: SOL - 100 } }))
    tantQue(m, () => SOL - 55 - m.joueur.y > 12)
    m.sauter()
    expect(types(avancer(m, 20))).toEqual(['atterrissage', 'saut'])
  })

  it('enchaîne trois coups, dont un troisième plus fort', () => {
    const m = new Monde(plat())
    const coups: string[] = []
    for (let i = 0; i < 260 && coups.length < 4; i++) {
      m.frapper()
      for (const e of avancer(m, 1)) if (e.type === 'coup') coups.push(e.coup!)
    }
    expect(coups).toEqual(['un', 'deux', 'trois', 'un'])
    expect(COUPS.trois.degats).toBeGreaterThan(COUPS.un.degats)
  })

  it('arme un coup chargé en tenant la touche', () => {
    const m = new Monde(face('totem', 6, 1))
    m.joueur.x = 6 * CASE - 60
    m.commandes.frappe = true
    expect(types(avancer(m, CHARGE))).toContain('chargePrete')
    m.commandes.frappe = false
    avancer(m, 60)
    expect(m.ennemis[0]!.pv).toBe(FICHES.totem.pv - COUPS.charge.degats)
  })

  it('plonge sur un ennemi, le blesse et rebondit', () => {
    const m = new Monde(face('coquillage', 6))
    Object.assign(m.joueur, { x: m.ennemis[0]!.x + 5, y: SOL - 170, enLAir: true })
    m.commandes.bas = true
    m.frapper()
    jusque(m, 'rebond', 80)
    expect(m.ennemis[0]!.pv).toBe(FICHES.coquillage.pv - COUPS.plongeon.degats)
    expect(m.joueur.vy).toBeLessThan(0)
  })

  it('traverse une charge en esquivant, sans une égratignure', () => {
    const joue = (esquive: boolean) => {
      const m = new Monde(face('dent', 8))
      tantQue(m, () => m.ennemis[0]!.etat !== 'attaque')
      tantQue(m, () => m.ennemis[0]!.x - m.joueur.x > 90)
      if (esquive) m.esquiver()
      avancer(m, 100)
      return m.joueur.vie
    }
    expect(joue(false)).toBe(85)
    expect(joue(true)).toBe(100)
    expect(DUREE_ESQUIVE / MAJ_PAR_SECONDE).toBeLessThan(0.3)
  })

  it('monte et descend une échelle', () => {
    const n = plat({ depart: { x: 10 * CASE + 9, y: 8 * CASE - 55 } })
    n.carte[4]![10] = ECHELLE
    const m = new Monde(n)
    m.commandes.haut = true
    m.monter()
    avancer(m, 200)
    expect(m.joueur.y).toBe(SOL - 55)
    expect(m.joueur.etat).toBe('repos')
    m.commandes = { ...m.commandes, haut: false, bas: true }
    avancer(m, 200)
    expect(m.joueur.y).toBe(8 * CASE - 55)
  })
})

describe('ennemis et pièges', () => {
  it.each(Object.entries(ANNONCES))('%s s’annonce au moins 0,35 s avant', (_, duree) => {
    expect(ANNONCE_MIN / MAJ_PAR_SECONDE).toBeCloseTo(0.35)
    expect(duree).toBeGreaterThanOrEqual(ANNONCE_MIN)
  })

  it.each(['crabe', 'dent', 'etoile', 'coquillage', 'canon', 'totem', 'boss'] as const)('%s : aucun dégât sans annonce assez longue', (espece) => {
    const m = new Monde(face(espece, 7))
    m.joueur.vie = 1e6
    let annonces = 0
    let blessures = 0
    for (let i = 0; i < 40 * MAJ_PAR_SECONDE; i++) {
      const k = m.ennemis[0]!
      const [etat, t] = [k.etat, k.t]
      for (const e of avancer(m, 1)) {
        if (e.type === 'annonce') annonces++
        if (e.type !== 'blesse') continue
        blessures++
        expect(annonces).toBeGreaterThan(0)
      }
      // Toute attaque suit une annonce, et l'annonce a duré assez longtemps
      if (k.etat === 'attaque' && etat !== 'attaque') {
        expect(etat).toBe('annonce')
        expect(t + 1).toBeGreaterThanOrEqual(ANNONCE_MIN)
      }
    }
    expect(blessures).toBeGreaterThan(0)
  })

  it('le crabe retire 15 points de vie et se fait vaincre en deux coups', () => {
    const m = new Monde(face('crabe', 5))
    jusque(m, 'blesse')
    expect(m.joueur.vie).toBe(100 - DEGATS_CRABE)
    m.joueur.x = m.ennemis[0]!.x - 50
    m.joueur.sens = 1
    for (let i = 0; i < 130; i++) {
      m.frapper()
      m.avancer()
    }
    expect(m.ennemis).toHaveLength(0)
    expect(m.joueur.score).toBe(10)
  })

  it('la dent charge plus vite que la course, puis reste sonnée', () => {
    const m = new Monde(face('dent', 8))
    const d = m.ennemis[0]!
    tantQue(m, () => d.etat !== 'attaque')
    const x = d.x
    avancer(m, 10)
    expect((x - d.x) / 10).toBeGreaterThan(2)
    m.joueur.invulnerable = 1e4
    tantQue(m, () => d.etat === 'attaque')
    expect(d.etat).toBe('etourdi')
  })

  it('l’étoile rebondit sur les murs, et un coup la renvoie', () => {
    const m = new Monde(face('etoile', 8))
    const e = m.ennemis[0]!
    m.joueur.invulnerable = 1e6
    tantQue(m, () => e.etat !== 'attaque')
    jusque(m, 'impact')
    expect(e.sens).toBe(1)
    Object.assign(e, { x: 10 * CASE, sens: -1, t: 0 })
    Object.assign(m.joueur, { x: e.x - 90, sens: 1 })
    m.frapper()
    avancer(m, 20)
    expect(e.sens).toBe(1)
    expect(e.pv).toBe(FICHES.etoile.pv - 1)
  })

  it('une perle frappée repart et blesse le coquillage', () => {
    const m = new Monde(face('coquillage', 8))
    tantQue(m, () => !m.tirs.length)
    tantQue(m, () => m.tirs[0]!.x - m.joueur.x > 80)
    m.joueur.sens = 1
    m.frapper()
    avancer(m, 160)
    expect(m.joueur.vie).toBe(100)
    expect(m.ennemis[0]!.pv).toBe(FICHES.coquillage.pv - 2)
  })

  it('le totem tire deux piques basses puis une haute', () => {
    const m = new Monde(face('totem', 8))
    m.joueur.invulnerable = 1e6
    const hauteurs: boolean[] = []
    for (let i = 0; i < 4000 && hauteurs.length < 3; i++) if (types(avancer(m, 1)).includes('tir')) hauteurs.push(m.tirs.at(-1)!.y + 16 < m.joueur.y)
    expect(hauteurs).toEqual([false, false, true])
  })

  it('une caisse arrête un boulet', () => {
    const n = face('canon', 9)
    const m = new Monde(n)
    tantQue(m, () => !m.tirs.length)
    n.carte[3]![6] = CAISSE
    avancer(m, 200)
    expect(m.tirs).toHaveLength(0)
    expect(m.joueur.vie).toBe(100)
  })

  it('un baril frappé roule, explose, fauche les ennemis et allume son voisin', () => {
    const m = new Monde(plat({ barils: [ici(6), ici(9)], ennemis: [{ ...ici(9), espece: 'totem', sens: 1 }] }))
    m.joueur.x = m.barils[0]!.x - 50
    m.frapper()
    const meche = jusque(m, 'meche', 30)
    expect(meche).toBeLessThan(30)
    const x = m.barils[0]!.x
    expect(jusque(m, 'explosion', 400)).toBeGreaterThanOrEqual(ANNONCE_MIN)
    expect(x).toBeGreaterThan(6 * CASE)
    expect(m.ennemis[0]!.pv).toBeLessThan(FICHES.totem.pv)
    expect(m.barils[0]!.meche).toBeGreaterThan(0)
    expect(m.joueur.vie).toBe(100)
  })

  it('le boss encaisse une bombe renvoyée et devient plus dangereux à mi-vie', () => {
    const m = new Monde(face('boss', 7))
    const b = m.boss!
    m.joueur.vie = 1e6
    const vues = new Set<string>()
    for (let i = 0; i < 6000; i++) for (const e of avancer(m, 1)) if (e.type === 'annonce') vues.add(e.attaque!)
    expect([...vues].sort()).toEqual(['bombes', 'sabre'])
    b.pv = 10
    for (let i = 0; i < 6000; i++) for (const e of avancer(m, 1)) if (e.type === 'annonce') vues.add(e.attaque!)
    expect(vues.has('ruee')).toBe(true)
    b.pv = 20
    m.joueur.invulnerable = 1e6
    tantQue(m, () => !m.tirs.length)
    Object.assign(m.tirs[0]!, { ami: true, x: b.x + 10, y: b.y + 20 })
    m.avancer()
    expect(b.pv).toBe(16)
    expect(b.etat).toBe('etourdi')
  })
})

describe('portes, butin et reprise', () => {
  it('les crabes sortent après 2 s, au plus deux par porte, et finissent par rentrer', () => {
    const m = new Monde(plat({ portes: [ici(20)], vague: 2, depart: { x: 200, y: 8 * CASE - 55 } }))
    expect(PREMIERE_VAGUE).toBeGreaterThan(ANNONCE_PORTE)
    expect(types(avancer(m, PREMIERE_VAGUE - 1))).not.toContain('apparition')
    expect(types(avancer(m, 1))).toContain('apparition')
    m.joueur.vie = 1e6
    let max = 0
    for (let i = 0; i < 12000; i++) {
      m.avancer()
      max = Math.max(max, m.ennemis.length)
    }
    expect(max).toBe(2)
    expect(types(m.evenements)).toContain('rentre')
  })

  it('un coffre s’ouvre au sabre et donne cinq pièces', () => {
    const m = new Monde(plat({ coffres: [ici(5)] }))
    m.joueur.x = 5 * CASE - 50
    m.frapper()
    avancer(m, 40)
    m.commandes.droite = true
    avancer(m, 120)
    m.commandes = { ...m.commandes, droite: false, gauche: true }
    avancer(m, 160)
    expect(m.butinTotal).toBe(PIECES_PAR_COFFRE)
    expect(m.butin).toBe(PIECES_PAR_COFFRE)
  })

  it('une potion soigne, mais reste là si la vie est pleine', () => {
    const m = new Monde(plat({ potions: [ici(3)] }))
    avancer(m, 5)
    expect(m.potions[0]!.pris).toBe(false)
    m.joueur.vie = 40
    avancer(m, 1)
    expect(m.joueur.vie).toBe(40 + SOIN)
  })

  it('après une défaite, on repart du fanal allumé', () => {
    const m = new Monde(plat({ fanaux: [ici(12)] }))
    m.joueur.x = 12 * CASE
    avancer(m, 2)
    m.joueur.x = 20 * CASE
    m.joueur.vie = 0
    expect(types(avancer(m, 400))).toEqual(['mort', 'defaite'])
    m.reprendre()
    expect(m.issue).toBe('enCours')
    expect(Math.abs(m.joueur.x - 12 * CASE)).toBeLessThan(20)
    expect(m.joueur.vie).toBe(100)
    expect(m.chutes).toBe(1)
  })
})

describe('eau et gîte', () => {
  it('l’eau laisse deux secondes de souffle avant de blesser', () => {
    const m = new Monde(plat({ eau: { delai: 1e6, parPont: 30 } }))
    m.eau = SOL - 100
    expect(types(avancer(m, SOUFFLE_MAX - 1))).not.toContain('noyade')
    expect(types(avancer(m, 1))).toContain('noyade')
    expect(SOUFFLE_MAX / MAJ_PAR_SECONDE).toBe(2)
  })

  it('un membre d’équipage submergé remonte d’un pont', () => {
    const m = new Monde(plat({ eau: { delai: 1e6, parPont: 30 } }))
    avancer(m, 100)
    m.eau = 12 * CASE + 60
    m.avancer()
    expect(Math.floor(m.equipage[0]!.y / CASE / 4)).toBe(2)
  })

  it('le navire penche après un avertissement de 1,2 s, et pousse le capitaine', () => {
    const m = new Monde(plat({ gite: true }))
    jusque(m, 'gite')
    const x = m.joueur.x
    avancer(m, ANNONCES.gite - 1)
    expect(m.joueur.x).toBe(x)
    avancer(m, 100)
    expect(m.joueur.x).toBeGreaterThan(x + 40)
  })
})

describe.each(NIVEAUX.map((f, i) => [i + 1, f] as const))('galion %i', (_, faire) => {
  it('laisse atteindre tout l’équipage depuis n’importe quel endroit accessible', () => {
    const { carte, equipage, ennemis, depart, potions, coffres } = faire()
    const buts = [...equipage, ...potions, ...coffres, ...ennemis.filter((e) => e.espece === 'boss')].map((p) => ({ c: Math.floor(p.x / CASE), e: Math.floor(p.y / CASE / 4) }))
    const file = [{ c: Math.floor(depart.x / CASE), e: Math.floor(depart.y / CASE / 4) }]
    const vus = new Set(file.map((n) => `${n.c},${n.e}`))
    for (const n of file) {
      for (const v of voisins(carte, n.c, n.e)) {
        if (vus.has(`${v.c},${v.e}`)) continue
        vus.add(`${v.c},${v.e}`)
        file.push(v)
      }
    }
    // De proche en proche : chaque endroit mène au premier but, et le premier but mène aux autres
    for (const n of file) expect(chemin(carte, n.c, n.e, [buts[0]!]), `depuis ${n.c},${n.e}`).not.toBeNull()
    for (const b of buts) expect(chemin(carte, buts[0]!.c, buts[0]!.e, [b]), `vers ${b.c},${b.e}`).not.toBeNull()
  })

  it('ne pose rien dans un mur ni au-dessus d’une trappe', () => {
    const v = faire()
    for (const p of [...v.equipage, ...v.ennemis, ...v.barils, ...v.coffres, ...v.potions, ...v.fanaux]) {
      const [x, y] = [p.x / CASE, p.y / CASE]
      expect(v.carte[y]![x], `case ${x},${y}`).toBe(VIDE)
      expect(v.carte[y + 1]![x], `sol sous ${x},${y}`).not.toBe(VIDE)
    }
  })
})

it.each([[1, 1], [2, 5]])('la carte Java %i est celle du galion %i, échelles et caisses mises à part', (java, web) => {
  const png = PNG.sync.read(readFileSync(new URL(`../../res/images/nivs/${java}.png`, import.meta.url)))
  const n = NIVEAUX[web - 1]!()
  const lire = (x: number, y: number) => [0, 1, 2].map((k) => png.data[(y * png.width + x) * 4 + k]!) as [number, number, number]
  const portes: string[] = []
  const equipage: string[] = []
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      const [r, v, b] = lire(x, y)
      const c = n.carte[y]![x]!
      if (c !== ECHELLE && c !== CAISSE) expect(c === VIDE, `case ${x},${y}`).toBe(r === VIDE)
      if (v === 1) portes.push(`${x},${y}`)
      if (b < 2) equipage.push(`${b ? 'grenouille' : 'roi'} ${x},${y}`)
    }
  }
  expect(n.portes.map((p) => `${p.x / CASE},${p.y / CASE}`).sort()).toEqual(portes.sort())
  const web2 = n.equipage.map((p) => `${p.genre} ${p.x / CASE},${p.y / CASE}`)
  expect(web2).toEqual(expect.arrayContaining(equipage))
  expect(web2.length - equipage.length).toBe(web === 5 ? 4 : 0)
})
