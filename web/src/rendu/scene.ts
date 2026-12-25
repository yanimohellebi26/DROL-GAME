// Une partie à l'écran : caméra, capitaine, effets. La scène lit le monde, elle ne le modifie pas.
// Les ennemis et les objets sont dans acteurs.ts, l'interface dans hud.ts.
import { CASE, VIDE, type Boite } from '../sim/collisions'
import { ANNONCE_PORTE, ANNONCES, CHARGE, COUPS, DUREE_ESQUIVE, MAJ_PAR_SECONDE, SOUFFLE_MAX, type Evenement, type Monde } from '../sim/monde'
import type { Sillage } from '../sim/defis'
import type { Ambiance, Niveau } from '../sim/niveaux'
import { ART, dessinerBaril, dessinerCorps, dessinerEnnemi, dessinerFanal, dessinerProjete, dessinerTir, DUREE_CORPS, exclamation, type Corps } from './acteurs'
import { poser, T, texte, type Ctx, type Nom } from './atlas'
import { houle, peindreCiel, peindreFlots, peindreMer, peindrePluie } from './ciel'
import { Hud, type Vue } from './hud'
import { COULEUR, EAU_CALE, FLOTTAISON, MARGE, peindreNavire, type Navire } from './navire'

export { ART } from './acteurs'

export interface Options {
  secousses: boolean
  calme: boolean // mouvement réduit demandé par le système
  reste: string // « reste » ou « left », à côté du canot
  chef: string
  fantome: boolean
}

interface Effet {
  nom: Nom
  x: number
  y: number
  t: number
  duree: number
  miroir: boolean
}
interface Eclat {
  x: number
  y: number
  vx: number
  vy: number
  t: number
  duree: number
  couleur: string
  c: number
}
interface Bulle {
  texte: string
  x: number
  y: number
  t: number
  couleur: string
}

/** Mer visible au-delà de la coque, avance de la caméra, hauteur du pont dans l'image. */
export const BORD = 40
export const AVANCE = 58
export const REPOS = 0.66
const pieds = (b: Boite): [number, number] => [(b.x + b.l / 2) * ART, (b.y + b.h) * ART]
const etage = (b: Boite) => Math.floor((b.y + b.h - 2) / CASE / 4)
const BOIS = ['#b0735a', '#7d4f45', '#e3b562']
const SANG = ['#d94b4b', '#f6d3b0', '#8c2f3f']
/** Nombre d'images et taille de chaque effet : [images, largeur, hauteur]. */
const EFFETS: Partial<Record<Nom, [number, number, number]>> = {
  pous_saut: [6, 52, 20], pous_sol: [5, 52, 20], pous_course: [5, 52, 20], eclat_eau: [5, 24, 12],
  explosion: [9, 96, 108], fx_boulet: [7, 54, 60], fx_piece: [3, 16, 16], fx_potion: [4, 16, 39],
}

export class Scene {
  readonly navire: Navire
  readonly ambiance: Ambiance
  readonly hud: Hud
  camera = { x: 0, y: 0 }
  /** Temps d'arrêt sur image restant, en millisecondes. */
  arret = 0
  /** Inclinaison du navire à l'écran, de -1 à 1. */
  penche = 0

  /** Meilleure partie sur ce galion, courue en transparence. */
  sillage: Sillage | null = null

  private t = 0
  private avant = new Map<number, [number, number]>()
  private effets: Effet[] = []
  private eclats: Eclat[] = []
  private corps: Corps[] = []
  private bulles: Bulle[] = []
  private touches = new Map<number, number>()
  private ouverts = new Map<number, number>()
  private traces: { x: number; y: number; m: boolean; t: number }[] = []
  private secousse = 0
  private coup = 0
  private recul = 0
  private atterri = 0
  private pas = 0
  private eclair = 0
  private avantEclair = 5000
  private cadre = { L: 0, H: 0 }
  /** Abscisse du capitaine à l'écran, en pixels d'art. */
  vu = 0
  private premier = true
  private avance = 0
  private pont = 4

  constructor(readonly monde: Monde, readonly niveau: Niveau, readonly numero: number, readonly options: Options) {
    this.navire = peindreNavire(niveau, numero)
    this.ambiance = niveau.ambiance
    this.hud = new Hud(monde, { reste: options.reste.toUpperCase(), chef: options.chef.toUpperCase() })
    this.memoriser()
  }

  /** À appeler avant chaque mise à jour du monde, pour l'interpolation. */
  memoriser(): void {
    const m = this.monde
    this.avant.clear()
    this.avant.set(-1, [m.joueur.x, m.joueur.y])
    for (const l of [m.ennemis, m.equipage, m.tirs, m.projetes, m.barils, m.pieces]) for (const b of l) this.avant.set(b.id, [b.x, b.y])
  }

  private lisse(id: number, b: Boite, a: number): Boite {
    const p = this.avant.get(id)
    return p ? { x: p[0] + (b.x - p[0]) * a, y: p[1] + (b.y - p[1]) * a, l: b.l, h: b.h } : b
  }

  /** Ligne d'eau, en pixels d'art. Seule une vraie cale a les pieds dans l'eau. */
  private get eau(): number {
    const montee = this.monde.eau * ART
    return Math.min(montee, this.niveau.decor[2] === 'cale' ? EAU_CALE : Infinity)
  }

  mouille(y: number): boolean {
    return y > this.eau
  }

  // --- Ce que les événements provoquent -----------------------------------------------------

  recevoir(e: Evenement): void {
    const x = e.x * ART
    const y = e.y * ART
    switch (e.type) {
      case 'saut':
        this.effet('pous_saut', x, y, 330)
        break
      case 'atterrissage':
        this.effet(this.mouille(y) ? 'eclat_eau' : 'pous_sol', x, y, 330)
        this.atterri = 130
        if ((e.n ?? 0) > 3.9) {
          // Chute d'un étage entier
          this.secouer(3)
          this.semer(x, y, 9, BOIS, 0.9)
        }
        break
      case 'esquive':
        this.effet('pous_course', x, y, 300, this.monde.joueur.sens < 0)
        break
      case 'rebond':
        this.effet('pous_saut', x, y, 330)
        this.arret = 60
        break
      case 'chargePrete':
        this.semer(x, y - 16, 10, [COULEUR.flamme, COULEUR.lanterne], 1)
        break
      case 'touche':
        this.touches.set(e.id!, 110)
        this.semer(x, y - 12, 7, ['#eaf2e3', '#f2b45a', '#e8704a'], 0.9)
        this.arret = Math.max(this.arret, (e.n ?? 1) >= 3 ? 95 : 45)
        this.secouer((e.n ?? 1) >= 3 ? 3 : 1)
        break
      case 'pare':
        this.semer(x, y - 6, 12, ['#ffffff', '#f2b45a'], 1.3)
        this.arret = 80
        this.secouer(2)
        break
      case 'vaincu': {
        const s = e.n ?? 1
        if (e.espece !== 'boss' && !e.vole) this.corps.push({ espece: e.espece!, x, y, sol: y, vx: s * 0.11, vy: -0.17, t: 0, miroir: s > 0 })
        const piege = e.espece === 'canon' || e.espece === 'totem'
        this.semer(x, y - 10, piege ? 22 : 14, piege ? [...BOIS, '#6f74a0'] : ['#e8704a', '#f2b45a', '#eaf2e3', '#c64c3f'], 1.2)
        const serie = e.serie ?? 1
        this.bulles.push({ texte: `+${e.points}`, x, y: y - 26, t: 0, couleur: serie > 1 ? COULEUR.flamme : COULEUR.lanterne })
        this.arret = e.espece === 'boss' ? 320 : e.vole ? 100 : 75
        this.secouer(e.espece === 'boss' ? 7 : e.vole ? 4 : 2)
        if (serie > 1) this.hud.serie()
        break
      }
      case 'retombe':
        this.corps.push({ espece: e.espece!, x, y, sol: this.solSous(e.x, e.y), vx: (e.n ?? 0) * 0.07, vy: -0.08, t: 200, miroir: (e.n ?? 0) > 0 })
        this.effet('pous_sol', x, y, 330)
        break
      case 'blesse':
        this.coup = 420
        this.recul = 1
        this.hud.blesser(500)
        this.semer(x, y - 14, 10, SANG, 1)
        this.arret = 95
        this.secouer(4)
        break
      case 'mort':
        this.hud.blesser(900)
        this.semer(x, y - 14, 18, SANG, 1.3)
        this.arret = 180
        this.secouer(6)
        break
      case 'apparition':
        this.effet('pous_sol', x, y, 330)
        break
      case 'rentre':
        this.effet('pous_saut', x, y, 330)
        break
      case 'tir':
        if (e.espece === 'canon') this.secouer(2)
        break
      case 'impact':
        this.semer(x, y - 4, 8, ['#eaf2e3', ...BOIS], 0.8)
        break
      case 'explosion':
        this.effet('explosion', x, y + 8, 620)
        this.semer(x, y - 12, 26, [...BOIS, '#fff0c4', '#e8704a'], 1.8)
        this.arret = 70
        this.secouer(7)
        break
      case 'sauvetage':
        this.hud.vols.push({ genre: e.genre!, x, y, siege: this.hud.passagers.length + this.hud.vols.length, t: 0 })
        this.semer(x, y - 12, 12, ['#eaf2e3', '#f2b45a', '#fff0c4'], 1)
        this.bulles.push({ texte: '+15', x, y: y - 30, t: 0, couleur: COULEUR.ecume })
        this.comparer()
        break
      case 'remontee':
        this.effet('eclat_eau', x, y, 300)
        break
      case 'piece':
        this.effet('fx_piece', x, y + 2, 260)
        this.hud.piece()
        break
      case 'coffre':
        this.ouverts.set(Math.round(e.x), this.t)
        this.semer(x, y - 16, 16, ['#fff0c4', COULEUR.or, '#ffffff'], 1.1)
        this.arret = 60
        break
      case 'potion':
        this.effet('fx_potion', x, y, 420)
        this.bulles.push({ texte: `+${e.n}`, x, y: y - 24, t: 0, couleur: '#ff9a80' })
        break
      case 'fanal':
        this.semer(x + 12, y - 46, 14, [COULEUR.flamme, COULEUR.lanterne], 0.9)
        break
      case 'boss':
        this.secouer(4)
        break
      case 'reprise':
        this.premier = true
        this.coup = this.recul = 0
        this.corps = []
        this.effet('pous_sol', x, y, 330)
        break
    }
  }

  /** Hauteur du plancher sous un point du monde, en pixels d'art. */
  private solSous(x: number, y: number): number {
    const c = Math.floor(x / CASE)
    let s = Math.max(0, Math.floor((y - 2) / CASE))
    while (s < 16 && this.monde.carte[s]?.[c] === VIDE) s++
    return Math.max(s * T, y * ART)
  }

  /** À chaque sauvetage : avance ou retard sur la meilleure partie. */
  private comparer(): void {
    const m = this.monde
    const ecart = this.options.fantome ? this.sillage?.ecart(m.equipage.length - m.aSauver, m.maj) : null
    if (ecart != null) this.hud.comparer(ecart / MAJ_PAR_SECONDE)
  }

  /** Capitaine à l'écran, en pixels d'art : c'est là que l'image s'ouvre et se ferme. */
  get centre(): [number, number] {
    const [x, y] = pieds(this.monde.joueur)
    return [x - this.camera.x, y - 14 - this.camera.y]
  }

  private secouer(n: number): void {
    if (this.options.secousses && !this.options.calme) this.secousse = Math.max(this.secousse, n)
  }

  private effet(nom: Nom, x: number, y: number, duree: number, miroir = false): void {
    this.effets.push({ nom, x, y, t: 0, duree, miroir })
  }

  private semer(x: number, y: number, n: number, couleurs: string[], force: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const v = (0.04 + Math.random() * 0.11) * force
      this.eclats.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.08, t: 0, duree: 260 + Math.random() * 320,
        couleur: couleurs[i % couleurs.length]!, c: Math.random() > 0.55 ? 2 : 1,
      })
    }
  }

  /** Avance tout ce qui n'est pas la simulation. `dt` en millisecondes. */
  animer(dt: number): void {
    this.t += dt
    this.hud.animer(dt)
    const vif = <X extends { t: number }>(l: X[], duree: (x: X) => number) => l.filter((x) => (x.t += dt) < duree(x))
    this.effets = vif(this.effets, (e) => e.duree)
    this.bulles = vif(this.bulles, () => 800)
    this.eclats = vif(this.eclats, (e) => e.duree)
    this.corps = vif(this.corps, () => DUREE_CORPS)
    this.traces = vif(this.traces, () => 190)
    for (const [k, v] of this.touches) {
      if (v <= dt) this.touches.delete(k)
      else this.touches.set(k, v - dt)
    }
    for (const e of this.eclats) {
      e.x += e.vx * dt
      e.y += e.vy * dt
      e.vy += 0.0004 * dt
    }
    for (const c of this.corps) {
      c.x += c.vx * dt
      c.y += c.vy * dt
      c.vy += 0.0006 * dt
      if (c.y > c.sol) {
        c.y = c.sol
        c.vy = c.vy > 0.09 ? -c.vy * 0.45 : 0
        c.vx *= 0.5
      }
      if (c.x < T + 14 || c.x > this.navire.largeur - T - 14) c.vx = 0
    }
    this.secousse = Math.max(0, this.secousse - dt * 0.016)
    this.coup = Math.max(0, this.coup - dt)
    this.recul = Math.max(0, this.recul - dt / 260)
    this.atterri = Math.max(0, this.atterri - dt)
    this.penche += (this.monde.gite - this.penche) * (1 - Math.exp(-dt / 320))
    if (this.ambiance === 5 && !this.options.calme) {
      this.eclair = Math.max(0, this.eclair - dt)
      if ((this.avantEclair -= dt) < 0) {
        this.eclair = 260
        this.avantEclair = 7000 + Math.random() * 6000
      }
    }

    const j = this.monde.joueur
    if (this.monde.issue !== 'enCours') return
    const [x, y] = pieds(j)
    if (j.etat === 'esquive' && (this.traces.length === 0 || this.traces.at(-1)!.t > 38)) this.traces.push({ x, y, m: j.sens < 0, t: 0 })
    if (j.etat === 'course') {
      this.pas += dt
      if (this.pas > 260) {
        this.pas = 0
        if (this.mouille(y)) this.effet('eclat_eau', x - j.sens * 6, Math.min(y, this.eau + 5), 260)
        else this.effet('pous_course', x - j.sens * 8, y, 300, j.sens < 0)
      }
    }
  }

  // --- Caméra ----------------------------------------------------------------------------------

  /** Centre visé par la caméra, borné pour garder du navire à l'écran. */
  private viser(b: Boite, L: number, H: number): [number, number] {
    const [px, py] = pieds(b)
    const j = this.monde.joueur
    const cx = Math.max(-BORD, Math.min(this.navire.largeur + BORD - L, px + this.avance - L / 2))
    // Sur une échelle, la caméra suit le capitaine
    if (j.etat === 'echelle') return [cx, py - H * REPOS + 26]
    // Le pont où l'on se posera donne la hauteur : la caméra y descend pendant la chute, pas après
    const carte = this.monde.carte
    const c = Math.floor((b.x + b.l / 2) / CASE)
    let sol = Math.floor((b.y + b.h - 2) / CASE) + 1
    while (sol < 16 && carte[sol]![c] === VIDE) sol++
    // Une caisse n'est pas un pont : monter dessus ne déplace pas la vue
    sol = Math.min(16, Math.ceil(sol / 4) * 4)
    if (!j.enLAir || sol > this.pont) this.pont = sol
    // Une trappe à moins de cinq cases devant : on montre déjà le pont du dessous
    let trou = false
    for (let i = 0; i < 5 && !trou; i++) trou = this.pont < 16 && carte[this.pont]![c + i * j.sens] === VIDE
    const bas = this.pont * T - H * REPOS
    return [cx, trou && !j.enLAir ? Math.max(bas, Math.min(py - Math.min(62, H * 0.3), (this.pont + 4) * T + 14 - H)) : bas]
  }

  cadrer(L: number, H: number, dt: number, a = 1): void {
    const j = this.monde.joueur
    const but = j.sens * Math.min(AVANCE, L * 0.17)
    if (this.premier) this.avance = but
    this.avance += (but - this.avance) * (1 - Math.exp(-dt / (j.etat === 'course' ? 260 : 700)))
    const [x, y] = this.viser(this.lisse(-1, j, a), L, H)
    this.camera.x = x
    if (this.premier || this.cadre.L !== L || this.cadre.H !== H) {
      this.camera.y = y
      this.cadre = { L, H }
      this.premier = false
    } else this.camera.y += (y - this.camera.y) * (1 - Math.exp(-dt / (j.enLAir ? 150 : 230)))
    // Même en pleine chute, le capitaine reste sous l'interface
    this.camera.y = Math.min(this.camera.y, pieds(this.lisse(-1, j, a))[1] - Math.min(62, H * 0.3))
  }

  // --- Dessin --------------------------------------------------------------------------------

  /** `vue` : la toile de l'interface, qui a sa propre échelle. */
  dessiner(g: Ctx, L: number, H: number, a: number, vue: Vue): void {
    const s = Math.ceil(this.secousse)
    // Arrondir la caméra par rapport au capitaine : il ne tremble pas d'un pixel à l'écran
    const px = pieds(this.lisse(-1, this.monde.joueur, a))[0]
    this.vu = Math.round(px - this.camera.x)
    const cx = Math.round(px) - this.vu + (s ? Math.round((Math.random() * 2 - 1) * s) : 0)
    const cy = Math.round(this.camera.y) + (s ? Math.round((Math.random() * 2 - 1) * s) : 0)
    peindreCiel(g, L, H, cx, cy, this.t, this.ambiance)
    if (this.eclair > 0) {
      g.globalAlpha = this.eclair > 200 ? 0.34 : this.eclair > 150 ? 0.08 : 0.22 * (this.eclair / 150)
      g.fillStyle = '#b9ccd4'
      g.fillRect(0, 0, L, H)
      g.globalAlpha = 1
    }
    peindreMer(g, L, H, cx, cy, this.t, this.ambiance)

    // Les hublots donnent sur la mer : on les peint par-dessus le navire
    const n = this.navire
    const sx = Math.max(0, cx + MARGE.gauche)
    const sy = Math.max(0, cy + MARGE.haut)
    const l = Math.min(n.toile.width - sx, L)
    const h = Math.min(n.toile.height - sy, H)
    if (l > 0 && h > 0) g.drawImage(n.toile, sx, sy, l, h, sx - cx - MARGE.gauche, sy - cy - MARGE.haut, l, h)

    // Tout ce qui sort largement de l'image n'est pas dessiné
    const visible = (x: number) => x > cx - 70 && x < cx + L + 70
    g.save()
    g.translate(-cx, -cy)
    this.decorAnime(g, visible)
    this.portes(g)
    this.objets(g, a, visible)
    this.equipage(g, a)
    for (const e of this.monde.ennemis) {
      const [x, y] = pieds(this.lisse(e.id, e, a))
      if (visible(x)) dessinerEnnemi(g, e, x, y, this.t, this.touches.get(e.id) ?? 0, this.options.calme)
    }
    for (const c of this.corps) dessinerCorps(g, c)
    this.fantome(g, a)
    this.capitaine(g, a)
    for (const p of this.monde.projetes) dessinerProjete(g, p, ...pieds(this.lisse(p.id, p, a)))
    for (const p of this.monde.tirs) {
      const [x, y] = pieds(this.lisse(p.id, p, a))
      dessinerTir(g, p, x, y, this.t)
    }
    this.particules(g)
    this.eauABord(g, cx, L)
    this.alertes(g)
    this.respiration(g, a)
    for (const b of this.bulles) {
      const k = b.t / 800
      texte(g, b.texte, b.x - 9, b.y - Math.round((1 - (1 - k) ** 3) * 16), b.couleur, 1)
    }
    g.restore()
    peindreFlots(g, L, H, cx, cy, this.t, this.ambiance, FLOTTAISON, [0, n.largeur], n.hauteur)
    if (this.ambiance === 5) peindrePluie(g, L, Math.min(H, 4 * T - cy), cx, this.t)
    // Avant-plan, plus proche que les acteurs : il défile plus vite
    for (const p of n.pendus) {
      const x = Math.round((p.x - cx - L / 2) * 1.25 + L / 2) - 20
      if (x > -40 && x < L) g.drawImage(p.img, x, p.y - cy)
    }
    this.menacesHorsChamp(g, cx, cy, L)
    // Le chef dépasse le capitaine d'une tête : c'est lui que l'interface ne doit pas cacher pendant le duel
    const chef = this.monde.boss
    const hauts = [pieds(this.lisse(-1, this.monde.joueur, a))[1] - 29]
    if (chef && chef.etat !== 'dort') hauts.push(pieds(chef)[1] - 68)
    this.hud.dessiner(vue, cx, cy, (Math.min(...hauts) - cy) * vue.f)
  }

  private decorAnime(g: Ctx, visible: (x: number) => boolean): void {
    const i = Math.floor(this.t / 110)
    g.globalAlpha = 0.5
    for (const h of this.navire.hublots) if (visible(h.x)) poser(g, 'fenetre', i, h.x, h.y)
    g.globalAlpha = 1
    for (const f of this.navire.feux) {
      if (!visible(f.x)) continue
      for (const [dx, h, c] of [[0, 10, '#c8553a'], [6, 15, '#e08a45'], [12, 12, '#c8553a'], [17, 8, '#e08a45'], [8, 7, '#ffe2a0']] as const) {
        g.fillStyle = c
        const v = Math.round(Math.sin(this.t / 90 + dx) * 2)
        g.fillRect(f.x + dx, f.y - h - v, 4, h + v)
      }
    }
    // Les lanternes se balancent quand le navire penche
    for (const b of this.navire.bougies) if (visible(b.x)) poser(g, 'bougie', i + (b.x % 5), b.x - 16 + Math.round(this.penche * 4), b.y - 26)
    for (const x of this.navire.drapeaux) poser(g, 'drapeau', i, x, 4 * T - 93)
  }

  private portes(g: Ctx): void {
    const v = this.monde.avantVague
    const depuis = Math.round(this.niveau.vague * MAJ_PAR_SECONDE) - v
    const passee = this.monde.maj > 400
    for (const p of this.monde.portes) {
      const x = (p.x + 39) * ART - 32
      const bas = Math.floor((p.y + p.h) / CASE) * T - 64
      if (v <= ANNONCE_PORTE) poser(g, 'porte_ouvre', Math.min(4, Math.floor((ANNONCE_PORTE - v) / 14)), x, bas)
      else if (passee && depuis < 90) poser(g, 'porte_ouvre', 4, x, bas)
      else if (passee && depuis < 160) poser(g, 'porte_ferme', Math.min(4, Math.floor((depuis - 90) / 14)), x, bas)
      else poser(g, 'porte_ouvre', 0, x, bas)
      if (v <= ANNONCE_PORTE && v > 0 && Math.floor(v / 40) % 2 === 0) {
        // Deux yeux luisent dans l'embrasure
        g.fillStyle = COULEUR.lanterne
        g.fillRect(Math.round(x) + 28, bas + 46, 2, 2)
        g.fillRect(Math.round(x) + 36, bas + 46, 2, 2)
      }
    }
  }

  private alertes(g: Ctx): void {
    const v = this.monde.avantVague
    if (v > ANNONCE_PORTE || v <= 0 || this.monde.issue !== 'enCours') return
    for (const p of this.monde.portes) exclamation(g, (p.x + 39) * ART, Math.floor((p.y + p.h) / CASE) * T - 51, this.t)
  }

  private objets(g: Ctx, a: number, visible: (x: number) => boolean): void {
    const m = this.monde
    for (const f of m.fanaux) {
      const [x, y] = pieds(f)
      if (visible(x)) dessinerFanal(g, x, y, this.t, f.allume)
    }
    for (const c of m.coffres) {
      const [x, y] = pieds(c)
      if (!visible(x)) continue
      const depuis = this.t - (this.ouverts.get(Math.round(c.x + c.l / 2)) ?? 0)
      poser(g, 'tresor', c.ouvert ? Math.min(7, 2 + Math.floor(depuis / 70)) : 0, x - 16, y - 31)
    }
    for (const p of m.potions) {
      const [x, y] = pieds(p)
      if (!p.pris && visible(x)) poser(g, 'potion', this.t / 120, x - 6, y - 19 - Math.round(Math.sin(this.t / 300)))
    }
    for (const p of m.pieces) {
      const [x, y] = pieds(this.lisse(p.id, p, a))
      if (visible(x)) poser(g, 'piece', this.t / 110 + p.id, x - 8, y - 15)
    }
    for (const b of m.barils) {
      const [x, y] = pieds(this.lisse(b.id, b, a))
      if (visible(x)) dessinerBaril(g, b, x, y, this.t)
    }
  }

  private equipage(g: Ctx, a: number): void {
    for (const m of this.monde.equipage) {
      if (m.sauve) continue
      const [x, y] = pieds(this.lisse(m.id, m, a))
      const i = Math.floor(this.t / 90) + m.id * 3
      if (m.genre === 'roi') poser(g, m.enLAir ? 'roi_chute' : 'roi_course', i, x - (m.sens < 0 ? 46 : 32), y - 44, m.sens < 0)
      else poser(g, m.enLAir ? 'gre_chute' : 'gre_course', i, x - 16, y - 31, m.sens < 0)
      // Appel à l'aide, une fois sur deux
      if ((this.t + m.id * 700) % 3200 < 1100) {
        g.fillStyle = COULEUR.ecume
        const h = Math.floor(this.t / 160) % 2
        g.fillRect(Math.round(x) - 1, Math.round(y) - 42 - h, 2, 5)
        g.fillRect(Math.round(x) - 7, Math.round(y) - 39 - h, 2, 3)
        g.fillRect(Math.round(x) + 5, Math.round(y) - 39 - h, 2, 3)
      }
    }
  }

  /** Silhouette claire de la meilleure partie ; elle ne touche à rien. */
  private fantome(g: Ctx, a: number): void {
    if (!this.sillage || !this.options.fantome || this.monde.issue !== 'enCours') return
    const p = this.sillage.a(this.monde.maj + a)
    if (!p || p.etat === 'mort') return
    const [nom, i] = ({
      repos: ['cap_repos', this.t / 110], course: ['cap_course', this.t / 85], saut: ['cap_saut', 1], chute: ['cap_chute', 0],
      attaque: ['cap_att2', 1], esquive: ['cap_sol', 0], echelle: ['cap_saut', 1],
    } as const)[p.etat]
    const [x, y] = [(p.x + 20) * ART, (p.y + 54) * ART]
    g.globalAlpha = 0.45
    poser(g, nom, i, x - 32, y - 32, p.sens < 0, '#9fd8d8')
    g.globalAlpha = 1
  }

  private capitaine(g: Ctx, a: number): void {
    const j = this.monde.joueur
    const [px, py] = pieds(this.lisse(-1, j, a))
    let m = j.sens < 0
    const x = px - 32 - (this.recul > 0 ? j.sens * Math.round(Math.sin(this.recul * Math.PI) * 5) : 0)
    let y = py - 32
    let nom: Nom = 'cap_repos'
    let i = this.t / 110
    if (j.etat === 'mort') {
      nom = 'cap_mort'
      i = Math.min(7, Math.floor(j.t / 25))
    } else if (j.etat === 'esquive') {
      nom = 'cap_sol'
      i = j.t < DUREE_ESQUIVE * 0.75 ? 0 : 1
      for (const s of this.traces) {
        g.globalAlpha = 0.5 * (1 - s.t / 190)
        poser(g, 'cap_sol', 0, s.x - 32, s.y - 32, s.m, COULEUR.ecume)
      }
      g.globalAlpha = 1
    } else if (j.etat === 'echelle') {
      // Vu de dos : une image, retournée à chaque barreau
      nom = 'cap_saut'
      i = 1
      m = Math.floor(j.y / 16) % 2 === 0
    } else if (j.etat === 'attaque') {
      const c = COUPS[j.coup]
      const k = j.t < c.de ? 0 : j.t <= c.a ? 1 : 2
      if (j.coup === 'plongeon') {
        nom = 'cap_plongeon'
        i = k === 0 ? 0 : 1 + (Math.floor(this.t / 60) % 2)
        if (k) poser(g, 'fx_plongeon', 0, px - 14, py - 6, m)
      } else {
        const n = j.coup === 'air' ? 0 : j.coup === 'un' ? 1 : j.coup === 'deux' ? 2 : 3
        nom = (['cap_air', 'cap_att1', 'cap_att2', 'cap_att3'] as const)[n]!
        i = k
        const [fx, l, dy, images] = ([['fx_air', 22, 22, 2], ['fx_att1', 28, 20, 3], ['fx_att2', 38, 30, 3], ['fx_att3', 42, 30, 3]] as const)[n]!
        // La trace de lame vit exactement le temps où le coup touche
        if (k === 1) {
          const f = Math.min(images - 1, Math.floor(((j.t - c.de) / (c.a - c.de)) * images))
          poser(g, fx, f, m ? px - 12 - l : px + 12, py - dy, m, j.coup === 'charge' ? COULEUR.flamme : undefined)
          if (j.coup === 'charge') poser(g, fx, f, m ? px - 30 - l : px + 30, py - dy, m, COULEUR.lanterne)
        }
      }
    } else if (this.coup > 0) {
      nom = 'cap_coup'
      i = (420 - this.coup) / 105
    } else if (j.enLAir) {
      nom = j.vy < 0 ? 'cap_saut' : 'cap_chute'
      i = j.vy < -2.4 ? 0 : j.vy < -1 ? 1 : 2
    } else if (this.atterri > 0 && j.etat !== 'course') {
      nom = 'cap_sol'
      i = this.atterri > 70 ? 0 : 1
    } else if (j.etat === 'course') {
      nom = 'cap_course'
      i = this.t / 85
    }
    y = Math.round(y)
    poser(g, nom, i, x, y, m, this.coup > 340 ? '#ffffff' : undefined)
    if (this.coup > 0 && this.coup <= 340 && Math.floor(this.coup / 60) % 2) {
      g.globalAlpha = 0.5
      poser(g, nom, i, x, y, m, '#f0705a')
      g.globalAlpha = 1
    }
    // Coup chargé : la lame rougeoie, puis scintille quand il est prêt
    if (j.maintien > 40 && j.etat !== 'mort') {
      const pret = j.maintien >= CHARGE
      const k = Math.min(1, j.maintien / CHARGE)
      g.globalAlpha = pret ? 0.3 + 0.25 * (Math.floor(this.t / 70) % 2) : 0.3 * k
      poser(g, nom, i, x, y, m, pret ? COULEUR.flamme : COULEUR.lanterne)
      g.globalAlpha = 1
      g.fillStyle = COULEUR.trait
      g.fillRect(Math.round(px) - 13, Math.round(py) - 40, 26, 5)
      g.fillStyle = pret ? COULEUR.flamme : COULEUR.lanterne
      g.fillRect(Math.round(px) - 12, Math.round(py) - 39, Math.round(24 * k), 3)
    }
  }

  private particules(g: Ctx): void {
    for (const e of this.effets) {
      const [n, l, h] = EFFETS[e.nom]!
      poser(g, e.nom, Math.min(n - 1, Math.floor((e.t / e.duree) * n)), e.x - l / 2, e.y - h, e.miroir)
    }
    for (const e of this.eclats) {
      g.fillStyle = e.couleur
      g.fillRect(Math.round(e.x), Math.round(e.y), e.c, e.c)
    }
  }

  /** Eau à bord : aux chevilles dans une cale, ou qui monte de pont en pont. */
  private eauABord(g: Ctx, cx: number, L: number): void {
    const y = Math.round(this.eau)
    if (y > 16 * T) return
    const x0 = Math.max(T, cx - 4)
    const x1 = Math.min(this.navire.largeur - T, cx + L + 4)
    g.fillStyle = '#2f7683'
    g.globalAlpha = 0.52
    for (let e = 0; e < 4; e++) {
      const [haut, bas] = [Math.max(y + 2, (e * 4 + 1) * T), (e * 4 + 4) * T]
      if (haut < bas) g.fillRect(x0, haut, x1 - x0, bas - haut)
    }
    g.globalAlpha = 1
    if (y % (4 * T) < T) return // la surface est dans l'épaisseur d'un pont
    g.fillStyle = '#a7cdca'
    for (let x = x0 - (x0 % 3); x < x1; x += 3) g.fillRect(x, y + 1 + Math.round(houle(x, this.t * 0.7) / 2), 3, 1)
  }

  /** Bulles d'air au-dessus du capitaine tant qu'il a la tête sous l'eau. */
  private respiration(g: Ctx, a: number): void {
    const j = this.monde.joueur
    if (j.souffle >= SOUFFLE_MAX || j.vie <= 0) return
    const [x, y] = pieds(this.lisse(-1, j, a))
    for (let i = 0; i < 5; i++) {
      const plein = j.souffle > (i * SOUFFLE_MAX) / 5
      const [bx, by] = [Math.round(x) - 19 + i * 8, Math.round(y) - 44]
      g.fillStyle = COULEUR.trait
      g.fillRect(bx, by - 1, 6, 8)
      g.fillRect(bx - 1, by, 8, 6)
      g.fillStyle = plein ? '#bfe3e4' : '#3c4a55'
      g.fillRect(bx, by, 6, 6)
      if (plein) {
        g.fillStyle = '#ffffff'
        g.fillRect(bx + 1, by + 1, 2, 2)
      }
    }
  }

  /** Une attaque se prépare ou un projectile arrive hors de l'image : une flèche le dit au bord. */
  private menacesHorsChamp(g: Ctx, cx: number, cy: number, L: number): void {
    const m = this.monde
    const j = m.joueur
    if (m.issue !== 'enCours' || Math.floor(this.t / 120) % 2) return
    const cotes = new Set<number>()
    const voir = (b: Boite, vers: number) => {
      const x = (b.x + b.l / 2) * ART - cx
      if (etage(b) === etage(j) && (x < 0 || x > L)) if (!vers || Math.sign(vers) === (x < 0 ? 1 : -1)) cotes.add(x < 0 ? -1 : 1)
    }
    for (const e of m.ennemis) if (e.etat === 'annonce' && ANNONCES[e.attaque]) voir(e, 0)
    for (const e of m.ennemis) if (e.etat === 'attaque' && (e.attaque === 'charge' || e.attaque === 'roulade' || e.attaque === 'ruee')) voir(e, e.sens)
    for (const p of m.tirs) if (!p.ami) voir(p, p.vx)
    const y = Math.round(pieds(j)[1] - cy) - 24
    for (const s of cotes) {
      const x = s < 0 ? 8 : L - 9
      for (const [c, d] of [[COULEUR.trait, 1], ['#ff7a55', 0]] as const) {
        g.fillStyle = c
        for (let k = 0; k < 8; k++) g.fillRect(x + s * (3 - k) - d, y - k - d, 2 + 2 * d, 2 * k + 1 + 2 * d)
      }
    }
  }
}
