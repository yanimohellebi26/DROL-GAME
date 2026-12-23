// Portage du mode solo (modesjeu.Solo, entities.*, objets.*). Aucun affichage, aucun son, aucune
// horloge ici : avancer() fait une mise à jour de 5 ms et note ce qui s'est passé dans `evenements`.
//
// Écarts voulus avec la version Java :
// - un crabe déjà vaincu ne peut plus être frappé (en Java, il rapporte 10 points à chaque coup) ;
// - une attaque demandée pendant la dernière image d'une autre animation n'est plus perdue ;
// - les portes s'arrêtent pendant la pause et pendant l'animation de mort ;
// - recommencer un niveau le remet à neuf, avec le score que l'on avait en y entrant.

import {
  auSol, CASE, peutAller, seTouchent, solDevant, vueDegagee, xContreMur, ySousPlafondOuSurSol,
  type Boite, type Carte, type Niveau,
} from './collisions'

export const MAJ_PAR_SECONDE = 200
export const VIE_MAX = 100
export const POINTS_CRABE = 10
export const POINTS_EQUIPAGE = 15
export const DEGATS_CRABE = 15
export const PREMIERE_VAGUE = 2 * MAJ_PAR_SECONDE
export const ENTRE_VAGUES = 10 * MAJ_PAR_SECONDE
export const MAJ_PAR_IMAGE = 25

const f = Math.fround
const GRAVITE = f(0.02)
const VITESSE_JOUEUR = 2
const VITESSE_SAUT = -3.5
const VITESSE_APRES_PLAFOND = 1
const VITESSE_CRABE = f(0.7)
const VITESSE_EQUIPAGE = f(0.6)
const PORTEE_CRABE = CASE
const PASSAGE_PORTE = 200
const DEPART = { x: 200, y: 175 }

export type Sens = -1 | 1
export type EtatJoueur = 'repos' | 'course' | 'saut' | 'chute' | 'attaque' | 'mort'
export type EtatCrabe = 'repos' | 'course' | 'attaque' | 'mort'
export type Genre = 'roi' | 'grenouille'

const IMAGES_JOUEUR: Record<EtatJoueur, number> = { repos: 5, course: 6, saut: 3, chute: 1, attaque: 3, mort: 8 }
const IMAGES_CRABE: Record<EtatCrabe, number> = { repos: 9, course: 6, attaque: 7, mort: 5 }

export interface Commandes {
  gauche: boolean
  droite: boolean
  saut: boolean
}

export interface Joueur extends Boite {
  vie: number
  score: number
  sens: Sens
  vy: number
  enLAir: boolean
  etat: EtatJoueur
  image: number
  tic: number
  attaque: Boite
}

export interface Crabe extends Boite {
  id: number
  sens: Sens
  vy: number
  enLAir: boolean
  premiere: boolean
  ligne: number
  etat: EtatCrabe
  image: number
  tic: number
  coupPorte: boolean
  passage: number
}

export interface Membre extends Boite {
  id: number
  genre: Genre
  sens: Sens
  vy: number
  enLAir: boolean
  premiere: boolean
  image: number
  tic: number
  sauve: boolean
}

export interface Porte extends Boite {
  id: number
}

export type Evenement =
  | { type: 'saut' | 'atterrissage' | 'attaque' | 'blesse' | 'mort' | 'defaite' | 'finNiveau'; x: number; y: number }
  | { type: 'crabeVaincu' | 'crabeAttaque' | 'apparition' | 'crabeRentre'; x: number; y: number; id: number }
  | { type: 'sauvetage'; x: number; y: number; id: number; genre: Genre }

export type Issue = 'enCours' | 'gagne' | 'perdu'

export class Monde {
  readonly carte: Carte
  readonly portes: Porte[]
  readonly equipage: Membre[]
  readonly joueur: Joueur
  crabes: Crabe[] = []
  commandes: Commandes = { gauche: false, droite: false, saut: false }
  issue: Issue = 'enCours'
  maj = 0
  /** Mises à jour restantes avant que chaque porte ne laisse sortir un crabe. */
  avantVague = PREMIERE_VAGUE
  evenements: Evenement[] = []

  private attaqueEnCours = false
  private attaqueJugee = false
  private bouge = false
  private prochainId = 0

  constructor(niveau: Niveau, score = 0) {
    this.carte = niveau.carte
    // objets.Porte : boîte de 78 x 98, remontée de 36 px
    this.portes = niveau.portes.map((p, id) => ({ id, x: p.x, y: p.y - 36, l: 78, h: 98 }))
    const membre = (genre: Genre, l: number, h: number) => (p: { x: number; y: number }): Membre => ({
      id: this.prochainId++, genre, x: p.x, y: p.y, l, h, sens: -1, vy: 0, enLAir: false, premiere: true, image: 0, tic: 0, sauve: false,
    })
    this.equipage = [...niveau.rois.map(membre('roi', 74, 50)), ...niveau.grenouilles.map(membre('grenouille', 46, 50))]
    this.joueur = {
      x: DEPART.x, y: DEPART.y, l: 40, h: 54, vie: VIE_MAX, score, sens: 1, vy: 0, enLAir: false, etat: 'repos', image: 0, tic: 0,
      attaque: { x: DEPART.x, y: DEPART.y, l: 40, h: 40 },
    }
    this.joueur.enLAir = !auSol(this.joueur, this.carte)
  }

  get aSauver(): number {
    return this.equipage.filter((m) => !m.sauve).length
  }

  frapper(): void {
    if (this.issue !== 'enCours' || this.joueur.vie <= 0 || this.attaqueEnCours) return
    this.attaqueEnCours = true
    this.attaqueJugee = false
    this.note('attaque')
  }

  relacher(): void {
    this.commandes = { gauche: false, droite: false, saut: false }
  }

  /** Une mise à jour, dans l'ordre de Solo.update : joueur, crabes, équipage, portes. */
  avancer(): void {
    if (this.issue !== 'enCours') return
    this.maj++
    if (this.joueur.vie <= 0) {
      this.mourir()
      return
    }
    this.majJoueur()
    this.majVague()
    for (const c of this.crabes) this.majCrabe(c)
    this.crabes = this.crabes.filter((c) => c.passage < PASSAGE_PORTE && !(c.etat === 'mort' && c.image < 0))
    for (const m of this.equipage) if (!m.sauve) this.majMembre(m)
    if (this.aSauver === 0) {
      this.issue = 'gagne'
      this.note('finNiveau')
    }
    this.majPortes()
  }

  private note(type: 'saut' | 'atterrissage' | 'attaque' | 'blesse' | 'mort' | 'defaite' | 'finNiveau'): void {
    const j = this.joueur
    this.evenements.push({ type, x: j.x + j.l / 2, y: j.y + j.h })
  }

  private noteCrabe(type: 'crabeVaincu' | 'crabeAttaque' | 'apparition' | 'crabeRentre', c: Crabe): void {
    this.evenements.push({ type, x: c.x + c.l / 2, y: c.y + c.h, id: c.id })
  }

  // --- Joueur -------------------------------------------------------------------------------

  private mourir(): void {
    const j = this.joueur
    if (j.etat !== 'mort') {
      j.etat = 'mort'
      j.image = 0
      j.tic = 0
      this.note('mort')
    } else if (j.image === IMAGES_JOUEUR.mort - 1 && j.tic >= MAJ_PAR_IMAGE - 1) {
      this.issue = 'perdu'
      this.note('defaite')
    } else if (++j.tic >= MAJ_PAR_IMAGE) {
      j.tic = 0
      j.image++
    }
  }

  private majJoueur(): void {
    const j = this.joueur
    const { gauche, droite } = this.commandes
    if (droite) j.attaque.x = f(j.x + j.l + 20)
    else if (gauche) j.attaque.x = f(j.x - j.l - 20)
    j.attaque.y = f(j.y + 20)

    this.deplacer()
    if (this.bouge) this.secourir()
    if (this.attaqueEnCours && !this.attaqueJugee && j.image === 1) {
      this.attaqueJugee = true
      const c = this.crabes.find((k) => k.etat !== 'mort' && seTouchent(j.attaque, k))
      if (c) {
        c.etat = 'mort'
        c.image = 0
        c.tic = 0
        j.score += POINTS_CRABE
        this.noteCrabe('crabeVaincu', c)
      }
    }

    if (++j.tic >= MAJ_PAR_IMAGE) {
      j.tic = 0
      if (++j.image >= IMAGES_JOUEUR[j.etat]) {
        j.image = 0
        if (j.etat === 'attaque') this.attaqueEnCours = false
      }
    }
    this.choisirAnimation()
  }

  private choisirAnimation(): void {
    const j = this.joueur
    const avant = j.etat
    j.etat = this.bouge ? 'course' : 'repos'
    if (j.enLAir) j.etat = j.vy < 0 ? 'saut' : 'chute'
    if (this.attaqueEnCours) j.etat = 'attaque'
    if (j.etat !== avant) {
      j.image = j.etat === 'attaque' ? 1 : 0
      j.tic = 0
    }
  }

  private deplacer(): void {
    const j = this.joueur
    const { gauche, droite, saut } = this.commandes
    this.bouge = false
    if (saut && !j.enLAir) {
      j.enLAir = true
      j.vy = VITESSE_SAUT
      this.note('saut')
    }
    if (!j.enLAir && gauche === droite) return

    let vx = 0
    if (gauche) {
      vx -= VITESSE_JOUEUR
      j.sens = -1
    }
    if (droite) {
      vx += VITESSE_JOUEUR
      j.sens = 1
    }
    if (!j.enLAir && !auSol(j, this.carte)) j.enLAir = true
    if (j.enLAir) {
      if (peutAller(j.x, j.y + j.vy, j.l, j.h, this.carte)) {
        j.y = f(j.y + j.vy)
        j.vy = f(j.vy + GRAVITE)
      } else {
        j.y = ySousPlafondOuSurSol(j, j.vy)
        if (j.vy > 0) {
          j.enLAir = false
          j.vy = 0
          this.note('atterrissage')
        } else j.vy = VITESSE_APRES_PLAFOND
      }
    }
    j.x = peutAller(j.x + vx, j.y, j.l, j.h, this.carte) ? f(j.x + vx) : xContreMur(j, vx)
    this.bouge = true
  }

  /** Comme en Java, un seul membre d'équipage par mise à jour. */
  private secourir(): void {
    const m = this.equipage.find((e) => !e.sauve && seTouchent(e, this.joueur))
    if (!m) return
    m.sauve = true
    this.joueur.score += POINTS_EQUIPAGE
    this.evenements.push({ type: 'sauvetage', x: m.x + m.l / 2, y: m.y + m.h, id: m.id, genre: m.genre })
  }

  // --- Crabes et équipage -------------------------------------------------------------------

  private majVague(): void {
    if (--this.avantVague > 0) return
    this.avantVague = ENTRE_VAGUES
    for (const p of this.portes) {
      const c: Crabe = {
        id: this.prochainId++, x: p.x, y: p.y + 51, l: 44, h: 38, sens: -1, vy: 0, enLAir: false, premiere: true, ligne: 0,
        etat: 'repos', image: 0, tic: 0, coupPorte: false, passage: 0,
      }
      this.crabes.push(c)
      this.noteCrabe('apparition', c)
    }
  }

  private tomber(e: Crabe | Membre): boolean {
    if (e.premiere) {
      e.premiere = false
      if (!auSol(e, this.carte)) e.enLAir = true
    }
    if (!e.enLAir) return false
    if (peutAller(e.x, e.y + e.vy, e.l, e.h, this.carte)) {
      e.y = f(e.y + e.vy)
      e.vy = f(e.vy + GRAVITE)
    } else {
      e.enLAir = false
      e.y = ySousPlafondOuSurSol(e, e.vy)
      if ('ligne' in e) e.ligne = Math.trunc(e.y / CASE)
    }
    return true
  }

  private patrouiller(e: Crabe | Membre, vitesse: number): void {
    const vx = vitesse * e.sens
    if (peutAller(e.x + vx, e.y, e.l, e.h, this.carte) && solDevant(e, vx, this.carte)) e.x = f(e.x + vx)
    else e.sens = e.sens === 1 ? -1 : 1
  }

  private majCrabe(c: Crabe): void {
    const j = this.joueur
    if (!this.tomber(c)) {
      if (c.etat === 'repos') this.etatCrabe(c, 'course')
      else if (c.etat === 'course') {
        const ecart = Math.trunc(Math.abs(j.x - c.x))
        if (Math.trunc(j.y / CASE) === c.ligne && ecart <= PORTEE_CRABE * 5 && vueDegagee(this.carte, c, j, c.ligne)) {
          c.sens = j.x > c.x ? 1 : -1
          if (ecart <= PORTEE_CRABE) {
            this.etatCrabe(c, 'attaque')
            this.noteCrabe('crabeAttaque', c)
          }
        }
        this.patrouiller(c, VITESSE_CRABE)
      } else if (c.etat === 'attaque') {
        if (c.image === 0) c.coupPorte = false
        if (c.image === 3 && !c.coupPorte) {
          c.coupPorte = true
          if (seTouchent({ x: c.x - 60, y: c.y, l: 164, h: 38 }, j)) this.blesser()
        }
      }
    }
    if (++c.tic >= MAJ_PAR_IMAGE) {
      c.tic = 0
      if (++c.image >= IMAGES_CRABE[c.etat]) {
        // -1 : animation de mort finie, le crabe est retiré par avancer()
        c.image = c.etat === 'mort' ? -1 : 0
        if (c.etat === 'attaque') c.etat = 'repos'
      }
    }
  }

  private etatCrabe(c: Crabe, etat: EtatCrabe): void {
    c.etat = etat
    c.image = 0
    c.tic = 0
  }

  private blesser(): void {
    const j = this.joueur
    if (j.vie <= 0) return
    j.vie = Math.max(0, j.vie - DEGATS_CRABE)
    if (j.vie > 0) this.note('blesse')
  }

  private majMembre(m: Membre): void {
    if (++m.tic >= MAJ_PAR_IMAGE) {
      m.tic = 0
      m.image = (m.image + 1) % (m.genre === 'roi' ? 8 : 12)
    }
    if (!this.tomber(m)) this.patrouiller(m, VITESSE_EQUIPAGE)
  }

  /** Un crabe qui a passé 200 mises à jour devant une porte la reprend. */
  private majPortes(): void {
    for (const p of this.portes) {
      for (const c of this.crabes) {
        if (c.etat !== 'mort' && seTouchent(p, c) && ++c.passage === PASSAGE_PORTE) this.noteCrabe('crabeRentre', c)
      }
    }
  }
}
