// Ce qui donne envie de rejouer un galion : trois médailles, et le sillage du meilleur temps, que l'on
// voit courir à côté de soi. Aucun affichage ici.
import { CHRONOS } from './niveaux'
import type { EtatJoueur, Monde, Sens } from './monde'

export type Medaille = 'butin' | 'debout' | 'chrono'
export const MEDAILLES: Medaille[] = ['butin', 'debout', 'chrono']

/** Meilleurs résultats sur un galion ; ils peuvent venir de parties différentes. */
export interface Record1 {
  temps: number
  butin: number
  total: number
  /** Fini au moins une fois sans aucune défaite. Absent des sauvegardes d'avant les médailles. */
  debout?: boolean
}

export function medailles(r: Record1 | undefined, galion: number): Record<Medaille, boolean> {
  return {
    butin: !!r && r.total > 0 && r.butin >= r.total,
    debout: !!r?.debout,
    chrono: !!r && r.temps <= CHRONOS[galion - 1]!,
  }
}

export function ameliorer(ancien: Record1 | undefined, r: Record1): Record1 {
  if (!ancien) return r
  return { temps: Math.min(ancien.temps, r.temps), butin: Math.max(ancien.butin, r.butin), total: r.total, debout: !!(ancien.debout || r.debout) }
}

// --- Sillage -----------------------------------------------------------------------------------

/** Une position toutes les 0,1 s ; l'affichage glisse de l'une à l'autre. */
export const PAS_SILLAGE = 20
const ETATS: EtatJoueur[] = ['repos', 'course', 'saut', 'chute', 'attaque', 'esquive', 'echelle', 'mort']
/** Au-delà, ce n'est pas un pas mais une reprise au fanal : le fantôme y saute au lieu de glisser. */
const BOND = 160

export interface Trace {
  v: 1
  /** Écarts successifs : dx, dy, puis état et sens dans un seul nombre. */
  p: number[]
  /** Mise à jour de chaque sauvetage, dans l'ordre. */
  s: number[]
}
export interface Pas {
  x: number
  y: number
  etat: EtatJoueur
  sens: Sens
}

/** Note la partie en cours : à appeler après chaque mise à jour du monde. */
export class Greffier {
  readonly trace: Trace = { v: 1, p: [], s: [] }
  private x = 0
  private y = 0

  constructor(m: Monde) {
    this.poser(m)
  }

  suivre(m: Monde): void {
    const sauves = m.equipage.length - m.aSauver
    while (this.trace.s.length < sauves) this.trace.s.push(m.maj)
    if (m.maj % PAS_SILLAGE === 0) this.poser(m)
  }

  private poser({ joueur: j }: Monde): void {
    const [x, y] = [Math.round(j.x), Math.round(j.y)]
    this.trace.p.push(x - this.x, y - this.y, ETATS.indexOf(j.etat) * 2 + (j.sens > 0 ? 1 : 0))
    this.x = x
    this.y = y
  }
}

/** Relit une trace gardée ; null si elle est absente ou abîmée. */
export function relire(texte: string | null): Sillage | null {
  try {
    const t = JSON.parse(texte ?? 'null') as Trace | null
    const nombres = (l: unknown) => Array.isArray(l) && l.every((n) => Number.isFinite(n))
    return t && t.v === 1 && nombres(t.p) && nombres(t.s) && t.p.length >= 6 && t.p.length % 3 === 0 ? new Sillage(t) : null
  } catch {
    return null
  }
}

export class Sillage {
  private readonly pas: Pas[] = []

  constructor(readonly trace: Trace) {
    let [x, y] = [0, 0]
    for (let i = 0; i < trace.p.length; i += 3) {
      x += trace.p[i]!
      y += trace.p[i + 1]!
      const k = trace.p[i + 2]!
      this.pas.push({ x, y, etat: ETATS[k >> 1] ?? 'repos', sens: k & 1 ? 1 : -1 })
    }
  }

  /** Où en était le meilleur capitaine à cette mise à jour ; null une fois sa partie finie. */
  a(maj: number): Pas | null {
    const i = Math.floor(maj / PAS_SILLAGE)
    const de = this.pas[i]
    const vers = this.pas[i + 1]
    if (!de || !vers) return null
    if (Math.hypot(vers.x - de.x, vers.y - de.y) > BOND) return de
    const k = maj / PAS_SILLAGE - i
    return { ...de, x: de.x + (vers.x - de.x) * k, y: de.y + (vers.y - de.y) * k }
  }

  /** Avance (négatif) ou retard (positif) au n-ième sauvetage, en mises à jour. */
  ecart(n: number, maj: number): number | null {
    const ref = this.trace.s[n - 1]
    return ref === undefined ? null : maj - ref
  }
}
