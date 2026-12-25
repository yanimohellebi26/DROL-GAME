import index from './atlas.json'

export type Nom = keyof typeof index
export type Ctx = CanvasRenderingContext2D

export const T = 32 // une case, en pixels d'art

let planche: HTMLImageElement
/** Copies teintées d'une seule couleur, pour les silhouettes et les éclairs de coup. */
const silhouettes = new Map<string, HTMLCanvasElement>()

export async function chargerAtlas(): Promise<void> {
  planche = new Image()
  planche.src = 'atlas.png'
  await planche.decode()
}

export function toile(l: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(l))
  c.height = Math.max(1, Math.round(h))
  const g = c.getContext('2d')!
  g.imageSmoothingEnabled = false
  return [c, g]
}

export function taille(nom: Nom): [number, number] {
  const [, , l, h] = index[nom] as number[]
  return [l!, h!]
}

export function images(nom: Nom): number {
  return index[nom][4]!
}

function source(nom: Nom, i: number): [number, number, number, number] {
  const [x, y, l, h, n, colonnes] = index[nom] as number[]
  const k = ((Math.floor(i) % n!) + n!) % n!
  const c = colonnes ?? n!
  return [x! + (k % c) * l!, y! + Math.floor(k / c) * h!, l!, h!]
}

/** Pose une image d'animation, coin haut gauche en (x, y), retournée si `miroir`. */
export function poser(g: Ctx, nom: Nom, i: number, x: number, y: number, miroir = false, couleur?: string): void {
  const [sx, sy, l, h] = source(nom, i)
  x = Math.round(x)
  y = Math.round(y)
  let img: CanvasImageSource = planche
  let ox = sx
  let oy = sy
  if (couleur) {
    const cle = `${nom}/${sx}/${sy}/${couleur}`
    let s = silhouettes.get(cle)
    if (!s) {
      const [c, k] = toile(l, h)
      k.drawImage(planche, sx, sy, l, h, 0, 0, l, h)
      k.globalCompositeOperation = 'source-in'
      k.fillStyle = couleur
      k.fillRect(0, 0, l, h)
      silhouettes.set(cle, (s = c))
    }
    img = s
    ox = oy = 0
  }
  if (!miroir) {
    g.drawImage(img, ox, oy, l, h, x, y, l, h)
    return
  }
  g.save()
  g.translate(x + l, y)
  g.scale(-1, 1)
  g.drawImage(img, ox, oy, l, h, 0, 0, l, h)
  g.restore()
}

/** Morceau d'une grande image de l'atlas (jeux de tuiles). */
export function morceau(g: Ctx, nom: Nom, sx: number, sy: number, l: number, h: number, x: number, y: number): void {
  const [ax, ay] = index[nom] as number[]
  g.drawImage(planche, ax! + sx, ay! + sy, l, h, Math.round(x), Math.round(y), l, h)
}

const GRANDES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890'
/** Texte en grandes lettres de bois (A-Z, 0-9), agrandi par un entier. */
export function ecrire(g: Ctx, texte: string, x: number, y: number, k = 1, pas = 11): void {
  for (const c of texte) {
    // Le zéro du pack est barré et se lit mal : la lettre O le remplace
    const i = GRANDES.indexOf(c === '0' ? 'O' : c)
    if (i >= 0) {
      const [sx, sy, l, h] = source('lettres', i)
      g.drawImage(planche, sx, sy, l, h, Math.round(x), Math.round(y), l * k, h * k)
    }
    x += pas * k
  }
}

const PETITES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890-+'
const textes = new Map<string, HTMLCanvasElement>()
/** Petit texte (5 x 6 px par lettre) cerné de sombre, gardé en mémoire. */
export function texte(g: Ctx, mot: string, x: number, y: number, couleur: string, k: number): void {
  const cle = `${mot}/${couleur}`
  let c = textes.get(cle)
  if (!c) {
    const [t, h] = toile(mot.length * 6 + 2, 9)
    const lettres = (dx: number, dy: number, teinte: string) => {
      ;[...mot].forEach((l, n) => {
        const i = PETITES.indexOf(l)
        if (i >= 0) poser(h, 'petites', i, 1 + n * 6 + dx, 1 + dy, false, teinte)
        else if (l === '.') {
          h.fillStyle = teinte
          h.fillRect(3 + n * 6 + dx, 5 + dy, 2, 2)
        }
      })
    }
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, 1]] as const) lettres(dx, dy, '#1d2530')
    lettres(0, 0, couleur)
    textes.set(cle, (c = t))
  }
  g.drawImage(c, Math.round(x), Math.round(y), c.width * k, c.height * k)
}
