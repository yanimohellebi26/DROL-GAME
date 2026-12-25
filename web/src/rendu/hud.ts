// Interface de la partie, sur sa propre toile : vie, canot de l'équipage, score, butin, chef, gîte.
import { CASE, type Boite } from '../sim/collisions'
import { DELAI_SERIE, FICHES, MULTIPLE_MAX, VIE_MAX, type Genre, type Monde } from '../sim/monde'
import { ART } from './acteurs'
import { ecrire, poser, texte, toile, type Ctx } from './atlas'
import { COULEUR } from './navire'

export interface Vol {
  genre: Genre
  x: number
  y: number
  siege: number
  t: number
}
export const DUREE_VOL = 780

export interface Vue {
  g: Ctx
  L: number
  H: number
  /** Pixels de l'interface par pixel du monde. */
  f: number
  /** Place prise par le bouton de pause, à droite. */
  bord: number
  /** Hauteur prise en bas par les boutons tactiles ou une consigne. */
  bas: number
}

export class Hud {
  passagers: { genre: Genre; t: number }[] = []
  vols: Vol[] = []
  private affiche: number
  private eclairVie = 0
  private vieVue = VIE_MAX
  private chefVu = FICHES.boss.pv
  private pieceVue = 0
  private hautCanot = 26
  private t = 0
  /** Haut du personnage le plus haut (capitaine, chef), en pixels d'interface. */
  private sommet = Infinity
  private voileCanot = 1
  private voileVie = 1
  private serieVue = 0
  private ecart: { texte: string; couleur: string; t: number } | null = null
  /** Temps depuis lequel aucun matelot n'est à l'écran. */
  private perdu = 0

  constructor(private readonly monde: Monde, private readonly mots: { reste: string; chef: string }) {
    this.affiche = monde.joueur.score
  }

  blesser(duree: number): void {
    this.eclairVie = duree
  }

  piece(): void {
    this.pieceVue = 220
  }

  serie(): void {
    this.serieVue = 260
  }

  /** Avance ou retard sur le meilleur temps, en secondes. */
  comparer(s: number): void {
    this.ecart = { texte: `${s < 0 ? '-' : '+'}${Math.abs(s).toFixed(1)}`, couleur: s < 0 ? '#9be08a' : '#ff9a80', t: 0 }
  }

  animer(dt: number): void {
    this.t += dt
    this.perdu += dt
    this.serieVue = Math.max(0, this.serieVue - dt)
    if (this.ecart && (this.ecart.t += dt) > 2200) this.ecart = null
    // Sur un écran bas, un personnage peut passer derrière l'interface : elle s'efface pour le laisser voir
    const vers = (v: number, but: number) => v + (but - v) * (1 - Math.exp(-dt / 90))
    this.voileCanot = vers(this.voileCanot, this.sommet < this.hautCanot + 24 ? 0.28 : 1)
    this.voileVie = vers(this.voileVie, this.sommet < 24 ? 0.55 : 1)
    for (const v of this.vols) if ((v.t += dt) >= DUREE_VOL) this.passagers.push({ genre: v.genre, t: 0 })
    this.vols = this.vols.filter((v) => v.t < DUREE_VOL)
    for (const p of this.passagers) p.t += dt
    this.eclairVie = Math.max(0, this.eclairVie - dt)
    this.pieceVue = Math.max(0, this.pieceVue - dt)
    this.affiche = Math.min(this.monde.joueur.score, this.affiche + dt * 0.05)
    this.vieVue = Math.max(this.monde.joueur.vie, this.vieVue - dt * 0.03)
    if (this.monde.boss) this.chefVu = Math.max(this.monde.boss.pv, this.chefVu - dt * 0.008)
  }

  dessiner(v: Vue, cx: number, cy: number, sommet: number): void {
    const { g } = v
    g.clearRect(0, 0, v.L, v.H)
    this.sommet = sommet
    g.globalAlpha = this.voileVie
    this.vie(g)
    g.globalAlpha = 1
    this.canot(g, v.L, cx, cy, v.f, v.bord)
    this.score(g, v.L - v.bord)
    this.multiple(g, v.L - v.bord)
    this.chef(v)
    this.gite(v)
    this.boussole(v, cx, cy)
  }

  private vie(g: Ctx): void {
    const x = 6
    const y = 2
    for (const [i, dx] of [[0, 0], [2, 32], [2, 64], [3, 96]] as const) poser(g, 'vie', i, x + dx, y)
    const long = (n: number) => Math.round((n / VIE_MAX) * 108)
    const plein = long(this.monde.joueur.vie)
    g.fillStyle = '#4d2230'
    g.fillRect(x + 16, y + 13, 108, 4)
    g.fillStyle = '#ffd98a'
    g.fillRect(x + 16, y + 13, long(this.vieVue), 4)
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
    const n = `${this.monde.butin}`
    const xn = droite - n.length * 11
    ecrire(g, n, xn, 33)
    poser(g, 'piece', this.pieceVue ? this.t / 60 : 0, xn - 18, 30 - (this.pieceVue > 110 ? 2 : 0))
  }

  /** Série en cours : le multiplicateur, et le temps qui reste pour la prolonger. */
  private multiple(g: Ctx, droite: number): void {
    const { serie, resteSerie } = this.monde
    if (serie < 2 || !resteSerie) return
    const n = `X${Math.min(serie, MULTIPLE_MAX)}`
    const y = (this.hautCanot > 30 ? 92 : 54) - (this.serieVue > 130 ? 3 : 0)
    ecrire(g, n, droite - 44, y, 2)
    g.fillStyle = COULEUR.trait
    g.fillRect(droite - 45, y + 25, 46, 5)
    g.fillStyle = COULEUR.lanterne
    g.fillRect(droite - 44, y + 26, Math.round((resteSerie / DELAI_SERIE) * 44), 3)
  }

  /** Aucun matelot à l'écran : un médaillon au bord montre où est le plus proche, puis le chef. */
  private boussole(v: Vue, cx: number, cy: number): void {
    const m = this.monde
    const [haut, bas] = [this.hautCanot + 48, v.H - v.bas - (m.boss && m.boss.etat !== 'dort' ? 58 : 28)]
    const place = (b: Boite): [number, number] => [((b.x + b.l / 2) * ART - cx) * v.f, ((b.y + b.h / 2) * ART - cy) * v.f]
    const buts = m.equipage.filter((k) => !k.sauve).map((k) => ({ b: k as Boite, genre: k.genre as Genre | null }))
    if (!buts.length && m.boss) buts.push({ b: m.boss, genre: null })
    const visible = ({ b }: { b: Boite }) => {
      const [x, y] = place(b)
      return x > 8 && x < v.L - 8 && y > 20 && y < v.H - v.bas
    }
    if (!buts.length || m.issue !== 'enCours' || buts.some(visible)) this.perdu = 0
    if (this.perdu < 900) return
    const etage = (b: Boite) => Math.floor((b.y + b.h - 2) / CASE / 4)
    const loin = (b: Boite) => Math.abs(b.x - m.joueur.x) + Math.abs(etage(b) - etage(m.joueur)) * 14 * CASE
    const { b, genre } = buts.reduce((p, q) => (loin(q.b) < loin(p.b) ? q : p))
    const [bx, by] = place(b)
    const x = Math.round(Math.max(24, Math.min(v.L - 24, bx)))
    const y = Math.round(Math.max(haut, Math.min(bas, by)))
    // La flèche sort du côté où il faut aller
    const [dx, dy] = [bx < x ? -1 : bx > x ? 1 : 0, by < y ? -1 : by > y ? 1 : 0]
    const lateral = Math.abs(bx - x) >= Math.abs(by - y)
    const [ux, uy] = lateral ? [dx, 0] : [0, dy]
    const pousse = Math.floor(this.t / 260) % 2
    g0(v.g, Math.min(1, (this.perdu - 900) / 250), (g) => {
      for (const [r, c] of [[13, COULEUR.trait], [12, COULEUR.or], [10, '#1b2a36']] as const) {
        g.fillStyle = c
        for (let j = -r; j <= r; j++) {
          const l = Math.round(Math.sqrt(r * r - j * j))
          g.fillRect(x - l, y + j, l * 2, 1)
        }
      }
      for (const [c, d] of [[COULEUR.trait, 1], [COULEUR.lanterne, 0]] as const) {
        g.fillStyle = c
        for (let k = 0; k < 6; k++) {
          const e = 15 + k + pousse
          const l = 5 - k + d
          if (ux) g.fillRect(x + ux * e - (ux < 0 ? 1 : 0) - d, y - l, 1 + d * 2, l * 2 + 1)
          else g.fillRect(x - l, y + uy * e - (uy < 0 ? 1 : 0) - d, l * 2 + 1, 1 + d * 2)
        }
      }
      g.beginPath()
      g.rect(x - 10, y - 10, 20, 19)
      g.clip()
      if (genre) this.passager(g, genre, x, y + 13, 0)
      else poser(g, 'chef_repos', 0, x - 36, y - 16)
    })
  }

  /** Barre du chef : elle n'apparaît qu'une fois le duel engagé. */
  private chef(v: Vue): void {
    const b = this.monde.boss
    if (!b || b.etat === 'dort') return
    const { g } = v
    const l = Math.min(260, v.L - 40)
    const x = Math.round((v.L - l) / 2)
    const y = v.H - 24 - v.bas
    texte(g, this.mots.chef, x + Math.round((l - this.mots.chef.length * 6) / 2), y - 11, COULEUR.ecume, 1)
    g.fillStyle = COULEUR.trait
    g.fillRect(x - 3, y - 2, l + 6, 12)
    g.fillRect(x - 2, y - 3, l + 4, 14)
    g.fillStyle = COULEUR.or
    g.fillRect(x - 2, y - 2, l + 4, 12)
    g.fillStyle = '#4d2230'
    g.fillRect(x, y, l, 8)
    const long = (n: number) => Math.round((Math.max(0, n) / FICHES.boss.pv) * l)
    g.fillStyle = '#ffd98a'
    g.fillRect(x, y, long(this.chefVu), 8)
    g.fillStyle = '#e5484a'
    g.fillRect(x, y, long(b.pv), 8)
    g.fillStyle = '#ff9a80'
    g.fillRect(x, y, long(b.pv), 2)
    // À la moitié, il change de méthode
    g.fillStyle = COULEUR.trait
    g.fillRect(x + Math.round(l / 2), y, 1, 8)
  }

  /** Flèches qui annoncent le côté où le navire va pencher, puis qui défilent pendant qu'il penche. */
  private gite(v: Vue): void {
    const s = this.monde.giteAnnoncee || this.monde.gite
    if (!s) return
    const { g } = v
    const annonce = this.monde.giteAnnoncee !== 0
    if (annonce && Math.floor(this.t / 150) % 2) return
    const y = v.L < 330 ? 96 : 68
    const defile = annonce ? 0 : Math.floor(this.t / 70) % 14
    for (let i = -1; i <= 1; i++) {
      const cx = Math.round(v.L / 2 + s * (i * 14 + defile - 7))
      for (const [c, d] of [[COULEUR.trait, 1], [annonce ? COULEUR.lanterne : COULEUR.ecume, 0]] as const) {
        g.fillStyle = c
        for (let k = 0; k < 7; k++) g.fillRect(cx + s * (k - 3) - d, y + k - d, 3 + d * 2, 1 + d * 2)
        for (let k = 0; k < 7; k++) g.fillRect(cx + s * (k - 3) - d, y + 12 - k - d, 3 + d * 2, 1 + d * 2)
      }
    }
  }

  /** Le canot pend à ses palans, en haut de l'écran : une place de 21 px par membre d'équipage. */
  private canot(g: Ctx, L: number, cx: number, cy: number, f: number, bord: number): void {
    const total = this.monde.equipage.length
    const large = total * 21 + 34
    const x = Math.round((L - large) / 2)
    // Sur un écran étroit, il passe sous la barre de vie et le score
    this.hautCanot = L < large + 260 ? 56 : 26
    const y = this.hautCanot + Math.round(Math.sin(this.t / 700))
    const bas = y + 20
    const siege = (i: number): [number, number] => [x + 24 + i * 21, y + 6]

    g.globalAlpha = this.voileCanot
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
        g.globalAlpha = 0.3 * this.voileCanot
        this.passager(g, genre, sx, sy, 0)
        g.globalAlpha = this.voileCanot
      }
    }
    // Coque élargie : les deux bouts du sprite, et son milieu répété
    const [c, k] = toileCanot(large)
    if (!c.dataset.pret) {
      c.dataset.pret = '1'
      poser(k, 'coque', 0, 0, 0)
      const [m, mk] = toile(24, 26)
      poser(mk, 'coque', 0, -28, 0)
      const [bout, bk] = toile(40, 26)
      poser(bk, 'coque', 0, -40, 0)
      k.clearRect(40, 0, large, 26)
      for (let i = 40; i < large - 40; i += 24) k.drawImage(m, i, 0)
      k.clearRect(large - 40, 0, 40, 26)
      k.drawImage(bout, large - 40, 0)
    }
    for (const bout of [x + 8, x + large - 14]) {
      g.fillStyle = COULEUR.trait
      g.fillRect(bout - 1, 0, 4, y + 8)
      g.fillStyle = COULEUR.voileOmbre
      for (let i = 0; i < y + 8; i += 3) g.fillRect(bout, i, 2, 2)
    }
    g.drawImage(c, x, y)
    const reste = this.monde.aSauver
    if (reste > 0) {
      const nombre = 5 + String(reste).length * 11
      // Le butin occupe la même ligne, à droite : le mot s'efface avant de le toucher
      const libre = this.hautCanot > 30 ? L - 4 : L - bord - String(this.monde.butin).length * 11 - 22
      if (x + large + nombre < libre) {
        ecrire(g, String(reste), x + large + 5, bas - 18)
        if (x + large + nombre + this.mots.reste.length * 6 + 4 < libre && L > 330) texte(g, this.mots.reste, x + large + 7 + String(reste).length * 11, bas - 14, COULEUR.ecume, 1)
      }
    }
    g.globalAlpha = 1

    if (this.ecart) {
      const { texte: mot, couleur, t } = this.ecart
      texte(g, mot, x + large / 2 - mot.length * 6, y + 30 - Math.round(Math.min(1, t / 120) * 2), couleur, 2)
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

/** Dessine avec une opacité, sans toucher au reste du pinceau. */
function g0(g: Ctx, alpha: number, dessin: (g: Ctx) => void): void {
  g.save()
  g.globalAlpha = alpha
  dessin(g)
  g.restore()
}

/** Iris : tout est noir sauf un disque de rayon r autour de (x, y), en gros pixels. */
export function iris(g: Ctx, L: number, H: number, x: number, y: number, r: number): void {
  const p = 4
  g.fillStyle = '#140f16'
  for (let j = 0; j < H; j += p) {
    const d = j + p / 2 - y
    const l = Math.abs(d) < r ? Math.sqrt(r * r - d * d) : 0
    if (!l) {
      g.fillRect(0, j, L, p)
      continue
    }
    const [g1, d1] = [Math.round((x - l) / p) * p, Math.round((x + l) / p) * p]
    if (g1 > 0) g.fillRect(0, j, g1, p)
    if (d1 < L) g.fillRect(d1, j, L - d1, p)
  }
}

const canots = new Map<number, [HTMLCanvasElement, Ctx]>()
function toileCanot(l: number): [HTMLCanvasElement, Ctx] {
  let c = canots.get(l)
  if (!c) canots.set(l, (c = toile(l, 26)))
  return c
}
