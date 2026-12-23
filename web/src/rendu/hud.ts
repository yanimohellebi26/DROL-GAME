// Interface de la partie, sur sa propre toile : vie, canot de l'équipage, score, butin, chef, gîte.
import { FICHES, VIE_MAX, type Genre, type Monde } from '../sim/monde'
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
  /** Hauteur réservée en bas aux boutons tactiles. */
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

  constructor(private readonly monde: Monde, private readonly mots: { reste: string; chef: string }) {
    this.affiche = monde.joueur.score
  }

  blesser(duree: number): void {
    this.eclairVie = duree
  }

  piece(): void {
    this.pieceVue = 220
  }

  animer(dt: number): void {
    this.t += dt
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
    this.canot(g, v.L, cx, cy, v.f)
    this.score(g, v.L - v.bord)
    this.chef(v)
    this.gite(v)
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
  private canot(g: Ctx, L: number, cx: number, cy: number, f: number): void {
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
      const large2 = 5 + String(reste).length * 11 + this.mots.reste.length * 6
      if (x + large + large2 < L - 4) {
        ecrire(g, String(reste), x + large + 5, bas - 18)
        if (L > 330) texte(g, this.mots.reste, x + large + 7 + String(reste).length * 11, bas - 14, COULEUR.ecume, 1)
      }
    }
    g.globalAlpha = 1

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

const canots = new Map<number, [HTMLCanvasElement, Ctx]>()
function toileCanot(l: number): [HTMLCanvasElement, Ctx] {
  let c = canots.get(l)
  if (!c) canots.set(l, (c = toile(l, 26)))
  return c
}
