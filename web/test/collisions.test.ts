// Mêmes cas que test/utils/HelpMethodsTest.java et LoadSaveTest.java.
import { beforeEach, describe, expect, it } from 'vitest'
import {
  auSol, CASE, CASES_EN_HAUTEUR, CASES_EN_LARGEUR, peutAller, VIDE, vueDegagee, xContreMur, ySousPlafondOuSurSol, type Carte,
} from '../src/sim/collisions'
import { chargerNiveau, NIVEAUX, octets } from './niveaux'

const boite = (x: number, y: number) => ({ x, y, l: 40, h: 50 })

describe('collisions, sur une carte vide avec un sol en ligne 5 et un mur en colonne 8', () => {
  let carte: Carte
  beforeEach(() => {
    carte = Array.from({ length: CASES_EN_HAUTEUR }, () => Array<number>(CASES_EN_LARGEUR).fill(VIDE))
    carte[5]!.fill(0)
    for (let y = 0; y < 5; y++) carte[y]![8] = 0
  })

  it('laisse passer dans le vide', () => {
    expect(peutAller(2 * CASE, 2 * CASE, 40, 50, carte)).toBe(true)
  })

  it('bloque au sol, au mur et aux bords', () => {
    expect(peutAller(2 * CASE, 5 * CASE - 10, 40, 50, carte)).toBe(false)
    expect(peutAller(8 * CASE - 10, 2 * CASE, 40, 50, carte)).toBe(false)
    expect(peutAller(-1, 2 * CASE, 40, 50, carte)).toBe(false)
    expect(peutAller(CASES_EN_LARGEUR * CASE - 10, 2 * CASE, 40, 50, carte)).toBe(false)
  })

  it('termine une chute sur le sol', () => {
    const b = boite(2 * CASE, 4 * CASE + 5)
    b.y = ySousPlafondOuSurSol(b, 1)
    expect(b.y).toBe(5 * CASE - 50 - 1)
    expect(auSol(b, carte)).toBe(true)
    b.y -= CASE
    expect(auSol(b, carte)).toBe(false)
  })

  it('colle au mur de droite', () => {
    expect(xContreMur(boite(7 * CASE + 5, 2 * CASE), 2)).toBe(8 * CASE - 40 - 1)
  })

  it('coupe la ligne de vue par un mur', () => {
    const crabe = boite(2 * CASE, 4 * CASE)
    expect(vueDegagee(carte, crabe, boite(6 * CASE, 4 * CASE), 4)).toBe(true)
    expect(vueDegagee(carte, crabe, boite(12 * CASE, 4 * CASE), 4)).toBe(false)
  })
})

describe.each(NIVEAUX)('niveau %i', (n) => {
  it('est le fichier du jeu Java, octet pour octet', () => {
    expect(octets(`../public/niveaux/${n}.png`).equals(octets(`../../res/images/nivs/${n}.png`))).toBe(true)
  })

  it('est jouable : assez grand, avec des portes et du monde à sauver', () => {
    const niveau = chargerNiveau(n)
    expect(niveau.carte.length).toBeGreaterThanOrEqual(CASES_EN_HAUTEUR)
    expect(niveau.carte[0]!.length).toBeGreaterThanOrEqual(CASES_EN_LARGEUR)
    expect(niveau.portes.length).toBeGreaterThan(0)
    expect(niveau.rois.length + niveau.grenouilles.length).toBeGreaterThan(0)
  })
})
