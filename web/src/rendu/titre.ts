// Écran titre : le galion entier, de profil. À l'appel de Jouer, le bordé tombe à l'eau et découvre
// le vrai niveau 1, réduit cinq fois ; la caméra s'en approche par grossissements entiers.
import type { Niveau } from '../sim/collisions'
import { poser, T, toile, type Ctx } from './atlas'
import { houle, peindreCiel, peindreMer } from './ciel'
import { AVANCE, BORD as BORD_VU, REPOS } from './scene'
import { bordages, COULEUR, des, MARGE, peindreNavire, voile } from './navire'

const R = 5 // réduction de la miniature
const L = (50 * T) / R
const H = Math.floor((17 * T) / R)
const EAU = 75 // ligne de flottaison dans le repère de la coque
const BORD = { gauche: 60, droite: 130, haut: 190, bas: 24 }
const PLANCHE = 20
const MATS = [{ x: 56, h: 134, l: 64 }, { x: 156, h: 168, l: 88 }, { x: 252, h: 142, l: 68 }]
export const OUVERTURE = 2300
const APPROCHE = [1100, 1700] as const // la caméra entre dans la coupe, par grossissements entiers

function moyenne(src: HTMLCanvasElement): HTMLCanvasElement {
  const d = src.getContext('2d')!.getImageData(MARGE.gauche, MARGE.haut, L * R, H * R).data
  const [c, g] = toile(L, H)
  const s = g.createImageData(L, H)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < L; x++) {
      const k = [0, 0, 0, 0]
      for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) for (let v = 0; v < 4; v++) k[v]! += d[((y * R + j) * L * R + x * R + i) * 4 + v]!
      const o = (y * L + x) * 4
      for (let v = 0; v < 3; v++) s.data[o + v] = k[v]! / (R * R)
      s.data[o + 3] = k[3]! / (R * R) > 127 ? 255 : 0
    }
  }
  g.putImageData(s, 0, 0)
  return c
}

/** Haut et bas de la muraille à l'abscisse x : châteaux relevés, étrave qui remonte. */
function muraille(x: number): [number, number] {
  const haut = x < 78 ? -24 : x < 85 ? -13 : x > L - 52 ? -12 : 0
  const poupe = x < 0 ? Math.round((x * x) / 30) : 0
  const etrave = x > L - 70 ? Math.round(((x - L + 70) ** 2) / 145) : 0
  return [haut - (x > L ? Math.round((x - L) * 0.22) : 0), Math.max(haut, H + 6 - poupe - etrave)]
}

function flanc(): HTMLCanvasElement {
  const [c, g] = toile(BORD.gauche + L + BORD.droite, BORD.haut + H + BORD.bas)
  g.translate(BORD.gauche, BORD.haut)
  const r = des(5)
  const [b, k] = toile(c.width, 200)
  bordages(k, 0, 0, b.width, 200, COULEUR.goudron, COULEUR.goudronClair, COULEUR.goudronSombre, r)
  k.fillStyle = '#6d463f'
  k.fillRect(0, 30, b.width, 26) // la batterie, en bois plus clair
  for (let y = 30; y < 56; y += 6) {
    k.fillStyle = '#54353a'
    k.fillRect(0, y + 5, b.width, 1)
    k.fillStyle = '#87584b'
    k.fillRect(0, y, b.width, 1)
  }
  for (let x = -34; x < L + 58; x++) {
    const [haut, bas] = muraille(x)
    if (bas - haut < 3) continue
    g.drawImage(b, x + 40, haut + 30, 1, bas - haut, x, haut, 1, bas - haut)
    for (const [y, e] of [[haut, 3], [24, 2], [52, 3]] as const) {
      if (y >= bas - 2) continue
      g.fillStyle = COULEUR.or
      g.fillRect(x, y, 1, e)
      g.fillStyle = '#8d5c3f'
      g.fillRect(x, y + e, 1, 1)
    }
    g.fillStyle = COULEUR.trait
    g.fillRect(x, haut - 1, 1, 1)
    g.fillRect(x, bas - 1, 1, 2)
  }
  for (const x of [-34, 78, L - 52]) {
    const [haut, bas] = muraille(x + 1)
    g.fillStyle = COULEUR.trait
    g.fillRect(x, haut - 1, 1, x < 0 ? bas - haut + 1 : 16)
  }
  // Sabords ouverts, gueules de canon
  for (let x = 28; x < L - 34; x += 30) {
    g.fillStyle = COULEUR.trait
    g.fillRect(x, 40, 16, 15)
    g.fillStyle = '#b0735a'
    g.fillRect(x, 36, 16, 4)
    g.fillStyle = '#1c161b'
    g.fillRect(x + 2, 42, 12, 11)
    g.fillStyle = '#5d6384'
    g.fillRect(x + 4, 45, 9, 6)
    g.fillStyle = '#8f98bd'
    g.fillRect(x + 4, 45, 9, 2)
    g.fillStyle = '#1c161b'
    g.fillRect(x + 11, 46, 2, 4)
  }
  // Hublots des cabines et fenêtres de poupe, éclairés de l'intérieur
  for (let x = 51; x < L - 50; x += 30) {
    g.fillStyle = COULEUR.or
    g.fillRect(x - 3, 60, 7, 7)
    g.fillStyle = COULEUR.lanterne
    g.fillRect(x - 2, 61, 5, 5)
    g.fillStyle = COULEUR.flamme
    g.fillRect(x - 1, 62, 2, 2)
  }
  for (let i = 0; i < 5; i++) {
    const x = -22 + i * 19
    g.fillStyle = COULEUR.trait
    g.fillRect(x - 1, -17, 13, 19)
    g.fillStyle = COULEUR.lanterne
    for (const [a, d] of [[0, 0], [6, 0], [0, 6], [6, 6], [0, 12], [6, 12]] as const) g.fillRect(x + a, -16 + d, 5, 5)
    g.fillStyle = COULEUR.flamme
    g.fillRect(x, -16, 3, 2)
  }
  // Fanal de poupe
  g.fillStyle = COULEUR.trait
  g.fillRect(-36, -48, 9, 13)
  g.fillRect(-33, -36, 3, 10)
  g.fillStyle = COULEUR.lanterne
  g.fillRect(-35, -46, 7, 9)
  g.fillStyle = COULEUR.flamme
  g.fillRect(-33, -44, 3, 5)
  return c
}

function greement(): HTMLCanvasElement {
  const [c, g] = toile(BORD.gauche + L + BORD.droite, BORD.haut + 20)
  g.translate(BORD.gauche, BORD.haut)
  // Beaupré
  for (let i = 0; i < 72; i++) {
    g.fillStyle = COULEUR.trait
    g.fillRect(L + 20 + i, -22 - Math.floor(i * 0.36), 1, 8 - Math.floor(i / 26))
    g.fillStyle = COULEUR.planche
    g.fillRect(L + 20 + i, -21 - Math.floor(i * 0.36), 1, 4 - Math.floor(i / 34))
  }
  const mats = MATS
  const corde = (x0: number, y0: number, x1: number, y1: number) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))
    g.fillStyle = COULEUR.trait
    for (let i = 0; i <= n; i++) g.fillRect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), 1, 1)
  }
  corde(mats[0]!.x, -128, -30, -26)
  corde(mats[0]!.x, -130, mats[1]!.x, -112)
  corde(mats[1]!.x, -160, mats[2]!.x, -112)
  corde(mats[2]!.x, -138, L + 88, -49)
  corde(mats[2]!.x, -92, L + 60, -38)
  for (const m of mats) for (const s of [-30, -19, 22, 32]) corde(m.x, -m.h * 0.62, m.x + s, 0)
  // Foc, tendu vers le beaupré
  for (let i = 0; i < 62; i++) {
    const x = mats[2]!.x + 40 + i
    const haut = -104 + Math.round(i * 0.86)
    const bas = -30 - Math.round(i * 0.2)
    if (bas <= haut) break
    g.fillStyle = i % 17 === 0 ? COULEUR.voilePli : i > 40 ? COULEUR.voileOmbre : COULEUR.voile
    g.fillRect(x, haut, 1, bas - haut)
    g.fillStyle = COULEUR.trait
    g.fillRect(x, haut - 1, 1, 1)
    g.fillRect(x, bas, 1, 1)
  }
  for (const [i, m] of mats.entries()) {
    g.fillStyle = COULEUR.trait
    g.fillRect(m.x - 4, -m.h, 8, m.h + 6)
    g.fillStyle = COULEUR.planche
    g.fillRect(m.x - 3, -m.h, 3, m.h + 6)
    g.fillStyle = '#8a5648'
    g.fillRect(m.x, -m.h, 3, m.h + 6)
    const pan = (y: number, l: number, h: number, crane = false) => {
      g.fillStyle = COULEUR.trait
      g.fillRect(m.x - l / 2 - 7, y - 4, l + 14, 5)
      g.fillStyle = COULEUR.planche
      g.fillRect(m.x - l / 2 - 6, y - 3, l + 12, 2)
      voile(g, m.x - l / 2, y + 1, l, h, 0, crane)
    }
    pan(-m.h + 18, m.l * 0.62, 30)
    pan(-m.h + 54, m.l, i === 1 ? 62 : 46, i === 1)
  }
  return c
}

export class Titre {
  private mini: HTMLCanvasElement
  private flanc = flanc()
  private voiles = greement()
  private t = 0
  /** Millisecondes depuis l'ouverture de la coque, ou -1. */
  ouvert = -1

  constructor(niveau: Niveau) {
    this.mini = moyenne(peindreNavire(niveau, 1).toile)
  }

  animer(dt: number): void {
    this.t += dt
    if (this.ouvert >= 0) this.ouvert += dt
  }

  /** `rapport` : échelle de la partie sur celle du titre, pour finir au même cadrage. */
  dessiner(g: Ctx, Lv: number, Hv: number, calme: boolean, rapport: number): void {
    const paysage = Lv > Hv * 1.15
    // Le navire occupe la droite ; en portrait, le milieu
    const large = L + 34 + 90
    const x0 = paysage ? Math.round(Lv - large + 28 - Math.max(0, (Lv - 660) * 0.35)) : Math.round((Lv - L) / 2)
    const y0 = Math.round(Math.min(Hv - EAU - 40, Math.max(186, Hv * (paysage ? 0.56 : 0.6))))
    const bob = calme ? 0 : Math.round(Math.sin(this.t / 900) * 1.4)
    const o = this.ouvert
    let k = 1
    const fin = Math.max(2, Math.round(R * rapport))
    if (o >= APPROCHE[0]) k = Math.min(fin, 2 + Math.floor(((o - APPROCHE[0]) / (APPROCHE[1] - APPROCHE[0])) * (fin - 1)))
    if (k > 1) {
      // On vise le départ du capitaine : première travée de la dunette
      const z = k / R
      const px = Math.round(Math.max(-BORD_VU * z, 122 * z + Math.min(AVANCE * z, Lv * 0.17) - Lv / 2))
      const py = Math.round(4 * T * z - Hv * REPOS)
      peindreCiel(g, Lv, Hv, px, py, this.t, 1, EAU * k)
      peindreMer(g, Lv, Hv, px, py, this.t, 1, EAU * k)
      g.drawImage(this.voiles, -px - BORD.gauche * k, -py - BORD.haut * k, this.voiles.width * k, this.voiles.height * k)
      g.drawImage(this.flanc, 0, 0, BORD.gauche, this.flanc.height, -px - BORD.gauche * k, -py - BORD.haut * k, BORD.gauche * k, this.flanc.height * k)
      g.drawImage(this.mini, -px, -py, L * k, H * k)
      return
    }
    peindreCiel(g, Lv, Hv, 0, 0, this.t, 1, y0 + EAU - 16)
    peindreMer(g, Lv, Hv, 0, 0, this.t, 1, y0 + EAU - 16)

    const y = y0 + bob
    g.drawImage(this.voiles, x0 - BORD.gauche, y - BORD.haut)
    for (const m of MATS.map((v) => v.x)) {
      const h = MATS.find((v) => v.x === m)!.h
      g.save()
      g.beginPath()
      g.rect(x0 + m - 2, y - h - 26, 40, 27)
      g.clip()
      poser(g, 'drapeau', this.t / 110 + m, x0 + m - 2, y - h - 25)
      g.restore()
    }
    if (o >= 0) {
      g.drawImage(this.mini, x0, y)
      this.tomber(g, x0, y, o)
    } else g.drawImage(this.flanc, x0 - BORD.gauche, y - BORD.haut)
    this.flots(g, Lv, Hv, x0, y0 + EAU)
  }

  /** Le bordé tombe planche après planche, de la proue vers la poupe. */
  private tomber(g: Ctx, x0: number, y: number, o: number): void {
    const n = Math.ceil(this.flanc.width / PLANCHE)
    for (let i = 0; i < n; i++) {
      const x = i * PLANCHE
      const dans = x + PLANCHE > BORD.gauche && x < BORD.gauche + L
      const t = dans ? Math.max(0, o - 120 - ((n - i) * 23 + ((i * 47) % 60))) : 0
      const dy = Math.round(t * t * 0.0011)
      if (dy > 220) continue
      const sx = dans ? Math.max(x, BORD.gauche) : x
      const l = Math.min(x + PLANCHE, dans ? BORD.gauche + L : this.flanc.width) - sx
      // Rien ne s'enfonce plus bas que la mer
      const visible = Math.max(0, BORD.haut + EAU + 2 - dy)
      if (dans && t > 0) g.drawImage(this.flanc, sx, 0, l, visible, x0 - BORD.gauche + sx, y - BORD.haut + dy, l, visible)
      else g.drawImage(this.flanc, sx, 0, l, this.flanc.height, x0 - BORD.gauche + sx, y - BORD.haut, l, this.flanc.height)
      if (dans && dy > 40 && dy < 190) poser(g, 'eclat_eau', dy / 34, x0 - BORD.gauche + sx - 4, y + EAU - 9)
    }
  }

  private flots(g: Ctx, Lv: number, Hv: number, x0: number, y: number): void {
    g.fillStyle = COULEUR.mer
    g.globalAlpha = 0.72
    g.fillRect(0, y + 4, Lv, Hv - y)
    g.globalAlpha = 1
    // Reflets sombres de la coque, brisés par la houle
    for (let j = 0; j < 40; j += 3) {
      const d = Math.round(Math.sin(this.t / 420 + j) * 5)
      g.fillStyle = j % 2 ? '#245a68' : '#2a6574'
      g.fillRect(x0 - 26 + d + j * 2, y + 8 + j, L + 40 - j * 4, 1)
    }
    for (let x = 0; x < Lv; x += 3) {
      const h = houle(x, this.t)
      const contre = x > x0 - 34 && x < x0 + L + 26
      g.fillStyle = COULEUR.mer
      g.fillRect(x, y + h + 1, 3, 5 - h)
      g.fillStyle = COULEUR.ecume
      g.fillRect(x, y + h, 3, contre ? 2 : 1)
    }
  }
}
