// Une partie à l'écran : caméra, acteurs, effets et HUD. La scène lit le monde, elle ne le modifie pas.
import { CASE, VIDE, type Boite, type Niveau } from '../sim/collisions'
import { MAJ_PAR_IMAGE, MAJ_PAR_SECONDE, VIE_MAX, type Evenement, type Genre, type Monde } from '../sim/monde'
import { ecrire, poser, T, texte, toile, type Ctx, type Nom } from './atlas'
import { houle, peindreCiel, peindreFlots, peindreMer, type Ambiance } from './ciel'
import { COULEUR, EAU_CALE, FLOTTAISON, MARGE, peindreNavire, type Navire } from './navire'

export const ART = T / CASE
/** Une porte s'ouvre et prévient une seconde avant de laisser sortir un crabe. */
export const ANNONCE = MAJ_PAR_SECONDE

export interface Options {
  secousses: boolean
  calme: boolean // mouvement réduit demandé par le système
  reste: string // « reste » ou « left », sous le canot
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
interface Corps {
  x: number
  y: number
  sol: number
  vx: number
  vy: number
  t: number
  miroir: boolean
}
interface Vol {
  genre: Genre
  x: number
  y: number
  siege: number
  t: number
}
interface Bulle {
  texte: string
  x: number
  y: number
  t: number
  couleur: string
}

const DUREE_VOL = 780
/** Mer visible au-delà de la coque, avance de la caméra, hauteur du pont dans l'image. */
export const BORD = 40
export const AVANCE = 58
export const REPOS = 0.66
const pieds = (b: Boite): [number, number] => [(b.x + b.l / 2) * ART, (b.y + b.h) * ART]
const sens = (n: number) => n < 0

export class Scene {
  readonly navire: Navire
  readonly ambiance: Ambiance
  camera = { x: 0, y: 0 }
  /** Temps d'arrêt sur image restant, en millisecondes. */
  arret = 0
  passagers: { genre: Genre; t: number }[] = []

  private t = 0
  private avant = new Map<number, [number, number]>()
  private effets: Effet[] = []
  private eclats: Eclat[] = []
  private corps: Corps[] = []
  private vols: Vol[] = []
  private bulles: Bulle[] = []
  private secousse = 0
  private coup = 0
  private recul = 0
  private atterri = 0
  private variante = 0
  private enLAir = false
  private chute = 0
  private pas = 0
  private affiche = 0
  private eclairVie = 0
  private cadre = { L: 0, H: 0 }
  /** Abscisse du capitaine à l'écran, en pixels d'art. */
  vu = 0
  private premier = true
  private avance = 0
  private pont = 4

  constructor(readonly monde: Monde, niveau: Niveau, readonly numero: number, readonly options: Options) {
    this.navire = peindreNavire(niveau, numero)
    this.ambiance = numero === 2 ? 2 : 1
    this.affiche = monde.joueur.score
    this.memoriser()
  }

  /** À appeler avant chaque mise à jour du monde, pour l'interpolation. */
  memoriser(): void {
    const j = this.monde.joueur
    this.avant.clear()
    this.avant.set(-1, [j.x, j.y])
    for (const c of this.monde.crabes) this.avant.set(c.id, [c.x, c.y])
    for (const m of this.monde.equipage) this.avant.set(m.id, [m.x, m.y])
    if (j.enLAir && j.vy > 0) this.chute = j.vy
  }

  private lisse(id: number, b: Boite, a: number): Boite {
    const p = this.avant.get(id)
    return p ? { x: p[0] + (b.x - p[0]) * a, y: p[1] + (b.y - p[1]) * a, l: b.l, h: b.h } : b
  }

  // --- Ce que les événements provoquent -----------------------------------------------------

  recevoir(e: Evenement): void {
    const x = e.x * ART
    const y = e.y * ART
    const j = this.monde.joueur
    switch (e.type) {
      case 'saut':
        this.effet('pous_saut', x, y, 330)
        break
      case 'atterrissage':
        this.effet(this.dansLEau(y) ? 'eclat_eau' : 'pous_sol', x, y, 330)
        this.atterri = 130
        if (this.chute > 3.9) {
          // Chute d'un étage entier
          this.secouer(3)
          this.semer(x, y, 9, ['#b0735a', '#7d4f45', '#e3b562'], 0.9)
        }
        this.chute = 0
        break
      case 'attaque':
        this.enLAir = j.enLAir
        this.variante = (this.variante + 1) % 3
        break
      case 'crabeVaincu': {
        const s = x >= (j.x + j.l / 2) * ART ? 1 : -1
        this.corps.push({ x, y, sol: y, vx: s * 0.11, vy: -0.17, t: 0, miroir: s > 0 })
        this.semer(x, y - 10, 14, ['#e8704a', '#f2b45a', '#eaf2e3', '#c64c3f'], 1.2)
        this.bulles.push({ texte: '+10', x, y: y - 26, t: 0, couleur: COULEUR.lanterne })
        this.arret = 75
        this.secouer(2)
        break
      }
      case 'blesse': {
        this.coup = 420
        this.recul = 1
        this.eclairVie = 500
        this.semer(x, y - 14, 10, ['#d94b4b', '#f6d3b0', '#8c2f3f'], 1)
        this.arret = 95
        this.secouer(4)
        break
      }
      case 'mort':
        this.eclairVie = 900
        this.semer(x, y - 14, 18, ['#d94b4b', '#f6d3b0', '#8c2f3f'], 1.3)
        this.arret = 180
        this.secouer(6)
        break
      case 'apparition':
        this.effet('pous_sol', x, y, 330)
        break
      case 'crabeRentre':
        this.effet('pous_saut', x, y, 330)
        break
      case 'sauvetage':
        this.vols.push({ genre: e.genre, x, y, siege: this.passagers.length + this.vols.length, t: 0 })
        this.semer(x, y - 12, 12, ['#eaf2e3', '#f2b45a', '#fff0c4'], 1)
        this.bulles.push({ texte: '+15', x, y: y - 30, t: 0, couleur: COULEUR.ecume })
        break
    }
  }

  private dansLEau(y: number): boolean {
    return y > EAU_CALE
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
    const vif = <X extends { t: number }>(l: X[], duree: (x: X) => number) => l.filter((x) => (x.t += dt) < duree(x))
    this.effets = vif(this.effets, (e) => e.duree)
    this.bulles = vif(this.bulles, () => 800)
    this.eclats = vif(this.eclats, (e) => e.duree)
    this.corps = vif(this.corps, () => 1150)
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
    for (const v of this.vols) if ((v.t += dt) >= DUREE_VOL) this.passagers.push({ genre: v.genre, t: 0 })
    this.vols = this.vols.filter((v) => v.t < DUREE_VOL)
    for (const p of this.passagers) p.t += dt
    this.secousse = Math.max(0, this.secousse - dt * 0.016)
    this.coup = Math.max(0, this.coup - dt)
    this.recul = Math.max(0, this.recul - dt / 260)
    this.atterri = Math.max(0, this.atterri - dt)
    this.eclairVie = Math.max(0, this.eclairVie - dt)
    this.affiche = Math.min(this.monde.joueur.score, this.affiche + dt * 0.03)

    const j = this.monde.joueur
    if (j.etat === 'course' && this.monde.issue === 'enCours') {
      this.pas += dt
      if (this.pas > 260) {
        this.pas = 0
        const [x, y] = pieds(j)
        if (this.dansLEau(y)) this.effet('eclat_eau', x - j.sens * 6, EAU_CALE + 5, 260)
        else this.effet('pous_course', x - j.sens * 8, y, 300, j.sens < 0)
      }
    }
  }

  // --- Dessin --------------------------------------------------------------------------------

  /** Centre visé par la caméra, borné pour garder du navire à l'écran. */
  private viser(b: Boite, L: number, H: number): [number, number] {
    const [px, py] = pieds(b)
    const j = this.monde.joueur
    const cx = Math.max(-BORD, Math.min(this.navire.largeur + BORD - L, px + this.avance - L / 2))
    // Le pont où l'on se posera donne la hauteur : la caméra y descend pendant la chute, pas après
    const carte = this.monde.carte
    const c = Math.floor((b.x + b.l / 2) / CASE)
    let sol = Math.floor((b.y + b.h - 2) / CASE) + 1
    while (sol < 16 && carte[sol]![c] === VIDE) sol++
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

  /** `hud` a sa propre échelle : `f` pixels de l'interface par pixel du monde. */
  dessiner(g: Ctx, L: number, H: number, a: number, hud: { g: Ctx; L: number; H: number; f: number; bord: number }): void {
    const s = Math.ceil(this.secousse)
    // Arrondir la caméra par rapport au capitaine : il ne tremble pas d'un pixel à l'écran
    const px = pieds(this.lisse(-1, this.monde.joueur, a))[0]
    this.vu = Math.round(px - this.camera.x)
    const cx = Math.round(px) - this.vu + (s ? Math.round((Math.random() * 2 - 1) * s) : 0)
    const cy = Math.round(this.camera.y) + (s ? Math.round((Math.random() * 2 - 1) * s) : 0)
    peindreCiel(g, L, H, cx, cy, this.t, this.ambiance)
    peindreMer(g, L, H, cx, cy, this.t, this.ambiance)

    // Les hublots donnent sur la mer : on les peint par-dessus le navire
    const n = this.navire
    const sx = Math.max(0, cx + MARGE.gauche)
    const sy = Math.max(0, cy + MARGE.haut)
    const l = Math.min(n.toile.width - sx, L)
    const h = Math.min(n.toile.height - sy, H)
    if (l > 0 && h > 0) g.drawImage(n.toile, sx, sy, l, h, sx - cx - MARGE.gauche, sy - cy - MARGE.haut, l, h)

    g.save()
    g.translate(-cx, -cy)
    this.decorAnime(g)
    this.portes(g)
    this.equipage(g, a)
    this.crabes(g, a)
    this.capitaine(g, a)
    this.particules(g)
    this.eauDeCale(g, cx, L)
    this.alertes(g)
    for (const b of this.bulles) {
      const k = b.t / 800
      texte(g, b.texte, b.x - 9, b.y - Math.round((1 - (1 - k) ** 3) * 16), b.couleur, 1)
    }
    g.restore()
    peindreFlots(g, L, H, cx, cy, this.t, this.ambiance, FLOTTAISON, [0, n.largeur], n.hauteur)
    // Avant-plan, plus proche que les acteurs : il défile plus vite
    for (const p of n.pendus) {
      const x = Math.round((p.x - cx - L / 2) * 1.25 + L / 2) - 20
      if (x > -40 && x < L) g.drawImage(p.img, x, p.y - cy)
    }

    hud.g.clearRect(0, 0, hud.L, hud.H)
    this.vie(hud.g)
    this.canot(hud.g, hud.L, cx, cy, hud.f)
    this.score(hud.g, hud.L - hud.bord)
  }

  private decorAnime(g: Ctx): void {
    const i = Math.floor(this.t / 110)
    g.globalAlpha = 0.5
    for (const h of this.navire.hublots) poser(g, 'fenetre', i, h.x, h.y)
    g.globalAlpha = 1
    for (const b of this.navire.bougies) {
      poser(g, 'bougie', i + (b.x % 5), b.x - 16, b.y - 26)
    }
    for (const x of this.navire.drapeaux) poser(g, 'drapeau', i, x, 4 * T - 93)
  }

  private portes(g: Ctx): void {
    const v = this.monde.avantVague
    const depuis = 10 * MAJ_PAR_SECONDE - v
    for (const p of this.monde.portes) {
      const x = (p.x + 39) * ART - 32
      const bas = Math.floor((p.y + p.h) / CASE) * T - 64
      if (v <= ANNONCE) poser(g, 'porte_ouvre', Math.min(4, Math.floor((ANNONCE - v) / 14)), x, bas)
      else if (this.monde.maj > 400 && depuis < 90) poser(g, 'porte_ouvre', 4, x, bas)
      else if (this.monde.maj > 400 && depuis < 160) poser(g, 'porte_ferme', Math.min(4, Math.floor((depuis - 90) / 14)), x, bas)
      else poser(g, 'porte_ouvre', 0, x, bas)
      if (v <= ANNONCE && v > 0 && Math.floor(v / 40) % 2 === 0) {
        // Deux yeux luisent dans l'embrasure
        g.fillStyle = COULEUR.lanterne
        g.fillRect(Math.round(x) + 28, bas + 46, 2, 2)
        g.fillRect(Math.round(x) + 36, bas + 46, 2, 2)
      }
    }
  }

  private alertes(g: Ctx): void {
    const v = this.monde.avantVague
    if (v > ANNONCE || v <= 0 || this.monde.issue !== 'enCours') return
    const saut = Math.floor(v / 25) % 2
    for (const p of this.monde.portes) {
      const x = Math.round((p.x + 39) * ART) - 6
      const y = Math.floor((p.y + p.h) / CASE) * T - 70 - saut
      g.fillStyle = COULEUR.trait
      g.fillRect(x - 1, y, 15, 15)
      g.fillRect(x, y - 1, 13, 17)
      g.fillRect(x + 5, y + 16, 3, 3)
      g.fillStyle = COULEUR.ecume
      g.fillRect(x, y, 13, 15)
      g.fillStyle = '#c8433f'
      g.fillRect(x + 5, y + 2, 3, 7)
      g.fillRect(x + 5, y + 11, 3, 2)
    }
  }

  private equipage(g: Ctx, a: number): void {
    for (const m of this.monde.equipage) {
      if (m.sauve) continue
      const [x, y] = pieds(this.lisse(m.id, m, a))
      const i = Math.floor(this.t / 90) + m.id * 3
      if (m.genre === 'roi') poser(g, m.enLAir ? 'roi_chute' : 'roi_course', i, x - (m.sens < 0 ? 46 : 32), y - 44, sens(m.sens))
      else poser(g, m.enLAir ? 'gre_chute' : 'gre_course', i, x - 16, y - 31, sens(m.sens))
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

  private crabes(g: Ctx, a: number): void {
    for (const c of this.monde.crabes) {
      if (c.etat === 'mort') continue
      const [x, y] = pieds(this.lisse(c.id, c, a))
      const m = c.sens > 0
      if (c.enLAir) poser(g, 'crabe_chute', 0, x - 37, y - 28, m)
      else if (c.etat === 'attaque') {
        poser(g, 'crabe_attaque', c.image, x - 37, y - 29, m)
        // Il rougit pendant qu'il arme son coup
        if (c.image < 3 && Math.floor(c.tic / 7) % 2) {
          g.globalAlpha = 0.45
          poser(g, 'crabe_attaque', c.image, x - 37, y - 29, m, '#ff5a3c')
          g.globalAlpha = 1
        }
        if (c.image === 3) poser(g, 'fx_crabe', Math.floor((c.tic / MAJ_PAR_IMAGE) * 3), x - 59, y - 24, m)
      } else poser(g, 'crabe_course', this.t / 95 + c.id, x - 37, y - 29, m)
    }
    for (const c of this.corps) {
      if (c.t > 750 && Math.floor(c.t / 70) % 2) continue
      // L'image 0 du pack est un éclair blanc : elle ne sert qu'une fois
      const i = c.vy ? 1 + (Math.floor(c.t / 80) % 3) : 4 + Math.min(3, Math.floor(c.t / 260))
      poser(g, 'crabe_mort', i, c.x - 36, c.y - 31, c.miroir, c.t < 60 ? '#ffffff' : undefined)
    }
  }

  private capitaine(g: Ctx, a: number): void {
    const j = this.monde.joueur
    const [px, py] = pieds(this.lisse(-1, j, a))
    const m = j.sens < 0
    const x = px - 32 - (this.recul > 0 ? j.sens * Math.round(Math.sin(this.recul * Math.PI) * 5) : 0)
    const y = py - 32
    let nom: Nom = 'cap_repos'
    let i = this.t / 110
    if (j.etat === 'mort') {
      nom = 'cap_mort'
      i = j.image
    } else if (j.etat === 'attaque') {
      const k = Math.min(2, Math.floor(((j.image - 1) * MAJ_PAR_IMAGE + j.tic) / (MAJ_PAR_IMAGE * 0.67)))
      const air = this.enLAir
      nom = air ? 'cap_air' : (['cap_att1', 'cap_att2', 'cap_att3'] as const)[this.variante]!
      i = Math.max(0, k)
      const fx: Nom = air ? 'fx_air' : (['fx_att1', 'fx_att2', 'fx_att3'] as const)[this.variante]!
      const [l, dy] = { fx_air: [22, 22], fx_att1: [28, 20], fx_att2: [38, 30], fx_att3: [42, 30] }[fx as 'fx_air']!
      if (k < (air ? 2 : 3)) {
        poser(g, fx, i, m ? px - 12 - l! : px + 12, py - dy!, m)
      }
    } else if (this.coup > 0) {
      nom = 'cap_coup'
      i = (420 - this.coup) / 105
    } else if (j.enLAir) {
      nom = j.vy < 0 ? 'cap_saut' : 'cap_chute'
      i = j.vy < -2.4 ? 0 : j.vy < -1 ? 1 : 2
    } else if (this.atterri > 0) {
      nom = 'cap_sol'
      i = this.atterri > 70 ? 0 : 1
    } else if (j.etat === 'course') {
      nom = 'cap_course'
      i = this.t / 85
    }
    poser(g, nom, i, x, y, m, this.coup > 340 ? '#ffffff' : undefined)
    if (this.coup > 0 && this.coup <= 340 && Math.floor(this.coup / 60) % 2) {
      g.globalAlpha = 0.5
      poser(g, nom, i, x, y, m, '#f0705a')
      g.globalAlpha = 1
    }
  }

  private particules(g: Ctx): void {
    for (const e of this.effets) {
      const n = { pous_saut: 6, pous_sol: 5, pous_course: 5, eclat_eau: 5 }[e.nom as 'pous_sol'] ?? 1
      const [l, h] = e.nom === 'eclat_eau' ? [24, 12] : [52, 20]
      poser(g, e.nom, Math.min(n - 1, Math.floor((e.t / e.duree) * n)), e.x - l! / 2, e.y - h!, e.miroir)
    }
    for (const e of this.eclats) {
      g.fillStyle = e.couleur
      g.fillRect(Math.round(e.x), Math.round(e.y), e.c, e.c)
    }
  }

  /** La cale prend l'eau : une nappe claire monte aux chevilles. */
  private eauDeCale(g: Ctx, cx: number, L: number): void {
    const x0 = Math.max(T, cx - 4)
    const x1 = Math.min(this.navire.largeur - T, cx + L + 4)
    g.fillStyle = '#3f8f9c'
    g.globalAlpha = 0.55
    g.fillRect(x0, EAU_CALE + 2, x1 - x0, 16 * T - EAU_CALE - 2)
    g.globalAlpha = 1
    g.fillStyle = '#a7cdca'
    for (let x = x0 - (x0 % 3); x < x1; x += 3) g.fillRect(x, EAU_CALE + 1 + Math.round(houle(x, this.t * 0.7) / 2), 3, 1)
  }

  // --- HUD : vie, équipage, score ------------------------------------------------------------

  private vie(g: Ctx): void {
    const x = 6
    const y = 2
    for (const [i, dx] of [[0, 0], [2, 32], [2, 64], [3, 96]] as const) poser(g, 'vie', i, x + dx, y)
    const plein = Math.round((this.monde.joueur.vie / VIE_MAX) * 108)
    g.fillStyle = '#4d2230'
    g.fillRect(x + 16, y + 13, 108, 4)
    g.fillStyle = this.eclairVie > 0 && Math.floor(this.eclairVie / 80) % 2 ? '#ffffff' : '#e5484a'
    g.fillRect(x + 16, y + 13, plein, 4)
    g.fillStyle = '#ff9a80'
    g.fillRect(x + 16, y + 13, plein, 1)
  }

  private score(g: Ctx, droite: number): void {
    const s = String(Math.round(this.affiche))
    const k = 2
    const x = droite - s.length * 11 * k
    ecrire(g, s, x, 6, k)
    if (droite > 330) texte(g, 'SCORE', x - 38, 14, COULEUR.ecume, 1)
  }

  /** Le canot pend à ses palans, en haut de l'écran : une place de 21 px par membre d'équipage. */
  private canot(g: Ctx, L: number, cx: number, cy: number, f: number): void {
    const total = this.monde.equipage.length
    const large = total * 21 + 34
    const x = Math.round((L - large) / 2)
    // Sur un écran étroit, il passe sous la barre de vie et le score
    const y = (L < large + 260 ? 56 : 26) + Math.round(Math.sin(this.t / 700))
    const bas = y + 20
    const siege = (i: number): [number, number] => [x + 24 + i * 21, y + 6]

    for (let i = 0; i < total; i++) {
      const [sx, sy] = siege(i)
      const p = this.passagers[i]
      if (p) {
        const saut = p.t < 260 ? Math.round(Math.sin((p.t / 260) * Math.PI) * 5) : Math.floor((this.t + i * 260) / 420) % 3 === 0 ? 1 : 0
        this.passager(g, p.genre, sx, sy - saut, Math.floor(this.t / 120) + i)
      } else {
        const libre = this.monde.equipage.filter((m) => !m.sauve)[i - this.passagers.length - this.vols.length]
        // Place libre : une silhouette cernée de clair
        const genre = libre?.genre ?? 'grenouille'
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1]] as const) this.passager(g, genre, sx + dx, sy + dy, 0, '#8fb0ae')
        this.passager(g, genre, sx, sy, 0, '#1b2a36')
        g.globalAlpha = 0.3
        this.passager(g, genre, sx, sy, 0)
        g.globalAlpha = 1
      }
    }
    // Coque élargie : les deux bouts du sprite, et son milieu répété
    const [c, k] = toileCanot(large)
    if (!c.dataset.pret) {
      c.dataset.pret = '1'
      poser(k, 'coque', 0, 0, 0)
      const [m, mk] = toile(24, 26)
      poser(mk, 'coque', 0, -28, 0)
      const [f, fk] = toile(40, 26)
      poser(fk, 'coque', 0, -40, 0)
      k.clearRect(40, 0, large, 26)
      for (let i = 40; i < large - 40; i += 24) k.drawImage(m, i, 0)
      k.clearRect(large - 40, 0, 40, 26)
      k.drawImage(f, large - 40, 0)
    }
    for (const bout of [x + 8, x + large - 14]) {
      g.fillStyle = COULEUR.trait
      g.fillRect(bout - 1, 0, 4, y + 8)
      g.fillStyle = COULEUR.voileOmbre
      for (let i = 0; i < y + 8; i += 3) g.fillRect(bout, i, 2, 2)
    }
    g.drawImage(c, x, y)
    const reste = this.monde.aSauver
    const mot = this.options.reste.toUpperCase()
    if (reste > 0) {
      ecrire(g, String(reste), x + large + 5, bas - 18)
      if (L > 330) texte(g, mot, x + large + 7 + String(reste).length * 11, bas - 14, COULEUR.ecume, 1)
    }

    for (const v of this.vols) {
      const k2 = v.t / DUREE_VOL
      const e = k2 * k2 * (3 - 2 * k2)
      const [sx, sy] = siege(v.siege)
      const x0 = (v.x - cx) * f
      const y0 = (v.y - cy) * f
      const px = x0 + (sx - x0) * e
      const py = y0 + (sy - y0) * e - Math.sin(k2 * Math.PI) * 46
      this.passager(g, v.genre, px, py, Math.floor(v.t / 60), v.t < 80 ? '#ffffff' : undefined, true)
      if (Math.random() < 0.5) this.eclats.push({ x: px / f + cx, y: py / f + cy - 10, vx: 0, vy: 0, t: 0, duree: 240, couleur: COULEUR.ecume, c: 1 })
    }
  }

  private passager(g: Ctx, genre: Genre, x: number, y: number, i: number, couleur?: string, vol = false): void {
    if (genre === 'roi' && !vol) {
      // Dans le canot, le roi laisse son marteau à fond de cale
      g.save()
      g.beginPath()
      g.rect(Math.round(x) - 10, y - 40, 20, 40)
      g.clip()
      poser(g, 'roi_repos', i, x - 33, y - 38, false, couleur)
      g.restore()
    } else if (genre === 'roi') poser(g, 'roi_saut', i, x - 32, y - 38, false, couleur)
    else poser(g, vol ? 'gre_saut' : 'gre_repos', i, x - 16, y - 26, false, couleur)
  }

}

const canots = new Map<number, [HTMLCanvasElement, Ctx]>()
function toileCanot(l: number): [HTMLCanvasElement, Ctx] {
  let c = canots.get(l)
  if (!c) canots.set(l, (c = toile(l, 26)))
  return c
}
