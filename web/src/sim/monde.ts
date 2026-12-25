// Simulation de la version web. Aucun affichage, aucun son, aucune horloge ici : avancer() fait une
// mise à jour de 5 ms et note ce qui s'est passé dans `evenements`.
//
// Le socle vient du mode solo du jeu Java (modesjeu.Solo, entities.*, objets.*) : mêmes cases, même
// gravité, même vitesse, mêmes collisions, 15 points de vie par pince de crabe, 15 points par membre
// d'équipage, crabes qui sortent des portes et y rentrent. La version web y ajoute le reste : autres
// ennemis, points de vie, enchaînement, esquive, plongeon, échelles, pièges, butin, eau et gîte.
//
// Règle suivie partout : un ennemi ou un piège ne blesse qu'après une annonce d'au moins ANNONCE_MIN.

import {
  auSol, CASE, peutAller, seTouchent, solDevant, VIDE, vueDegagee, xContreMur, ySousPlafondOuSurSol,
  type Boite, type Carte, type Point,
} from './collisions'
import { ECHELLE, type Espece, type Genre, type Niveau } from './niveaux'

export type { Espece, Genre } from './niveaux'
export const MAJ_PAR_SECONDE = 200
export const VIE_MAX = 100
export const POINTS_EQUIPAGE = 15
export const POINTS_PIECE = 2
export const PIECES_PAR_COFFRE = 5
export const SOIN = 35
export const DEGATS_CRABE = 15
export const PREMIERE_VAGUE = 2 * MAJ_PAR_SECONDE
export const MAJ_PAR_IMAGE = 25
export const ANNONCE_MIN = 0.35 * MAJ_PAR_SECONDE
/** Un crabe met une seconde à pousser la porte. */
export const ANNONCE_PORTE = MAJ_PAR_SECONDE
export const COYOTE = 20
export const TAMPON_SAUT = 20
export const DUREE_ESQUIVE = 44
export const DUREE_MECHE = 170
export const RAYON_BARIL = 125
export const RAYON_BOMBE = 95
export const SOUFFLE_MAX = 400
export const CHARGE = 110
/** Une série dure tant qu'un ennemi tombe avant ce délai ; elle multiplie les points, jusqu'à MULTIPLE_MAX. */
export const DELAI_SERIE = 4 * MAJ_PAR_SECONDE
export const MULTIPLE_MAX = 5
/** Un coup au moins aussi fort envoie le vaincu voler sur les autres. */
export const RECUL_PROJETE = 3
export const DEGATS_PROJETE = 2

const f = Math.fround
const GRAVITE = f(0.02)
const VITESSE_JOUEUR = 2
const VITESSE_SAUT = -3.5
const VITESSE_SAUT_COURT = -1.3
const VITESSE_APRES_PLAFOND = 1
const VITESSE_ESQUIVE = 4.6
const VITESSE_PLONGEON = 4.4
const VITESSE_ECHELLE = 1.7
const VITESSE_EQUIPAGE = f(0.6)
const REPOS_ESQUIVE = 60
const INVULNERABLE = 170
const TAMPON_FRAPPE = 44
const PASSAGE_PORTE = 200
const CRABES_PAR_PORTE = 2

export type Sens = -1 | 1
export type Coup = 'un' | 'deux' | 'trois' | 'air' | 'charge' | 'plongeon'
export type EtatJoueur = 'repos' | 'course' | 'saut' | 'chute' | 'attaque' | 'esquive' | 'echelle' | 'mort'

interface FicheCoup {
  duree: number
  de: number
  a: number
  degats: number
  portee: number
  recul: number
}
export const COUPS: Record<Coup, FicheCoup> = {
  un: { duree: 50, de: 8, a: 26, degats: 1, portee: 72, recul: 1.4 },
  deux: { duree: 50, de: 8, a: 26, degats: 1, portee: 76, recul: 1.4 },
  trois: { duree: 70, de: 14, a: 34, degats: 2, portee: 88, recul: 3.2 },
  air: { duree: 46, de: 6, a: 28, degats: 1, portee: 72, recul: 1.6 },
  charge: { duree: 80, de: 10, a: 36, degats: 3, portee: 104, recul: 3.6 },
  plongeon: { duree: 1e9, de: 14, a: 1e9, degats: 2, portee: 0, recul: 0.8 },
}
const ENCHAINEMENT: Partial<Record<Coup, Coup>> = { un: 'deux', deux: 'trois' }

export interface FicheEnnemi {
  l: number
  h: number
  pv: number
  points: number
  vitesse: number
}
export const FICHES: Record<Espece, FicheEnnemi> = {
  crabe: { l: 44, h: 38, pv: 2, points: 10, vitesse: f(0.7) },
  dent: { l: 42, h: 42, pv: 3, points: 15, vitesse: f(0.8) },
  etoile: { l: 44, h: 42, pv: 3, points: 15, vitesse: f(0.6) },
  coquillage: { l: 56, h: 38, pv: 4, points: 15, vitesse: 0 },
  canon: { l: 54, h: 40, pv: 5, points: 10, vitesse: 0 },
  totem: { l: 44, h: 54, pv: 6, points: 10, vitesse: 0 },
  boss: { l: 72, h: 114, pv: 56, points: 100, vitesse: f(1.1) },
}
/** Durée de l'annonce de chaque attaque, en mises à jour : le signe que le joueur peut lire. */
export const ANNONCES = {
  pince: 3 * MAJ_PAR_IMAGE, charge: 100, roulade: 95, perle: 100, morsure: 84, boulet: 140, pique: 90,
  sabre: 110, bombes: 100, ruee: 130, meche: DUREE_MECHE, bombe: 280, gite: 240,
} as const

export type EtatEnnemi = 'dort' | 'repos' | 'marche' | 'annonce' | 'attaque' | 'etourdi' | 'blesse' | 'mort'
export type Attaque = 'pince' | 'charge' | 'roulade' | 'perle' | 'morsure' | 'boulet' | 'pique' | 'sabre' | 'bombes' | 'ruee'

export interface Ennemi extends Boite {
  id: number
  espece: Espece
  pv: number
  sens: Sens
  vx: number
  vy: number
  enLAir: boolean
  etat: EtatEnnemi
  attaque: Attaque
  /** Mises à jour passées dans l'état courant. */
  t: number
  /** Mises à jour avant de pouvoir attaquer encore. */
  repos: number
  touche: boolean
  porte: number
  passage: number
  /** Numéro du prochain motif, pour le totem et le boss. */
  motif: number
}

export interface Tir extends Boite {
  id: number
  genre: 'boulet' | 'perle' | 'pique' | 'bombe'
  vx: number
  vy: number
  ami: boolean
  t: number
}

/** Un ennemi vaincu d'un grand coup : il vole et renverse ce qu'il touche. */
export interface Projete extends Boite {
  id: number
  espece: Espece
  vx: number
  vy: number
  t: number
  frappes: number[]
}

export interface Baril extends Boite {
  id: number
  vx: number
  vy: number
  /** Mises à jour avant l'explosion, ou -1 si la mèche est éteinte. */
  meche: number
}

export interface Piece extends Boite {
  id: number
  vx: number
  vy: number
  libre: boolean
  t: number
}

export interface Membre extends Boite {
  id: number
  genre: Genre
  sens: Sens
  vy: number
  enLAir: boolean
  sauve: boolean
}

export interface Joueur extends Boite {
  vie: number
  score: number
  sens: Sens
  vx: number
  vy: number
  enLAir: boolean
  etat: EtatJoueur
  coup: Coup
  /** Mises à jour passées dans l'état courant. */
  t: number
  invulnerable: number
  /** Mises à jour de maintien de la touche d'attaque. */
  maintien: number
  souffle: number
}

export interface Commandes {
  gauche: boolean
  droite: boolean
  haut: boolean
  bas: boolean
  saut: boolean
  frappe: boolean
}
const RIEN: Commandes = { gauche: false, droite: false, haut: false, bas: false, saut: false, frappe: false }

export type TypeEvenement =
  | 'saut' | 'atterrissage' | 'esquive' | 'coup' | 'touche' | 'pare' | 'vaincu' | 'blesse' | 'mort' | 'defaite' | 'finNiveau' | 'chargePrete' | 'rebond'
  | 'apparition' | 'rentre' | 'annonce' | 'tir' | 'impact' | 'explosion' | 'meche' | 'sauvetage' | 'remontee' | 'piece' | 'coffre' | 'potion' | 'fanal'
  | 'retombe' | 'boss' | 'gite' | 'eau' | 'noyade' | 'reprise'
export interface Evenement {
  type: TypeEvenement
  x: number
  y: number
  id?: number
  genre?: Genre
  espece?: Espece
  attaque?: Attaque
  coup?: Coup
  n?: number
  /** Pour un vaincu : points gagnés, rang dans la série, et s'il part en vol. */
  points?: number
  serie?: number
  vole?: boolean
}

export type Issue = 'enCours' | 'gagne' | 'perdu'
export interface Echelle {
  x: number
  /** Rangée du pont du haut et rangée du plancher du bas. */
  haut: number
  bas: number
}

const etageDe = (b: Boite) => Math.floor((b.y + b.h - 2) / CASE / 4)
const milieu = (b: Boite) => b.x + b.l / 2

export class Monde {
  readonly carte: Carte
  readonly portes: (Boite & { id: number })[]
  readonly equipage: Membre[]
  readonly joueur: Joueur
  readonly echelles: Echelle[] = []
  readonly coffres: (Boite & { id: number; ouvert: boolean })[]
  readonly potions: (Boite & { id: number; pris: boolean })[]
  readonly fanaux: (Boite & { id: number; allume: boolean })[]
  readonly butinTotal: number
  ennemis: Ennemi[] = []
  tirs: Tir[] = []
  projetes: Projete[] = []
  /** Ennemis vaincus d'affilée, mises à jour avant la fin de la série, plus longue série du galion. */
  serie = 0
  resteSerie = 0
  serieMax = 0
  barils: Baril[]
  pieces: Piece[]
  commandes: Commandes = { ...RIEN }
  issue: Issue = 'enCours'
  maj = 0
  butin = 0
  chutes = 0
  avantVague = PREMIERE_VAGUE
  /** Hauteur de l'eau, en pixels Java ; Infinity si la cale est sèche. */
  eau = Infinity
  /** -1 ou 1 quand le pont penche, 0 sinon ; `giteAnnoncee` prévient avant. */
  gite: -1 | 0 | 1 = 0
  giteAnnoncee: -1 | 0 | 1 = 0
  evenements: Evenement[] = []

  private prochainId = 0
  private reprisePoint: Point
  private coyote = 0
  private tamponSaut = 0
  private tamponFrappe = 0
  private tamponEsquive = 0
  private reposEsquive = 0
  private esquiveEnLAir = false
  private sautTenu = false
  private suite: Coup | null = null
  private finSuite = 0
  private frappes = new Set<number>()
  private echelle: Echelle | null = null
  private vitesseChute = 0

  constructor(readonly niveau: Niveau, score = 0) {
    this.carte = niveau.carte
    const id = () => this.prochainId++
    const pose = (p: Point, l: number, h: number) => ({ id: id(), x: p.x + (CASE - l) / 2, y: p.y + CASE - h - 1, l, h })
    // objets.Porte : boîte de 78 x 98, remontée de 36 px
    this.portes = niveau.portes.map((p) => ({ id: id(), x: p.x, y: p.y - 36, l: 78, h: 98 }))
    this.equipage = niveau.equipage.map((p) => ({
      id: id(), genre: p.genre, x: p.x, y: p.y, l: p.genre === 'roi' ? 74 : 46, h: 50, sens: -1, vy: 0, enLAir: true, sauve: false,
    }))
    this.ennemis = niveau.ennemis.map((p) => this.creer(p.espece, p, p.sens))
    this.barils = niveau.barils.map((p) => ({ ...pose(p, 46, 52), vx: 0, vy: 0, meche: -1 }))
    this.pieces = niveau.pieces.map((p) => ({ ...pose(p, 24, 24), y: p.y + 22, vx: 0, vy: 0, libre: false, t: 0 }))
    this.coffres = niveau.coffres.map((p) => ({ ...pose(p, 54, 46), ouvert: false }))
    this.potions = niveau.potions.map((p) => ({ ...pose(p, 24, 32), pris: false }))
    this.fanaux = niveau.fanaux.map((p) => ({ ...pose(p, 50, 116), allume: false }))
    this.butinTotal = this.pieces.length + this.coffres.length * PIECES_PAR_COFFRE
    for (let x = 0; x < this.carte[0]!.length; x++) {
      for (let y = 4; y < 16; y += 4) if (this.carte[y]![x] === ECHELLE) this.echelles.push({ x, haut: y, bas: y + 4 })
    }
    if (niveau.eau) this.eau = 16 * CASE - 6
    this.reprisePoint = { ...niveau.depart }
    this.joueur = {
      ...niveau.depart, l: 40, h: 54, vie: VIE_MAX, score, sens: 1, vx: 0, vy: 0, enLAir: false, etat: 'repos', coup: 'un', t: 0,
      invulnerable: 0, maintien: 0, souffle: SOUFFLE_MAX,
    }
    this.joueur.enLAir = !auSol(this.joueur, this.carte)
  }

  get aSauver(): number {
    return this.equipage.filter((m) => !m.sauve).length
  }

  get boss(): Ennemi | undefined {
    return this.ennemis.find((e) => e.espece === 'boss')
  }

  // --- Ce que demande le joueur. Une pression est retenue un instant, même plus courte qu'une image ---

  sauter(): void {
    this.tamponSaut = TAMPON_SAUT
  }

  /** Haut : prend l'échelle s'il y en a une, saute sinon. */
  monter(): void {
    if (!this.echelle && !this.echelleProche(true)) this.sauter()
  }

  frapper(): void {
    this.tamponFrappe = TAMPON_FRAPPE
  }

  esquiver(): void {
    this.tamponEsquive = TAMPON_SAUT
  }

  relacher(): void {
    this.commandes = { ...RIEN }
  }

  /** Repart du dernier fanal allumé, sans perdre l'équipage déjà sauvé. */
  reprendre(): void {
    const j = this.joueur
    Object.assign(j, { ...this.reprisePoint, vie: VIE_MAX, vx: 0, vy: 0, enLAir: false, etat: 'repos', t: 0, invulnerable: 300, maintien: 0, souffle: SOUFFLE_MAX })
    j.enLAir = !auSol(j, this.carte)
    this.issue = 'enCours'
    this.tirs = []
    this.projetes = []
    this.echelle = null
    this.suite = null
    this.tamponSaut = this.tamponFrappe = this.tamponEsquive = 0
    this.avantVague = Math.max(this.avantVague, 3 * MAJ_PAR_SECONDE)
    if (this.niveau.eau) this.eau = Math.max(this.eau, (etageDe(j) * 4 + 4) * CASE + 90)
    for (const e of this.ennemis) {
      if (e.etat === 'mort') continue
      if (e.espece === 'boss') {
        e.pv = Math.min(FICHES.boss.pv, e.pv + 8)
        e.x = this.niveau.ennemis.find((n) => n.espece === 'boss')!.x
      }
      this.passer(e, e.espece === 'boss' ? 'dort' : 'repos')
      e.repos = 200
    }
    this.note('reprise', j)
  }

  /** Une mise à jour : joueur, vagues, ennemis, tirs, barils, butin, équipage, portes. */
  avancer(): void {
    if (this.issue !== 'enCours') return
    this.maj++
    if (this.joueur.vie <= 0) return this.mourir()
    if (this.resteSerie > 0 && --this.resteSerie === 0) this.serie = 0
    this.majNavire()
    this.majJoueur()
    this.majVague()
    for (const e of this.ennemis) this.majEnnemi(e)
    this.ennemis = this.ennemis.filter((e) => e.passage < PASSAGE_PORTE && !(e.etat === 'mort' && e.t > (e.espece === 'boss' ? 400 : 2)))
    this.majTirs()
    this.majProjetes()
    this.majBarils()
    this.majButin()
    for (const m of this.equipage) if (!m.sauve) this.majMembre(m)
    this.majPortes()
    if (this.aSauver === 0 && !this.boss && this.joueur.vie > 0) {
      this.issue = 'gagne'
      this.note('finNiveau', this.joueur)
    }
  }

  private note(type: TypeEvenement, b: Boite, plus: Partial<Evenement> = {}): void {
    this.evenements.push({ type, x: b.x + b.l / 2, y: b.y + b.h, ...plus })
  }

  private creer(espece: Espece, p: Point, sens: Sens): Ennemi {
    const { l, h, pv } = FICHES[espece]
    return {
      id: this.prochainId++, espece, pv, x: p.x + (CASE - l) / 2, y: p.y + CASE - h - 1, l, h, sens, vx: 0, vy: 0, enLAir: false,
      etat: espece === 'boss' ? 'dort' : 'repos', attaque: 'pince', t: 0, repos: 60, touche: false, porte: -1, passage: 0, motif: 0,
    }
  }

  // --- Navire : montée des eaux et gîte ---------------------------------------------------------

  private majNavire(): void {
    const { eau, gite } = this.niveau
    if (eau) {
      if (this.maj === Math.round(eau.delai * MAJ_PAR_SECONDE)) this.evenements.push({ type: 'eau', x: this.joueur.x, y: this.eau })
      if (this.maj > eau.delai * MAJ_PAR_SECONDE) this.eau = Math.max(4 * CASE + 50, this.eau - (4 * CASE) / (eau.parPont * MAJ_PAR_SECONDE))
    }
    if (gite) {
      const cycle = 9 * MAJ_PAR_SECONDE
      const k = this.maj % cycle
      const sens: Sens = Math.floor(this.maj / cycle) % 2 ? -1 : 1
      const debut = cycle - 700
      this.giteAnnoncee = k >= debut && k < debut + ANNONCES.gite ? sens : 0
      this.gite = k >= debut + ANNONCES.gite ? sens : 0
      if (k === debut) this.note('gite', this.joueur, { n: sens })
    }
  }

  private pousser(b: Boite, vx: number): void {
    if (vx && peutAller(b.x + vx, b.y, b.l, Math.min(b.h, 56), this.carte)) b.x = f(b.x + vx)
  }

  // --- Joueur -----------------------------------------------------------------------------------

  private mourir(): void {
    const j = this.joueur
    if (j.etat !== 'mort') {
      j.etat = 'mort'
      j.t = 0
      this.chutes++
      this.echelle = null
      this.note('mort', j)
    } else if (++j.t >= 8 * MAJ_PAR_IMAGE) {
      this.issue = 'perdu'
      this.note('defaite', j)
    }
  }

  private etat(e: EtatJoueur): void {
    const j = this.joueur
    if (j.etat === e) return
    j.etat = e
    j.t = 0
  }

  private majJoueur(): void {
    const j = this.joueur
    const c = this.commandes
    j.t++
    if (j.invulnerable > 0) j.invulnerable--
    if (this.reposEsquive > 0) this.reposEsquive--
    if (this.finSuite > 0 && --this.finSuite === 0) this.suite = null
    if (!j.enLAir) {
      this.coyote = COYOTE
      this.esquiveEnLAir = false
    } else if (this.coyote > 0) this.coyote--
    // Une touche d'attaque tenue arme le coup chargé, lâché quand on la relâche
    if (c.frappe) {
      if (++j.maintien === CHARGE) this.note('chargePrete', j)
    } else {
      if (j.maintien >= CHARGE && j.etat !== 'echelle' && j.etat !== 'esquive') this.lancer('charge')
      j.maintien = 0
    }

    if (this.echelle) this.grimper()
    else {
      const prise = c.haut || c.bas ? this.echelleProche(c.haut) : null
      if (prise && j.etat !== 'esquive' && !(j.etat === 'attaque' && j.coup === 'plongeon')) {
        this.echelle = prise
        j.vx = j.vy = 0
        j.enLAir = false
        this.etat('echelle')
        this.grimper()
      } else {
        if (this.tamponEsquive > 0 && this.reposEsquive <= 0 && j.etat !== 'esquive' && !(j.enLAir && this.esquiveEnLAir)) this.partirEnEsquive()
        if (j.etat === 'esquive') this.glisser()
        else {
          if (this.tamponFrappe > 0) this.choisirCoup()
          this.deplacer()
          if (j.etat === 'attaque') this.porterCoup()
          else this.etat(j.enLAir ? (j.vy < 0 ? 'saut' : 'chute') : c.gauche !== c.droite ? 'course' : 'repos')
        }
      }
    }
    if (this.tamponSaut > 0) this.tamponSaut--
    if (this.tamponFrappe > 0) this.tamponFrappe--
    if (this.tamponEsquive > 0) this.tamponEsquive--
    this.respirer()
    this.secourir()
  }

  private echelleProche(monte: boolean): Echelle | null {
    const j = this.joueur
    const bas = j.y + j.h
    for (const e of this.echelles) {
      if (Math.abs(milieu(j) - (e.x * CASE + CASE / 2)) > 24) continue
      // En haut, l'échelle se prend en descendant ; plus bas, en montant ou au passage
      const surLePont = Math.abs(bas - e.haut * CASE) < 4 && !j.enLAir
      if (surLePont ? !monte : bas > (e.haut + 1) * CASE + 20 && bas < e.bas * CASE + 2 && (monte || j.enLAir)) return e
    }
    return null
  }

  private grimper(): void {
    const j = this.joueur
    const e = this.echelle!
    const c = this.commandes
    const quitter = () => {
      this.echelle = null
      this.sautTenu = false
    }
    j.x = f(e.x * CASE + CASE / 2 - j.l / 2)
    const vy = c.haut === c.bas ? 0 : c.haut ? -VITESSE_ECHELLE : VITESSE_ECHELLE
    if (!vy) j.t-- // l'animation s'arrête avec lui
    const [haut, bas] = [e.haut * CASE - j.h - 1, e.bas * CASE - j.h - 1]
    j.y = f(Math.max(haut, Math.min(bas, j.y + vy)))
    if ((j.y === f(haut) && vy < 0) || (j.y === f(bas) && vy > 0)) {
      quitter()
      this.etat('repos')
      return
    }
    // Sous l'épaisseur du pont, on peut lâcher prise de côté ou sauter
    const degage = j.y > (e.haut + 1) * CASE + 2
    if (degage && (this.tamponSaut > 0 || (c.gauche !== c.droite && !c.haut && !c.bas))) {
      quitter()
      j.enLAir = true
      j.vy = this.tamponSaut > 0 ? VITESSE_SAUT * 0.6 : 0
      this.tamponSaut = 0
      this.coyote = 0
      this.etat('chute')
    }
  }

  private partirEnEsquive(): void {
    const j = this.joueur
    const c = this.commandes
    if (c.gauche !== c.droite) j.sens = c.droite ? 1 : -1
    this.tamponEsquive = 0
    this.esquiveEnLAir = j.enLAir
    this.suite = null
    j.etat = 'esquive'
    j.t = 0
    j.vy = 0
    j.vx = 0
    j.invulnerable = Math.max(j.invulnerable, DUREE_ESQUIVE + 8)
    this.note('esquive', j)
  }

  private glisser(): void {
    const j = this.joueur
    this.avancerX(VITESSE_ESQUIVE * j.sens)
    if (!j.enLAir && !auSol(j, this.carte)) j.enLAir = true
    if (j.t < DUREE_ESQUIVE) return
    this.reposEsquive = REPOS_ESQUIVE
    this.etat(j.enLAir ? 'chute' : 'repos')
  }

  private choisirCoup(): void {
    const j = this.joueur
    if (j.etat === 'attaque') {
      if (j.coup === 'plongeon' || j.t < COUPS[j.coup].duree - 14) return
    }
    if (j.enLAir) return this.lancer(this.commandes.bas ? 'plongeon' : 'air')
    this.lancer(this.suite ?? 'un')
  }

  private lancer(coup: Coup): void {
    const j = this.joueur
    const c = this.commandes
    if (c.gauche !== c.droite) j.sens = c.droite ? 1 : -1
    this.tamponFrappe = 0
    j.etat = 'attaque'
    j.coup = coup
    j.t = 0
    this.frappes.clear()
    this.suite = ENCHAINEMENT[coup] ?? null
    this.finSuite = COUPS[coup].duree + 60
    if (coup === 'plongeon') {
      j.vy = 0
      j.vx = 0
    } else if (coup === 'charge') j.vx = 3.4 * j.sens
    this.note('coup', j, { coup })
  }

  /** Zone atteinte par la lame. */
  zoneCoup(): Boite {
    const j = this.joueur
    if (j.coup === 'plongeon') return { x: j.x - 12, y: j.y + 26, l: j.l + 24, h: 48 }
    const p = COUPS[j.coup].portee
    // La lame part du corps : un ennemi collé est touché aussi
    return { x: j.sens > 0 ? j.x : j.x + j.l - p, y: j.y - (j.coup === 'air' || j.coup === 'trois' ? 24 : 4), l: p, h: j.h + (j.coup === 'air' ? 44 : j.coup === 'trois' ? 24 : 2) }
  }

  private porterCoup(): void {
    const j = this.joueur
    const fiche = COUPS[j.coup]
    if (j.coup === 'plongeon' && !j.enLAir) {
      // Le plongeon finit au sol, avec un court temps pour se relever
      j.coup = 'air'
      j.t = 20
      this.frappes.clear()
      return
    }
    if (j.t >= fiche.de && j.t <= fiche.a) {
      const zone = this.zoneCoup()
      for (const e of this.ennemis) {
        if (e.etat === 'mort' || this.frappes.has(e.id) || !seTouchent(zone, e)) continue
        this.frappes.add(e.id)
        this.toucher(e, fiche.degats, (j.coup === 'plongeon' ? Math.sign(milieu(e) - milieu(j)) || 1 : j.sens) * fiche.recul)
        if (j.coup === 'plongeon') this.rebondir()
      }
      for (const b of this.barils) {
        if (this.frappes.has(b.id) || !seTouchent(zone, b)) continue
        this.frappes.add(b.id)
        this.allumer(b, j.coup === 'plongeon' ? 0 : j.sens * (1.9 + fiche.degats * 0.5))
        if (j.coup === 'plongeon') this.rebondir()
      }
      for (const c of this.coffres) {
        if (c.ouvert || !seTouchent(zone, c)) continue
        c.ouvert = true
        this.note('coffre', c)
        for (let i = 0; i < PIECES_PAR_COFFRE; i++) this.pieces.push({ id: this.prochainId++, x: milieu(c) - 12, y: c.y - 6, l: 24, h: 24, vx: (i - 2) * 0.32, vy: -1.9 - (i % 2) * 0.35, libre: true, t: 0 })
      }
      for (const t of this.tirs) {
        if (t.ami || !seTouchent(zone, t)) continue
        // Perle et bombe repartent d'où elles viennent ; la pique casse ; le boulet passe
        if (t.genre === 'boulet') continue
        t.ami = true
        if (t.genre === 'pique') t.t = 1e6
        else if (t.genre === 'perle') t.vx = Math.abs(t.vx) * 1.5 * j.sens
        else {
          t.vx = 3.2 * j.sens
          t.vy = -1.1
        }
        this.note('pare', t)
      }
    }
    if (j.t >= fiche.duree) this.etat(j.enLAir ? 'chute' : 'repos')
  }

  private rebondir(): void {
    const j = this.joueur
    j.vy = -2.9
    j.enLAir = true
    this.sautTenu = false
    this.esquiveEnLAir = false
    this.note('rebond', j)
    this.etat('saut')
  }

  private avancerX(vx: number): void {
    const j = this.joueur
    if (!vx) return
    j.x = peutAller(j.x + vx, j.y, j.l, j.h, this.carte) ? f(j.x + vx) : xContreMur(j, vx)
  }

  private deplacer(): void {
    const j = this.joueur
    const { gauche, droite, haut, saut } = this.commandes
    const mouille = j.y + 20 > this.eau
    if (this.tamponSaut > 0 && (!j.enLAir || this.coyote > 0) && !(j.etat === 'attaque' && j.coup === 'charge')) {
      j.enLAir = true
      j.vy = VITESSE_SAUT
      this.tamponSaut = 0
      this.coyote = 0
      this.sautTenu = true
      this.note('saut', j)
    }
    // Touche relâchée pendant la montée : le saut est écourté
    if (this.sautTenu && !(saut || haut)) {
      this.sautTenu = false
      if (j.vy < VITESSE_SAUT_COURT) j.vy = VITESSE_SAUT_COURT
    }
    const frappe = j.etat === 'attaque'
    let vx = 0
    if (gauche !== droite) {
      if (!frappe) j.sens = droite ? 1 : -1
      vx = (droite ? 1 : -1) * VITESSE_JOUEUR * (frappe && !j.enLAir ? 0.45 : 1) * (mouille ? 0.7 : 1)
    }
    const plonge = frappe && j.coup === 'plongeon'
    if (plonge) vx *= 0.4
    if (Math.abs(j.vx) > 0.05) {
      vx += j.vx
      j.vx *= j.enLAir ? 0.985 : 0.95
    } else j.vx = 0
    vx += this.gite * 0.75

    if (!j.enLAir && !auSol(j, this.carte)) j.enLAir = true
    if (j.enLAir) {
      if (plonge) j.vy = j.t < COUPS.plongeon.de ? 0 : VITESSE_PLONGEON
      if (peutAller(j.x, j.y + j.vy, j.l, j.h, this.carte)) {
        j.y = f(j.y + j.vy)
        if (!plonge) j.vy = f(Math.min(4.6, j.vy + GRAVITE * (mouille ? 0.7 : 1)))
        this.vitesseChute = j.vy
      } else {
        j.y = ySousPlafondOuSurSol(j, j.vy)
        if (j.vy > 0) {
          j.enLAir = false
          j.vy = 0
          this.sautTenu = false
          this.note('atterrissage', j, { n: this.vitesseChute })
        } else j.vy = VITESSE_APRES_PLAFOND
      }
    }
    this.avancerX(vx)
  }

  private respirer(): void {
    const j = this.joueur
    if (j.y + 14 > this.eau) {
      if (--j.souffle <= 0) {
        j.souffle = 130
        this.note('noyade', j)
        this.blesser(10, 0, true)
      }
    } else j.souffle = Math.min(SOUFFLE_MAX, j.souffle + 4)
  }

  private secourir(): void {
    for (const m of this.equipage) {
      if (m.sauve || !seTouchent(m, this.joueur)) continue
      m.sauve = true
      this.joueur.score += POINTS_EQUIPAGE
      // Un sauvetage laisse le temps de reprendre la série
      if (this.serie) this.resteSerie = DELAI_SERIE
      this.note('sauvetage', m, { id: m.id, genre: m.genre })
    }
  }

  private blesser(degats: number, recul: number, eau = false): void {
    const j = this.joueur
    if (j.vie <= 0 || (j.invulnerable > 0 && !eau)) return
    j.vie = Math.max(0, j.vie - degats)
    this.serie = this.resteSerie = 0
    j.invulnerable = INVULNERABLE
    if (this.echelle && recul) {
      this.echelle = null
      j.enLAir = true
    }
    if (recul) j.vx = recul
    if (j.vie > 0) {
      this.note('blesse', j, { n: degats })
      if (j.etat !== 'esquive' && !this.echelle) this.etat(j.enLAir ? 'chute' : 'repos')
    }
  }

  // --- Ennemis ----------------------------------------------------------------------------------

  private majVague(): void {
    if (!this.portes.length || --this.avantVague > 0) return
    this.avantVague = Math.round(this.niveau.vague * MAJ_PAR_SECONDE)
    for (const p of this.portes) {
      if (this.ennemis.filter((e) => e.porte === p.id).length >= CRABES_PAR_PORTE) continue
      const c = this.creer('crabe', { x: p.x, y: p.y + 36 }, -1)
      c.porte = p.id
      this.ennemis.push(c)
      this.note('apparition', c, { id: c.id })
    }
  }

  private passer(e: Ennemi, etat: EtatEnnemi): void {
    e.etat = etat
    e.t = 0
    e.touche = false
  }

  private annoncer(e: Ennemi, attaque: Attaque): void {
    e.attaque = attaque
    e.sens = e.espece === 'canon' || e.espece === 'totem' ? e.sens : milieu(this.joueur) > milieu(e) ? 1 : -1
    this.passer(e, 'annonce')
    this.note('annonce', e, { id: e.id, espece: e.espece, attaque })
  }

  private toucher(e: Ennemi, degats: number, recul: number): void {
    if (e.etat === 'mort') return
    e.pv -= degats
    const fixe = e.espece === 'canon' || e.espece === 'totem' || e.espece === 'coquillage'
    if (e.pv <= 0) {
      this.passer(e, 'mort')
      this.serie++
      this.serieMax = Math.max(this.serieMax, this.serie)
      this.resteSerie = DELAI_SERIE
      const points = FICHES[e.espece].points * Math.min(this.serie, MULTIPLE_MAX)
      this.joueur.score += points
      const vole = !fixe && e.espece !== 'boss' && Math.abs(recul) >= RECUL_PROJETE
      if (vole) this.projetes.push({ id: e.id, espece: e.espece, x: e.x, y: e.y, l: e.l, h: e.h, vx: 3.2 * Math.sign(recul), vy: -1.05, t: 0, frappes: [e.id] })
      this.note('vaincu', e, { id: e.id, espece: e.espece, n: Math.sign(recul) || 1, points, serie: this.serie, vole })
      return
    }
    this.note('touche', e, { id: e.id, espece: e.espece, n: degats })
    if (e.espece === 'boss') {
      // Il ne recule que surpris : bombe renvoyée ou coup reçu pendant qu'il souffle
      if (degats >= 4) this.passer(e, 'etourdi')
      return
    }
    if (!fixe) e.vx = recul
    // Une étoile frappée en pleine roulade repart dans l'autre sens
    if (e.espece === 'etoile' && e.etat === 'attaque') {
      e.sens = recul > 0 ? 1 : -1
      return
    }
    // Un piège encaisse sans s'interrompre ; un ennemi perd son attaque
    if (e.espece !== 'canon' && e.espece !== 'totem') this.passer(e, 'blesse')
  }

  private tomber(e: { x: number; y: number; l: number; h: number; vy: number; enLAir: boolean }): boolean {
    if (!e.enLAir) {
      if (auSol(e, this.carte)) return false
      e.enLAir = true
    }
    if (peutAller(e.x, e.y + e.vy, e.l, e.h, this.carte)) {
      e.y = f(e.y + e.vy)
      e.vy = f(e.vy + GRAVITE)
    } else {
      e.y = ySousPlafondOuSurSol(e, e.vy)
      e.enLAir = e.vy <= 0
      e.vy = 0
    }
    return true
  }

  private patrouiller(e: Boite & { sens: Sens }, vitesse: number): void {
    const vx = vitesse * e.sens
    if (peutAller(e.x + vx, e.y, e.l, e.h, this.carte) && solDevant(e, vx, this.carte)) e.x = f(e.x + vx)
    else e.sens = e.sens === 1 ? -1 : 1
  }

  /** Le joueur est-il au même étage, visible et à moins de `cases` cases ? */
  private voit(e: Ennemi, cases: number): boolean {
    const j = this.joueur
    if (etageDe(j) !== etageDe(e) || this.echelle) return false
    return Math.abs(milieu(j) - milieu(e)) <= cases * CASE && vueDegagee(this.carte, e, j, etageDe(e) * 4 + 3)
  }

  private majEnnemi(e: Ennemi): void {
    e.t++
    if (e.repos > 0) e.repos--
    if (e.etat === 'mort') return
    if (e.espece === 'boss') return this.majBoss(e)
    if (Math.abs(e.vx) > 0.05) {
      if (peutAller(e.x + e.vx, e.y, e.l, e.h, this.carte)) e.x = f(e.x + e.vx)
      else e.vx = 0
      e.vx *= 0.95
    }
    const fixe = FICHES[e.espece].vitesse === 0
    if (!fixe && this.gite) this.pousser(e, this.gite * 0.4)
    if (this.tomber(e)) return
    switch (e.etat) {
      case 'blesse':
        if (e.t >= 42) this.passer(e, 'marche')
        return
      case 'etourdi':
        if (e.t >= 170) this.passer(e, 'marche')
        return
      case 'repos':
        if (e.t >= 45) this.passer(e, 'marche')
        return
      case 'marche':
        this.chercher(e)
        return
      case 'annonce':
        if (e.t >= ANNONCES[e.attaque]) {
          this.passer(e, 'attaque')
          this.declencher(e)
        }
        return
      case 'attaque':
        this.attaquer(e)
    }
  }

  private chercher(e: Ennemi): void {
    const j = this.joueur
    const d = Math.abs(milieu(j) - milieu(e))
    const devant = (milieu(j) - milieu(e)) * e.sens > 0
    switch (e.espece) {
      case 'crabe':
        if (this.voit(e, 5)) {
          e.sens = j.x > e.x ? 1 : -1
          if (d <= CASE && e.repos <= 0) return this.annoncer(e, 'pince')
        }
        break
      case 'dent':
        if (e.repos <= 0 && this.voit(e, 5)) return this.annoncer(e, 'charge')
        break
      case 'etoile':
        if (e.repos <= 0 && this.voit(e, 5.5)) return this.annoncer(e, 'roulade')
        break
      case 'coquillage':
        if (e.repos <= 0 && this.voit(e, 6.5)) return this.annoncer(e, d < 78 ? 'morsure' : 'perle')
        return
      case 'canon':
        if (e.repos <= 0 && devant && this.voit(e, 7.5)) return this.annoncer(e, 'boulet')
        return
      case 'totem':
        if (e.repos <= 0 && devant && this.voit(e, 7)) return this.annoncer(e, 'pique')
        return
    }
    this.patrouiller(e, FICHES[e.espece].vitesse)
  }

  /** Ce qui part au moment précis où l'annonce finit. */
  private declencher(e: Ennemi): void {
    const devant = e.sens > 0 ? e.x + e.l : e.x
    const tir = (genre: Tir['genre'], cote: number, y: number, vx: number) => {
      this.tirs.push({ id: this.prochainId++, genre, x: devant - (e.sens > 0 ? 0 : cote), y, l: cote, h: cote, vx: vx * e.sens, vy: 0, ami: false, t: 0 })
      this.note('tir', e, { id: e.id, espece: e.espece })
    }
    if (e.attaque === 'perle') tir('perle', 16, e.y + 12, 2.1)
    if (e.attaque === 'boulet') tir('boulet', 24, e.y + 4, 2.9)
    // Deux piques basses à sauter, puis une haute qui punit celui qui saute encore
    if (e.attaque === 'pique') tir('pique', 16, e.y + (e.motif++ % 3 === 2 ? -20 : 26), 2.5)
  }

  private attaquer(e: Ennemi): void {
    const j = this.joueur
    switch (e.attaque) {
      case 'pince':
        if (!e.touche && e.t < MAJ_PAR_IMAGE) {
          if (seTouchent({ x: e.x - 60, y: e.y, l: 164, h: 38 }, j)) {
            e.touche = true
            this.blesser(DEGATS_CRABE, j.x > e.x ? 1.6 : -1.6)
          }
        }
        if (e.t >= 4 * MAJ_PAR_IMAGE) {
          e.repos = 60
          this.passer(e, 'repos')
        }
        return
      case 'charge': {
        const vx = 3.3 * e.sens
        const libre = peutAller(e.x + vx, e.y, e.l, e.h, this.carte)
        if (libre && solDevant(e, vx, this.carte)) e.x = f(e.x + vx)
        else if (e.t > 4) {
          e.repos = 220
          if (!libre) this.note('impact', e)
          return this.passer(e, 'etourdi')
        }
        if (seTouchent(e, j)) this.blesser(15, e.sens * 2)
        if (e.t >= 130) {
          e.repos = 200
          this.passer(e, 'etourdi')
        }
        return
      }
      case 'roulade': {
        const vx = 2.5 * e.sens
        if (peutAller(e.x + vx, e.y, e.l, e.h, this.carte)) e.x = f(e.x + vx)
        else {
          e.sens = e.sens > 0 ? -1 : 1
          this.note('impact', e)
        }
        if (seTouchent(e, j)) this.blesser(12, e.sens * 1.8)
        if (e.t >= 420) {
          e.repos = 240
          this.passer(e, 'etourdi')
        }
        return
      }
      case 'morsure':
        if (!e.touche && e.t < 24 && seTouchent({ x: e.sens > 0 ? e.x : e.x - 40, y: e.y - 20, l: e.l + 40, h: 58 }, j)) {
          e.touche = true
          this.blesser(12, e.sens * 2)
        }
        break
    }
    if (e.t >= 60) {
      e.repos = { perle: 190, morsure: 120, boulet: 300, pique: 60 }[e.attaque as 'perle'] ?? 100
      this.passer(e, 'marche')
    }
  }

  // --- Boss : trois attaques, chacune annoncée, puis un temps où il souffle ----------------------

  private majBoss(e: Ennemi): void {
    const j = this.joueur
    const d = milieu(j) - milieu(e)
    const enragee = e.pv <= FICHES.boss.pv / 2
    const avancer = (vx: number) => {
      const x = e.x + vx
      const libre = peutAller(x, e.y + e.h - 40, e.l, 40, this.carte) && x > CASE && x + e.l < (this.carte[0]!.length - 1) * CASE
      if (libre) e.x = f(x)
      return libre
    }
    switch (e.etat) {
      case 'dort':
        if (etageDe(j) === etageDe(e) && Math.abs(d) < 8 * CASE && j.etat !== 'echelle') {
          this.note('boss', e, { id: e.id })
          this.passer(e, 'repos')
        }
        return
      case 'blesse':
      case 'repos':
        e.sens = d > 0 ? 1 : -1
        if (e.t >= (enragee ? 110 : 150)) {
          if (etageDe(j) !== etageDe(e)) return this.passer(e, 'repos')
          const suite: Attaque[] = enragee ? ['ruee', 'bombes', 'sabre', 'bombes'] : ['sabre', 'bombes']
          const a = suite[e.motif % suite.length]!
          if (a === 'sabre') return this.passer(e, 'marche')
          e.motif++
          this.annoncer(e, a)
        }
        return
      case 'marche':
        e.sens = d > 0 ? 1 : -1
        if (Math.abs(d) < 118 || e.t > 420) {
          e.motif++
          return this.annoncer(e, 'sabre')
        }
        avancer((enragee ? 1.45 : 1.1) * e.sens)
        return
      case 'annonce':
        if (e.t < ANNONCES[e.attaque]) return
        this.passer(e, 'attaque')
        if (e.attaque === 'bombes') {
          const n = enragee ? 3 : 2
          for (let i = 0; i < n; i++) {
            // Tir en cloche vers le joueur, écarté d'une bombe à l'autre
            const vol = 150
            const but = milieu(j) + (i - (n - 1) / 2) * 120
            const x = milieu(e) + e.sens * 20
            this.tirs.push({ id: this.prochainId++, genre: 'bombe', x: x - 14, y: e.y + 20, l: 28, h: 28, vx: Math.max(-3.4, Math.min(3.4, (but - x) / vol)), vy: -1.35, ami: false, t: 0 })
          }
          this.note('tir', e, { id: e.id, espece: 'boss' })
        }
        return
      case 'attaque':
        if (e.attaque === 'sabre') {
          if (!e.touche && e.t < 34 && seTouchent({ x: e.sens > 0 ? e.x + 20 : e.x - 92, y: e.y, l: e.l + 72, h: e.h }, j)) {
            e.touche = true
            this.blesser(20, e.sens * 2.6)
          }
          if (e.t >= 60) this.passer(e, 'etourdi')
        } else if (e.attaque === 'ruee') {
          const libre = avancer(3.1 * e.sens)
          if (seTouchent({ x: e.x + 8, y: e.y + 20, l: e.l - 16, h: e.h - 20 }, j)) this.blesser(20, e.sens * 2.8)
          if (!libre) this.note('impact', e)
          if (!libre || e.t > 330) this.passer(e, 'etourdi')
        } else if (e.t >= 70) this.passer(e, 'repos')
        return
      case 'etourdi':
        if (e.t >= 210) this.passer(e, 'repos')
    }
  }

  // --- Tirs, barils et explosions ------------------------------------------------------------------

  private majTirs(): void {
    const j = this.joueur
    this.tirs = this.tirs.filter((t) => {
      t.t++
      if (t.t > 1e6) {
        this.note('impact', t)
        return false
      }
      if (t.genre === 'bombe') {
        if (peutAller(t.x + t.vx, t.y, t.l, t.h, this.carte)) t.x = f(t.x + t.vx)
        else t.vx *= -0.4
        if (peutAller(t.x, t.y + t.vy, t.l, t.h, this.carte)) {
          t.y = f(t.y + t.vy)
          t.vy += GRAVITE
        } else {
          t.vy = t.vy > 0.7 ? -t.vy * 0.35 : 0
          t.vx *= t.ami ? 0.99 : 0.8
        }
        const boss = this.boss
        if (t.ami && boss && boss.etat !== 'mort' && boss.etat !== 'dort' && seTouchent(t, boss)) {
          this.note('explosion', t, { n: RAYON_BOMBE })
          this.toucher(boss, 4, 0)
          return false
        }
        if (t.t < ANNONCES.bombe) return true
        this.exploser(t, RAYON_BOMBE, 20)
        return false
      }
      const fin = !peutAller(t.x + t.vx, t.y, t.l, t.h, this.carte)
      t.x = f(t.x + t.vx)
      let touche = false
      if (!t.ami && seTouchent(t, j) && j.invulnerable <= 0) {
        this.blesser({ boulet: 20, perle: 12, pique: 10 }[t.genre], Math.sign(t.vx) * 1.8)
        touche = true
      }
      const baril = this.barils.find((b) => seTouchent(t, b))
      if (baril) {
        this.allumer(baril, Math.sign(t.vx), t.genre === 'boulet' ? 40 : DUREE_MECHE)
        touche = true
      }
      // Un boulet fauche aussi les ennemis qui se trouvent sur sa route
      const cible = (t.ami || t.genre === 'boulet') && t.t > 20 ? this.ennemis.find((e) => e.etat !== 'mort' && e.etat !== 'blesse' && seTouchent(t, e)) : undefined
      if (cible) {
        this.toucher(cible, t.genre === 'boulet' ? 3 : 2, Math.sign(t.vx) * 2)
        touche = true
      }
      if (fin || touche) this.note('impact', t)
      return !fin && !touche && t.t < 700
    })
  }

  private majProjetes(): void {
    // Un corps qui en abat un autre l'envoie voler à son tour : la liste s'allonge pendant le tour
    const encore: Projete[] = []
    const enVol = this.projetes
    this.projetes = []
    for (const p of enVol) {
      p.t++
      const libre = peutAller(p.x + p.vx, p.y, p.l, p.h, this.carte)
      if (libre) p.x = f(p.x + p.vx)
      let pose = false
      if (peutAller(p.x, p.y + p.vy, p.l, p.h, this.carte)) {
        p.y = f(p.y + p.vy)
        p.vy = f(p.vy + GRAVITE)
      } else if (p.vy > 0) pose = true
      else p.vy = 0
      for (const e of this.ennemis) {
        if (e.etat === 'mort' || p.frappes.includes(e.id) || !seTouchent(p, e)) continue
        p.frappes.push(e.id)
        this.toucher(e, DEGATS_PROJETE, Math.sign(p.vx) * RECUL_PROJETE)
      }
      for (const b of this.barils) {
        if (p.frappes.includes(b.id) || !seTouchent(p, b)) continue
        p.frappes.push(b.id)
        this.allumer(b, Math.sign(p.vx) * 1.9)
      }
      if (libre && !pose) {
        encore.push(p)
        continue
      }
      if (!libre) this.note('impact', p)
      this.note('retombe', p, { id: p.id, espece: p.espece, n: libre ? Math.sign(p.vx) : 0 })
    }
    this.projetes.push(...encore)
  }

  private allumer(b: Baril, vx: number, meche = DUREE_MECHE): void {
    b.vx = vx
    if (b.meche < 0) this.note('meche', b, { id: b.id })
    b.meche = b.meche < 0 ? meche : Math.min(b.meche, meche)
  }

  private majBarils(): void {
    for (const b of [...this.barils]) {
      const chute = { ...b, enLAir: b.vy !== 0 || !auSol(b, this.carte) }
      if (this.tomber(chute)) {
        b.y = chute.y
        b.vy = chute.vy
      }
      const vx = b.vx + this.gite * 1.1
      if (Math.abs(vx) > 0.04) {
        if (peutAller(b.x + vx, b.y, b.l, b.h, this.carte)) b.x = f(b.x + vx)
        else b.vx = 0
        b.vx *= 0.985
      }
      if (b.meche > 0 && --b.meche === 0) {
        this.barils = this.barils.filter((k) => k !== b)
        this.exploser(b, RAYON_BARIL, 25)
      }
    }
  }

  private exploser(b: Boite, rayon: number, degats: number): void {
    const [x, y] = [milieu(b), b.y + b.h / 2]
    // Un plancher arrête le souffle ; le boss craint les barils, pas ses propres bombes
    const dedans = (k: Boite) => etageDe(k) === etageDe(b) && Math.hypot(milieu(k) - x, k.y + k.h / 2 - y) < rayon + k.l / 2
    this.note('explosion', b, { n: rayon })
    for (const e of this.ennemis) if (e.etat !== 'mort' && dedans(e) && !(e.espece === 'boss' && rayon === RAYON_BOMBE)) this.toucher(e, 4, Math.sign(milieu(e) - x) * 3)
    for (const k of this.barils) if (dedans(k)) this.allumer(k, Math.sign(milieu(k) - x) * 1.2, 36)
    if (dedans(this.joueur)) this.blesser(degats, Math.sign(milieu(this.joueur) - x) * 3 || 3)
  }

  // --- Butin et fanaux -------------------------------------------------------------------------------

  private majButin(): void {
    const j = this.joueur
    this.pieces = this.pieces.filter((p) => {
      p.t++
      if (p.libre) {
        if (peutAller(p.x + p.vx, p.y, p.l, p.h, this.carte)) p.x = f(p.x + p.vx)
        else p.vx = -p.vx
        if (peutAller(p.x, p.y + p.vy, p.l, p.h, this.carte)) {
          p.y = f(p.y + p.vy)
          p.vy += GRAVITE
        } else {
          p.vy = p.vy > 0.6 ? -p.vy * 0.4 : 0
          p.vx *= 0.7
        }
      }
      if ((p.libre && p.t < 70) || !seTouchent(p, j)) return true
      this.butin++
      j.score += POINTS_PIECE
      this.note('piece', p)
      return false
    })
    for (const p of this.potions) {
      if (p.pris || j.vie >= VIE_MAX || !seTouchent(p, j)) continue
      p.pris = true
      j.vie = Math.min(VIE_MAX, j.vie + SOIN)
      this.note('potion', p, { n: SOIN })
    }
    for (const k of this.fanaux) {
      if (k.allume || !seTouchent(k, j) || j.enLAir) continue
      k.allume = true
      this.reprisePoint = { x: milieu(k) - j.l / 2, y: k.y + k.h - j.h }
      this.note('fanal', k)
    }
  }

  // --- Équipage et portes ------------------------------------------------------------------------------

  private majMembre(m: Membre): void {
    // Sous l'eau, il nage jusqu'au pont du dessus : personne ne peut être perdu
    if (m.y + 6 > this.eau && m.y > 4 * CASE) {
      const e = etageDe(m) - 1
      const sol = e * 4 + 4
      const l = this.carte[0]!.length
      const c0 = Math.floor(milieu(m) / CASE)
      for (let i = 0; i < l; i++) {
        const c = [c0 + i, c0 - i].find((k) => k > 1 && k < l - 2 && [0, 1].every((v) => this.carte[sol]![k + v] !== VIDE && this.carte[sol - 1]![k + v] === VIDE))
        if (c === undefined) continue
        this.note('remontee', m)
        m.x = c * CASE
        m.y = (sol - 1) * CASE
        m.vy = 0
        this.note('remontee', m)
        return
      }
    }
    if (!this.tomber(m)) this.patrouiller(m, VITESSE_EQUIPAGE)
  }

  /** Un crabe qui a passé 200 mises à jour devant une porte la reprend. */
  private majPortes(): void {
    for (const p of this.portes) {
      for (const c of this.ennemis) {
        if (c.espece === 'crabe' && c.porte >= 0 && c.etat !== 'mort' && seTouchent(p, c) && ++c.passage === PASSAGE_PORTE) this.note('rentre', c, { id: c.id })
      }
    }
  }
}
