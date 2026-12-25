// Les six galions. Chacun a quatre ponts de trois cases de haut ; les niveaux 1 et 5 gardent les
// planchers, les trappes, les portes et l'équipage des deux cartes du jeu Java (vérifié par un test) ;
// le niveau 5 y ajoute quatre rois.
import { CASE, CASES_EN_HAUTEUR, VIDE, type Carte, type Point } from './collisions'

export const ECHELLE = 12
export const CAISSE = 5
const PLANCHER = 0

export type Genre = 'roi' | 'grenouille'
export type Espece = 'crabe' | 'dent' | 'etoile' | 'coquillage' | 'canon' | 'totem' | 'boss'
export type Decor = 'batterie' | 'cabines' | 'cuisine' | 'cale'
export type Ambiance = 1 | 2 | 3 | 4 | 5 | 6
export type Aide = 'sauter' | 'frapper' | 'equipage' | 'trappe' | 'esquive' | 'baril' | 'canon' | 'etoile' | 'echelle' | 'eau' | 'gite' | 'totem' | 'boss' | 'plongeon'

export interface Placement extends Point {
  sens: -1 | 1
}

export interface Niveau {
  carte: Carte
  depart: Point
  portes: Point[]
  equipage: (Point & { genre: Genre })[]
  ennemis: (Placement & { espece: Espece })[]
  barils: Point[]
  pieces: Point[]
  coffres: Point[]
  potions: Point[]
  fanaux: Point[]
  aides: (Point & { cle: Aide })[]
  /** Trois ponts couverts, de haut en bas. */
  decor: [Decor, Decor, Decor]
  ambiance: Ambiance
  /** Secondes entre deux sorties de crabes. */
  vague: number
  /** La cale prend l'eau : délai en secondes, puis secondes pour noyer un pont. */
  eau?: { delai: number; parPont: number }
  /** Le navire gîte : tout glisse d'un bord à l'autre. */
  gite?: boolean
}

interface Pont {
  trous?: [debut: number, largeur: number][]
  /** Colonnes des échelles qui descendent de ce pont au suivant. */
  echelles?: number[]
  murs?: number[]
  /** Colonne, et hauteur en caisses. */
  caisses?: [colonne: number, hauteur: number][]
  /** « crabe:14 », « piece:20*4 » (quatre de suite), « canon<30 » ou « canon>30 » pour le sens. */
  objets: string
  /** Pièces à hauteur de saut. */
  hautes?: number[]
}

function construire(large: number, ponts: [Pont, Pont, Pont, Pont], reste: Pick<Niveau, 'decor' | 'ambiance' | 'vague' | 'eau' | 'gite'>): Niveau {
  const carte: Carte = Array.from({ length: CASES_EN_HAUTEUR }, (_, y) =>
    Array.from({ length: large }, (_, x) => (y % 4 === 0 || x === 0 || x === large - 1 ? PLANCHER : VIDE)))
  const n: Niveau = { carte, depart: { x: 200, y: 175 }, portes: [], equipage: [], ennemis: [], barils: [], pieces: [], coffres: [], potions: [], fanaux: [], aides: [], ...reste }
  for (const [e, p] of ponts.entries()) {
    const sol = e * 4 + 4
    for (const [x, l] of p.trous ?? []) for (let i = 0; i < l; i++) carte[sol]![x + i] = VIDE
    for (const x of p.echelles ?? []) carte[sol]![x] = ECHELLE
    for (const x of p.murs ?? []) for (let i = 1; i < 4; i++) carte[sol - i]![x] = PLANCHER
    for (const [x, h] of p.caisses ?? []) for (let i = 1; i <= h; i++) carte[sol - i]![x] = CAISSE
    for (const x of p.hautes ?? []) n.pieces.push({ x: x * CASE, y: (sol - 2) * CASE })
    for (const mot of p.objets.split(/\s+/).filter(Boolean)) {
      const m = /^([a-zA-Z]+)([:<>])([a-z]+@)?(\d+)(?:\*(\d+))?$/.exec(mot)
      if (!m) throw new Error(`objet illisible : ${mot}`)
      const [, nom, signe, cle, colonne, fois] = m
      for (let i = 0; i < Number(fois ?? 1); i++) {
        const q = { x: (Number(colonne) + i) * CASE, y: (sol - 1) * CASE }
        switch (nom) {
          case 'depart': n.depart = { x: q.x + 26, y: q.y + 1 }; break
          case 'porte': n.portes.push(q); break
          case 'roi': case 'grenouille': n.equipage.push({ ...q, genre: nom }); break
          case 'baril': n.barils.push(q); break
          case 'piece': n.pieces.push(q); break
          case 'coffre': n.coffres.push(q); break
          case 'potion': n.potions.push(q); break
          case 'fanal': n.fanaux.push(q); break
          case 'aide': n.aides.push({ ...q, cle: cle!.slice(0, -1) as Aide }); break
          default: n.ennemis.push({ ...q, espece: nom as Espece, sens: signe === '>' ? 1 : -1 })
        }
      }
    }
  }
  return n
}

export const NIVEAUX: (() => Niveau)[] = [
  // 1. Le Goéland : prise en main, sur la première carte du jeu Java
  () => construire(50, [
    { trous: [[33, 3]], echelles: [26], objets: 'aide:sauter@6 piece:8*3 aide:frapper@14 crabe:19 aide:trappe@29 grenouille:46 porte:47 piece:41*3', hautes: [34], caisses: [[11, 1]] },
    { trous: [[20, 3]], echelles: [40], objets: 'porte:1 grenouille:13 aide:esquive@30 roi:30 porte:47 crabe:38 piece:24*3 piece:6*3 coffre:43' },
    { trous: [[7, 3]], echelles: [26], objets: 'porte:1 fanal:23 dent>18 aide:baril@24 baril:29 crabe:32 crabe:33 grenouille:14 roi:32 porte:47 piece:17*3', hautes: [8] },
    { objets: 'aide:plongeon@11 roi:13 crabe:22 crabe:25 dent<35 baril:20 porte:47 piece:30*5 coffre:42' },
  ], { decor: ['cabines', 'cabines', 'cale'], ambiance: 1, vague: 14 }),

  // 2. La batterie : des canons en enfilade, des caisses pour s'abriter
  () => construire(82, [
    { trous: [[76, 3]], echelles: [70], caisses: [[14, 1], [47, 1], [62, 1]], hautes: [14, 47, 62], objets: 'piece:8*3 dent<22 crabe:27 potion:36 dent<33 piece:40*4 fanal:44 crabe:52 dent<57 grenouille:66 piece:54*3 porte:30 porte:60' },
    { trous: [[4, 3]], echelles: [20], caisses: [[68, 1], [54, 1], [42, 1], [25, 1]], hautes: [68, 54, 42, 25], objets: 'aide:canon@77 coffre:80 canon>60 crabe:65 canon>47 roi:51 dent>44 piece:56*4 baril:38 canon>31 crabe:36 fanal:28 piece:32*3 dent>15 canon>10 grenouille:8 potion:22 porte:40' },
    { trous: [[76, 3]], echelles: [6], caisses: [[17, 1], [38, 2], [52, 1], [66, 1]], hautes: [17, 37, 66], objets: 'fanal:9 canon<27 dent<21 baril:24 crabe:32 canon<46 dent<42 roi:49 piece:33*3 porte:35 fanal:55 canon<62 dent<59 baril:58 crabe:70 piece:63*3 potion:53 grenouille:72 piece:68*4 porte:64' },
    { caisses: [[66, 1], [48, 1], [34, 1], [18, 1]], hautes: [66, 48, 18], objets: 'canon>58 dent>54 baril:62 piece:68*4 roi:46 canon>40 crabe:44 fanal:51 dent>30 dent>26 baril:32 piece:36*4 canon>12 grenouille:22 roi:4 coffre:7 piece:20*4 porte:28 potion:38 coffre:80' },
  ], { decor: ['batterie', 'batterie', 'batterie'], ambiance: 2, vague: 18 }),

  // 3. Les cuisines : des barils de poudre à renvoyer, des étoiles qui roulent d'un mur à l'autre
  () => construire(78, [
    { trous: [[72, 3]], echelles: [66], caisses: [[25, 1], [44, 1], [58, 1]], hautes: [25, 44, 58], objets: 'aide:etoile@9 etoile<18 piece:10*3 grenouille:22 aide:baril@27 baril:30 dent<34 crabe:36 fanal:41 etoile<50 baril:47 crabe:54 roi:62 piece:38*3 etoile<67 piece:50*4 coffre:76' },
    { trous: [[4, 3]], echelles: [18], caisses: [[56, 1], [39, 1], [28, 1]], hautes: [56, 39, 28], objets: 'baril:66 etoile>61 crabe:64 grenouille:58 aide:totem@52 totem>45 baril:49 piece:50*4 fanal:42 etoile>34 crabe:36 dent>31 baril:33 roi:25 piece:29*4 potion:41 totem>12 baril:15 grenouille:9 porte:53 porte:22 coffre:2' },
    { trous: [[72, 3]], echelles: [6], caisses: [[16, 1], [35, 1], [52, 1]], hautes: [16, 35, 52], objets: 'fanal:9 etoile<24 baril:20 crabe:22 totem<32 baril:28 roi:33 piece:24*4 fanal:39 dent<45 dent<48 baril:43 etoile<57 piece:46*4 totem<66 baril:61 crabe:63 grenouille:69 potion:55 porte:41 porte:59 piece:62*3' },
    { caisses: [[62, 1], [46, 1], [30, 1], [14, 1]], hautes: [62, 46, 30, 14], objets: 'baril:66 etoile>58 dent>60 grenouille:55 totem>42 baril:48 crabe:50 fanal:52 piece:54*4 etoile>34 etoile>27 baril:32 roi:24 piece:34*4 dent>18 totem>10 baril:20 grenouille:7 coffre:4 potion:40 coffre:76 piece:16*4 porte:37' },
  ], { decor: ['cabines', 'cuisine', 'cuisine'], ambiance: 3, vague: 20 }),

  // 4. La cale prend l'eau : on part du fond et on monte, échelle après échelle
  () => construire(72, [
    { echelles: [67], caisses: [[54, 1], [38, 1], [20, 1]], hautes: [54, 38, 20], objets: 'fanal:63 dent>58 crabe:56 coquillage>47 piece:50*4 roi:44 etoile>34 crabe:30 piece:32*4 fanal:41 potion:43 coquillage>24 dent>17 baril:28 grenouille:13 piece:14*4 roi:6 coffre:3' },
    { echelles: [4], caisses: [[22, 1], [36, 1], [50, 1]], hautes: [22, 36, 50], objets: 'fanal:8 coquillage<18 crabe:15 etoile<28 grenouille:25 piece:11*4 coquillage<34 dent<41 fanal:39 potion:38 baril:43 roi:46 coquillage<55 etoile<60 piece:51*4 crabe:58 grenouille:64 piece:26*3 coffre:70' },
    { echelles: [67], caisses: [[53, 1], [37, 1], [21, 1]], hautes: [53, 37, 21], objets: 'fanal:62 coquillage>46 crabe:56 grenouille:50 dent>42 piece:57*4 etoile>32 piece:38*4 roi:35 fanal:40 potion:39 coquillage>25 crabe:29 baril:27 dent>16 piece:22*3 grenouille:11 coffre:2' },
    { caisses: [[14, 1], [30, 1], [46, 1]], hautes: [14, 30, 46], objets: 'depart:3 aide:eau@5 coquillage<20 crabe:17 piece:8*4 roi:24 dent<34 fanal:32 baril:28 piece:25*4 coquillage<43 crabe:39 grenouille:48 etoile<56 piece:50*4 roi:59 aide:echelle@63 potion:47' },
  ], { decor: ['cabines', 'cale', 'cale'], ambiance: 4, vague: 20, eau: { delai: 22, parPont: 50 } }),

  // 5. La Sorcière dans l'orage : la seconde carte du jeu Java, qui penche d'un bord à l'autre
  () => construire(50, [
    { trous: [[9, 3], [33, 3]], echelles: [27], objets: 'aide:gite@4 dent<16 grenouille:19 etoile<25 porte:30 piece:13*3 totem<44 baril:38 roi:41 coffre:47 piece:39*3', hautes: [10, 34] },
    { trous: [[20, 3]], echelles: [32], objets: 'porte:1 fanal:12 canon>8 dent<16 etoile<30 grenouille:27 totem>33 baril:29 crabe:41 roi:44 porte:47 piece:36*4 coffre:4', hautes: [21] },
    { trous: [[7, 3], [29, 3]], echelles: [26, 36], objets: 'fanal:18 porte:11 roi:3 baril:14 dent<16 coquillage<24 etoile<38 canon<41 grenouille:44 porte:47 piece:33*4 potion:20', hautes: [8, 30] },
    { murs: [31], objets: 'coquillage>11 etoile<17 grenouille:21 dent>25 baril:15 piece:3*3 coffre:29 porte:47 coffre:35 crabe:40 roi:44 piece:41*4' },
  ], { decor: ['cabines', 'batterie', 'cale'], ambiance: 5, vague: 14, gite: true }),

  // 6. Le duel : deux ponts à remonter, puis la dunette
  () => construire(64, [
    { echelles: [4], objets: 'fanal:6 aide:boss@7 potion:9 boss<30 baril:16 baril:42 roi:59 porte:52 potion:50' },
    { echelles: [58], caisses: [[46, 1], [32, 1], [19, 1]], hautes: [46, 32, 19], objets: 'fanal:55 totem>41 dent>50 baril:44 crabe:48 piece:47*4 grenouille:38 canon>27 etoile>35 dent>30 fanal:33 piece:33*3 potion:34 roi:22 totem>12 etoile>16 baril:15 piece:20*4 porte:36' },
    { echelles: [7], caisses: [[21, 1], [35, 1], [48, 1]], hautes: [21, 35, 48], objets: 'depart:3 dent<15 crabe:18 piece:9*4 canon<30 baril:26 grenouille:24 etoile<33 piece:27*3 fanal:37 coquillage<43 dent<46 baril:40 roi:45 piece:41*3 totem<56 crabe:52 piece:50*4 porte:28 potion:38' },
    { caisses: [[14, 1], [36, 1]], hautes: [14, 36], objets: 'coquillage<20 etoile<30 crabe:26 piece:22*5 baril:33 dent<42 coffre:48 coffre:52 coffre:56 potion:60' },
  ], { decor: ['batterie', 'cabines', 'cale'], ambiance: 6, vague: 20 }),
]

/** Temps à battre pour la médaille du chrono, en secondes, galion par galion. */
export const CHRONOS = [55, 100, 90, 90, 75, 95]
