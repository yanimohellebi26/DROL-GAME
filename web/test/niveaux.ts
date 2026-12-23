import { readFileSync } from 'node:fs'
import { PNG } from 'pngjs'
import { lireNiveau, type Niveau } from '../src/sim/collisions'

export const NIVEAUX = [1, 2]
export const octets = (chemin: string) => readFileSync(new URL(chemin, import.meta.url))

export function chargerNiveau(n: number): Niveau {
  const png = PNG.sync.read(octets(`../public/niveaux/${n}.png`))
  return lireNiveau(png.data, png.width, png.height)
}
