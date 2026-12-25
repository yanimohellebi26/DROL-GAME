// Ennemis, projectiles, barils et butin. Chaque fonction dessine un objet dans son état courant ;
// (x, y) est le point où il touche le sol, en pixels d'art.
import { ANNONCES, DUREE_MECHE, FICHES, RAYON_BARIL, RAYON_BOMBE, type Baril, type Ennemi, type Espece, type Projete, type Tir } from '../sim/monde'
import { CASE } from '../sim/collisions'
import { images, poser, T, taille, type Ctx, type Nom } from './atlas'
import { COULEUR } from './navire'

export const ART = T / CASE
const ROUGE = '#ff5a3c'

/** Milieu du corps dans l'image, et marge sous les pieds : les sprites ne sont pas tous centrés. */
const APLOMB: Partial<Record<Nom, [milieu: number, dessous: number]>> = {
  dent_course: [18, 2], dent_arme: [18, 2], dent_attaque: [18, 2], dent_coup: [18, 2],
  etoile_course: [18, 1], etoile_arme: [18, 1], etoile_attaque: [18, 1], etoile_coup: [18, 1],
  crabe_course: [36, 3], crabe_attaque: [36, 3], crabe_chute: [36, 4], crabe_coup: [36, 3],
  coq_repos: [25, 0], coq_ouvre: [25, 0], coq_tir: [25, 0], coq_mord: [25, 0], coq_coup: [25, 0],
  totem_haut: [26, 0], totem_bas: [12, 0],
  chef_repos: [35, 0], chef_course: [35, 0], chef_attaque: [35, 0], chef_ruee: [35, 0], chef_coup: [35, 0], chef_mort: [35, 0],
}

/** Pose une image pieds au sol ; `versDroite` retourne les sprites dessinés tournés vers la gauche. */
function planter(g: Ctx, nom: Nom, i: number, x: number, y: number, miroir: boolean, couleur?: string): void {
  const [l, h] = taille(nom)
  const [milieu, dessous] = APLOMB[nom] ?? [l / 2, 0]
  poser(g, nom, i, x - (miroir ? l - milieu : milieu), y - h + dessous, miroir, couleur)
}

/** Panneau « ! » : le même signe pour une porte, un ennemi ou un piège qui va frapper. */
export function exclamation(g: Ctx, x: number, y: number, t: number): void {
  x = Math.round(x) - 6
  y = Math.round(y) - 19 - (Math.floor(t / 125) % 2)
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

/** Trois éclats qui tournent : l'ennemi est sonné, c'est le moment de frapper. */
function etourdi(g: Ctx, x: number, y: number, t: number): void {
  for (let i = 0; i < 3; i++) {
    const a = t / 190 + (i * Math.PI * 2) / 3
    const [cx, cy] = [Math.round(x + Math.cos(a) * 12), Math.round(y + Math.sin(a) * 3)]
    g.fillStyle = COULEUR.trait
    g.fillRect(cx - 2, cy - 2, 5, 5)
    g.fillStyle = COULEUR.lanterne
    g.fillRect(cx - 1, cy - 1, 3, 3)
  }
}

/** Rayon d'une explosion à venir, marqué au sol. */
function rayon(g: Ctx, x: number, y: number, r: number, vif: boolean): void {
  g.fillStyle = vif ? '#ff7a55' : '#b8443c'
  for (let i = -r; i < r; i += 8) g.fillRect(Math.round(x + i), Math.round(y) - 1, 5, 2)
  for (const s of [-r, r - 2]) g.fillRect(Math.round(x + s), Math.round(y) - 8, 2, 8)
}

/** Image et miroir d'un ennemi. Tous les sprites regardent à gauche, sauf le chef. */
function pose(e: Ennemi, t: number): [Nom, number] {
  const avance = (n: number) => Math.min(n - 1, Math.floor((e.t / ANNONCES[e.attaque]) * n))
  switch (e.espece) {
    case 'crabe':
      if (e.enLAir) return ['crabe_chute', 0]
      if (e.etat === 'annonce') return ['crabe_attaque', avance(3)]
      if (e.etat === 'attaque') return ['crabe_attaque', 3 + Math.min(3, Math.floor(e.t / 25))]
      if (e.etat === 'blesse') return ['crabe_coup', e.t / 11]
      return ['crabe_course', t / 95 + e.id]
    case 'dent':
    case 'etoile': {
      const n = e.espece
      if (e.etat === 'annonce') return [`${n}_arme`, avance(3)]
      if (e.etat === 'attaque') return [`${n}_attaque`, t / (n === 'etoile' ? 45 : 60)]
      if (e.etat === 'blesse') return [`${n}_coup`, e.t / 11]
      if (e.etat === 'etourdi') return [`${n}_coup`, 2 + (Math.floor(t / 200) % 2)]
      return [`${n}_course`, t / 95 + e.id]
    }
    case 'coquillage':
      if (e.etat === 'annonce') return e.attaque === 'morsure' ? ['coq_mord', avance(2)] : ['coq_ouvre', avance(5)]
      if (e.etat === 'attaque') return e.attaque === 'morsure' ? ['coq_mord', 2 + Math.min(3, Math.floor(e.t / 12))] : ['coq_tir', Math.min(5, Math.floor(e.t / 10))]
      if (e.etat === 'blesse') return ['coq_coup', e.t / 11]
      return ['coq_repos', 0]
    case 'canon':
      if (e.etat === 'annonce') return ['canon_tir', avance(3)]
      if (e.etat === 'attaque') return ['canon_tir', 3 + Math.min(2, Math.floor(e.t / 14))]
      return ['canon', 0]
    case 'totem':
      return ['totem_bas', 0]
    case 'boss':
      if (e.etat === 'mort') return ['chef_mort', e.t < 60 ? e.t / 10 : 6 + Math.min(3, Math.floor((e.t - 60) / 20))]
      if (e.etat === 'marche') return ['chef_course', t / 60]
      if (e.etat === 'etourdi') return ['chef_coup', 3 + (Math.floor(t / 130) % 5)]
      if (e.etat === 'annonce') return e.attaque === 'ruee' ? ['chef_ruee', t / 45] : ['chef_attaque', 1 + Math.min(2, avance(3))]
      if (e.etat === 'attaque') return e.attaque === 'ruee' ? ['chef_ruee', t / 45] : e.attaque === 'bombes' ? ['chef_attaque', 6] : ['chef_attaque', 4 + Math.min(2, Math.floor(e.t / 14))]
      return ['chef_repos', t / 70]
  }
}

export function dessinerEnnemi(g: Ctx, e: Ennemi, x: number, y: number, t: number, touche: number, calme: boolean): void {
  if (e.etat === 'mort' && e.espece !== 'boss') return
  const boss = e.espece === 'boss'
  const miroir = boss ? e.sens < 0 : e.sens > 0
  const arme = e.etat === 'annonce'
  // L'ennemi qui prépare son coup tremble de plus en plus
  if (arme && !calme) x += Math.floor(e.t / 6) % 2 ? 1 : -1
  const blanc = touche > 0 ? '#ffffff' : undefined
  const rougit = arme && Math.floor(e.t / 9) % 2 === 1
  const parties: [Nom, number, number][] = []
  if (e.espece === 'totem') {
    const haut = (arme ? e.motif : e.motif - 1) % 3 === 2
    const i = arme ? Math.min(2, Math.floor(e.t / 30)) : e.etat === 'attaque' ? 3 + Math.min(2, Math.floor(e.t / 20)) : 0
    parties.push(['totem_bas', haut ? 0 : i, 0], ['totem_haut', haut ? i : 0, -21])
  } else parties.push([...pose(e, t), 0])
  for (const [nom, i, dy] of parties) {
    planter(g, nom, i, x, y + dy, miroir, blanc)
    if (!rougit) continue
    g.globalAlpha = 0.45
    planter(g, nom, i, x, y + dy, miroir, ROUGE)
    g.globalAlpha = 1
  }
  const devant = e.sens * 18
  if (e.espece === 'canon' && arme) {
    // La mèche se consume jusqu'à la lumière du canon
    const k = 1 - e.t / ANNONCES.boulet
    g.fillStyle = '#e9dcc0'
    for (let i = 0; i < k * 14; i++) g.fillRect(Math.round(x - e.sens * (4 + i)), Math.round(y) - 25 - (i % 3), 1, 1)
    g.fillStyle = Math.floor(t / 50) % 2 ? COULEUR.flamme : COULEUR.lanterne
    g.fillRect(Math.round(x - e.sens * (4 + k * 14)) - 2, Math.round(y) - 29, 4, 4)
  }
  if (e.espece === 'canon' && e.etat === 'attaque' && e.t < 40) poser(g, 'fx_canon', e.t / 7, x + devant - (miroir ? 0 : 20), y - 28, miroir)
  if (e.espece === 'crabe' && e.etat === 'attaque' && e.t < 25) poser(g, 'fx_crabe', Math.floor((e.t / 25) * 3), x - 59, y - 24, miroir)
  if (boss && arme && e.attaque === 'bombes') poser(g, 'bombe', t / 60, x - 16, y - 108)
  const haut = boss ? 74 : e.espece === 'totem' ? 58 : 30
  if (arme) exclamation(g, x, y - haut - (boss && e.attaque === 'bombes' ? 34 : 0), t)
  if (e.etat === 'etourdi') etourdi(g, x, y - haut + 2, t)
  const plein = FICHES[e.espece].pv
  if (!boss && e.pv < plein) {
    const [bx, by] = [Math.round(x) - plein * 2, Math.round(y) - haut - (arme ? 24 : 6)]
    g.fillStyle = COULEUR.trait
    g.fillRect(bx - 1, by - 1, plein * 4 + 1, 5)
    for (let i = 0; i < plein; i++) {
      g.fillStyle = i < e.pv ? '#e5484a' : '#5a3038'
      g.fillRect(bx + i * 4, by, 3, 3)
    }
  }
}

export function dessinerTir(g: Ctx, s: Tir, x: number, y: number, t: number): void {
  if (s.genre === 'bombe') {
    const reste = ANNONCES.bombe - s.t
    if (!s.ami && s.vy === 0) rayon(g, x, y, RAYON_BOMBE * ART, Math.floor(t / 90) % 2 === 0)
    poser(g, 'bombe', t / 60, x - 16, y - 51, false, reste < 100 && Math.floor(reste / 9) % 2 ? '#ffd9c4' : undefined)
    return
  }
  const nom: Nom = s.genre
  // Un cerne clair : le projectile se détache de tous les fonds
  const teinte = s.ami ? COULEUR.lanterne : COULEUR.ecume
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) poser(g, nom, 0, x - 8 + dx, y - 13 + dy, s.vx > 0, teinte)
  poser(g, nom, 0, x - 8, y - 13, s.vx > 0)
  g.fillStyle = teinte
  g.globalAlpha = 0.5
  for (let i = 1; i < 4; i++) g.fillRect(Math.round(x - Math.sign(s.vx) * (6 + i * 6)), Math.round(y) - 6 + (i % 2) * 2, 4, 1)
  g.globalAlpha = 1
}

export function dessinerBaril(g: Ctx, b: Baril, x: number, y: number, t: number): void {
  const feu = b.meche >= 0
  if (feu) rayon(g, x, y, RAYON_BARIL * ART, Math.floor(t / 90) % 2 === 0)
  const clignote = feu && Math.floor(b.meche / (b.meche < 60 ? 6 : 14)) % 2 === 1
  poser(g, 'baril', 0, x - 13, y - 29, false, clignote ? '#ffd9c4' : undefined)
  if (!clignote) {
    // Marque de poudre : une flamme peinte au pochoir
    g.fillStyle = '#a5342f'
    g.fillRect(Math.round(x) - 5, Math.round(y) - 20, 10, 11)
    g.fillStyle = COULEUR.flamme
    for (const [dx, dy, l, h] of [[-1, -19, 2, 2], [-2, -17, 4, 3], [-3, -14, 6, 4]] as const) g.fillRect(Math.round(x) + dx, Math.round(y) + dy, l, h)
  }
  if (!feu) return
  const k = b.meche / DUREE_MECHE
  g.fillStyle = COULEUR.trait
  g.fillRect(Math.round(x), Math.round(y) - 30 - Math.round(k * 8), 1, Math.round(k * 8) + 2)
  g.fillStyle = Math.floor(t / 45) % 2 ? '#ffffff' : COULEUR.lanterne
  g.fillRect(Math.round(x) - 2, Math.round(y) - 33 - Math.round(k * 8), 5, 5)
}

/** Fanal de reprise : éteint puis allumé, il se voit de loin. */
export function dessinerFanal(g: Ctx, x: number, y: number, t: number, allume: boolean): void {
  x = Math.round(x)
  y = Math.round(y)
  g.fillStyle = COULEUR.trait
  g.fillRect(x - 3, y - 60, 6, 60)
  g.fillRect(x - 8, y - 4, 16, 4)
  g.fillStyle = COULEUR.planche
  g.fillRect(x - 2, y - 59, 2, 55)
  g.fillStyle = COULEUR.trait
  g.fillRect(x - 3, y - 62, 18, 4)
  g.fillRect(x + 11, y - 59, 2, 5)
  g.fillRect(x + 5, y - 55, 14, 19)
  g.fillStyle = COULEUR.or
  g.fillRect(x + 6, y - 54, 12, 2)
  g.fillRect(x + 6, y - 39, 12, 2)
  g.fillStyle = allume ? COULEUR.lanterne : '#2b3a44'
  g.fillRect(x + 7, y - 51, 10, 11)
  if (!allume) return
  const v = Math.floor(t / 110) % 2
  g.fillStyle = COULEUR.flamme
  g.fillRect(x + 10, y - 50 + v, 4, 9 - v)
  g.globalAlpha = 0.14
  g.fillStyle = COULEUR.lanterne
  for (const r of [16, 26 + v]) g.fillRect(x + 12 - r, y - 46 - r, r * 2, r * 2)
  g.globalAlpha = 1
}

// --- Vaincus ---------------------------------------------------------------------------------------

export interface Corps {
  espece: Espece
  x: number
  y: number
  sol: number
  vx: number
  vy: number
  t: number
  miroir: boolean
}
export const DUREE_CORPS = 1150

/** Un vaincu qui vole sur les autres, suivi de deux traits de vitesse. */
export function dessinerProjete(g: Ctx, p: Projete, x: number, y: number): void {
  const nom = ({ crabe: 'crabe_mort', dent: 'dent_mort', etoile: 'etoile_mort' } as Partial<Record<Espece, Nom>>)[p.espece] ?? 'coq_coup'
  const [l, h] = taille(nom)
  const s = Math.sign(p.vx)
  g.fillStyle = COULEUR.ecume
  g.globalAlpha = 0.55
  for (const [dy, long] of [[-20, 16], [-12, 24], [-5, 12]] as const) g.fillRect(Math.round(x) - (s > 0 ? 14 + long : -14), Math.round(y) + dy, long, 1)
  g.globalAlpha = 1
  poser(g, nom, 1 + (Math.floor(p.t / 12) % 3), x - l / 2, y - h + 1, s > 0, p.t < 12 ? '#ffffff' : undefined)
}

export function dessinerCorps(g: Ctx, c: Corps): void {
  if (c.t > 750 && Math.floor(c.t / 70) % 2) return
  const nom = ({ crabe: 'crabe_mort', dent: 'dent_mort', etoile: 'etoile_mort' } as Partial<Record<Espece, Nom>>)[c.espece]
  if (!nom) {
    // Les pièges n'ont pas de corps : ils basculent en morceaux (voir la gerbe d'éclats)
    if (c.t < 130) planter(g, ({ coquillage: 'coq_repos', canon: 'canon', totem: 'totem_bas' } as Record<string, Nom>)[c.espece]!, 0, c.x, c.sol, c.miroir, '#ffffff')
    return
  }
  // L'image 0 du pack est un éclair blanc : elle ne sert qu'une fois
  const i = c.vy ? 1 + (Math.floor(c.t / 80) % 3) : 4 + Math.min(3, Math.floor(c.t / 260))
  const [l, h] = taille(nom)
  poser(g, nom, Math.min(i, images(nom) - 1), c.x - l / 2, c.y - h + 1, c.miroir, c.t < 60 ? '#ffffff' : undefined)
}
