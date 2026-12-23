// Le pilote automatique finit chaque galion dans la simulation seule, avec les commandes d'un clavier.
import { expect, it } from 'vitest'
import { appliquer, piloter } from '../e2e/pilote.mjs'
import { CASE } from '../src/sim/collisions'
import { MAJ_PAR_SECONDE, Monde } from '../src/sim/monde'
import { NIVEAUX } from '../src/sim/niveaux'

const gestes = new Set<string>()

it.each(NIVEAUX.map((f, i) => [i + 1, f] as const))('le galion %i se finit avec les seules touches', (n, faire) => {
  const m = new Monde(faire())
  let avant: ReturnType<typeof piloter> | undefined
  for (let i = 0; i < 300 * MAJ_PAR_SECONDE && m.issue !== 'gagne'; i++) {
    if (m.issue === 'perdu') m.reprendre()
    if (i % 5 === 0) avant = appliquer(m, piloter(m), avant)
    m.avancer()
    for (const e of m.evenements.splice(0)) if (e.type === 'coup') gestes.add(e.coup!)
    if (m.joueur.etat === 'esquive' || m.joueur.etat === 'echelle') gestes.add(m.joueur.etat)
  }
  const [x, y] = [m.joueur.x, m.joueur.y].map((v) => (v / CASE).toFixed(1))
  const bilan = `${(m.maj / MAJ_PAR_SECONDE).toFixed(0)} s, ${m.chutes} chutes, butin ${m.butin}/${m.butinTotal}, reste ${m.aSauver}, boss ${m.boss?.pv ?? '-'}, en ${x},${y} (${m.joueur.etat})`
  console.log(`galion ${n} : ${bilan}`)
  expect(m.issue, bilan).toBe('gagne')
  expect(m.chutes, bilan).toBeLessThanOrEqual(6)
})

it('à lui seul, le pilote se sert de tous les gestes de base', () => {
  expect([...gestes]).toEqual(expect.arrayContaining(['un', 'deux', 'trois', 'plongeon', 'esquive', 'echelle']))
})
