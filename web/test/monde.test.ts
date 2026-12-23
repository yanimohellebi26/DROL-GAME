import { describe, expect, it } from 'vitest'
import { piloter } from '../e2e/pilote.mjs'
import { ANNONCE } from '../src/rendu/scene'
import { CASE, VIDE, type Niveau } from '../src/sim/collisions'
import { DEGATS_CRABE, ENTRE_VAGUES, MAJ_PAR_SECONDE, Monde, PREMIERE_VAGUE, type Evenement } from '../src/sim/monde'
import { chargerNiveau, NIVEAUX } from './niveaux'

/** Un seul étage : sol en ligne 4, porte en colonne `porte`, un roi tout à droite. */
function plat(porte = 20): Niveau {
  const carte = Array.from({ length: 17 }, (_, y) => Array<number>(40).fill(y === 4 ? 0 : VIDE))
  return { carte, portes: [{ x: porte * CASE, y: 3 * CASE }], rois: [{ x: 38 * CASE, y: 3 * CASE }], grenouilles: [] }
}

function avancer(m: Monde, n: number): Evenement[] {
  const avant = m.evenements.length
  for (let i = 0; i < n; i++) m.avancer()
  return m.evenements.slice(avant)
}

const types = (e: Evenement[]) => e.map((x) => x.type)

describe('joueur', () => {
  it('tombe, se pose, saute et retombe au même endroit', () => {
    const m = new Monde(plat())
    m.portes.length = 0
    expect(types(avancer(m, 100))).toEqual(['atterrissage'])
    const y = m.joueur.y
    expect(y).toBe(4 * CASE - 54 - 1)
    m.commandes.saut = true
    m.avancer()
    m.commandes.saut = false
    expect(m.joueur.y).toBeLessThan(y)
    expect(types(avancer(m, 500))).toContain('atterrissage')
    expect(m.joueur.y).toBe(y)
  })

  it('avance de 2 px par mise à jour', () => {
    const m = new Monde(plat())
    avancer(m, 100)
    const x = m.joueur.x
    m.commandes.droite = true
    avancer(m, 50)
    expect(m.joueur.x).toBe(x + 100)
  })
})

describe('crabes', () => {
  it('sortent de chaque porte après 2 s, puis toutes les 10 s', () => {
    const m = new Monde(chargerNiveau(1))
    m.equipage.length = 1
    expect(types(avancer(m, PREMIERE_VAGUE - 1))).not.toContain('apparition')
    expect(types(avancer(m, 1)).filter((t) => t === 'apparition')).toHaveLength(m.portes.length)
    expect(types(avancer(m, ENTRE_VAGUES - 1))).not.toContain('apparition')
    expect(types(avancer(m, 1))).toContain('apparition')
  })

  it('repassent par une porte après 200 mises à jour devant elle', () => {
    const m = new Monde(chargerNiveau(1))
    m.joueur.vie = 1e6
    expect(types(avancer(m, 60 * 200))).toContain('crabeRentre')
  })

  it('retirent 15 points de vie par coup, jusqu’à la défaite', () => {
    const m = new Monde(plat(6))
    const e = avancer(m, 60 * 200)
    const coups = e.filter((x) => x.type === 'blesse').length
    expect(DEGATS_CRABE).toBe(15)
    expect(coups).toBe(6) // 100 - 6 x 15 = 10, le septième coup est mortel
    expect(types(e).slice(-2)).toEqual(['mort', 'defaite'])
    expect(m.joueur.vie).toBe(0)
    expect(m.issue).toBe('perdu')
  })

  it('rapportent 10 points, une seule fois chacun', () => {
    const m = new Monde(plat(8))
    avancer(m, PREMIERE_VAGUE)
    for (let i = 0; i < 3000 && m.joueur.score === 0; i++) {
      const c = m.crabes[0]!
      m.commandes.droite = c.x > m.joueur.x
      m.commandes.gauche = !m.commandes.droite
      if (Math.abs(c.x - m.joueur.x) < 90) m.frapper()
      m.avancer()
    }
    expect(m.joueur.score).toBe(10)
    m.relacher()
    for (let i = 0; i < 120; i++) {
      m.frapper()
      m.avancer()
    }
    expect(m.joueur.score).toBe(10)
    avancer(m, 10)
    expect(m.crabes).toHaveLength(0)
  })
})

describe('équipage', () => {
  it('rapporte 15 points par membre et termine le niveau', () => {
    const m = new Monde(plat())
    m.portes.length = 0
    avancer(m, 100)
    m.commandes.droite = true
    const e = avancer(m, 1200)
    expect(types(e)).toEqual(['sauvetage', 'finNiveau'])
    expect(m.joueur.score).toBe(15)
    expect(m.issue).toBe('gagne')
  })
})

it.each(NIVEAUX)('le niveau %i se termine au clavier', (n) => {
  const m = new Monde(chargerNiveau(n))
  const total = m.equipage.length
  let i = 0
  for (; i < 300 * 200 && m.issue === 'enCours'; i++) {
    if (i % 6 === 0) {
      const t = piloter(m)
      m.commandes = { gauche: t.gauche, droite: t.droite, saut: t.saut }
      if (t.frappe) m.frapper()
    }
    m.avancer()
  }
  expect(m.issue, `vie ${m.joueur.vie}, reste ${m.aSauver}/${total} après ${i / 200} s`).toBe('gagne')
  const vaincus = m.evenements.filter((e) => e.type === 'crabeVaincu').length
  expect(m.joueur.score).toBe(total * 15 + vaincus * 10)
})

it('une porte prévient au moins 0,8 s avant de laisser sortir un crabe', () => {
  expect(ANNONCE / MAJ_PAR_SECONDE).toBeGreaterThanOrEqual(0.8)
  expect(PREMIERE_VAGUE).toBeGreaterThan(ANNONCE)
})
