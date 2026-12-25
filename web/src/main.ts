import '@fontsource/pixelify-sans/400.css'
import '@fontsource/pixelify-sans/500.css'
import '@fontsource/pixelify-sans/600.css'
import '@fontsource/pixelify-sans/700.css'
import './style.css'
import { chargerAtlas, ecrire, poser, toile, type Ctx } from './rendu/atlas'
import { iris } from './rendu/hud'
import { barreMedailles, capsules, dessinMedaille } from './rendu/pictos'
import { ART, Scene } from './rendu/scene'
import { OUVERTURE, Titre } from './rendu/titre'
import { CASE } from './sim/collisions'
import { ameliorer, Greffier, MEDAILLES, medailles, relire, type Record1 } from './sim/defis'
import { ANNONCE_PORTE, MAJ_PAR_SECONDE, Monde, type Evenement } from './sim/monde'
import { CHRONOS, NIVEAUX, type Aide } from './sim/niveaux'
import { Son } from './son'
import { TEXTES, type Langue, type Manette } from './textes'

const PAS = 1000 / MAJ_PAR_SECONDE
type Etat = 'titre' | 'ouverture' | 'jeu' | 'pause' | 'niveauFini' | 'victoire' | 'defaite'

const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E
const canvas = $<HTMLCanvasElement>('jeu')
const g = canvas.getContext('2d', { alpha: false })! as Ctx
const toileHud = $<HTMLCanvasElement>('hud')
const gHud = toileHud.getContext('2d')! as Ctx
const ecran = $('ecran')
const tactile = $('tactile')
const boutonPause = $<HTMLButtonElement>('pause')
const consigne = $('consigne')
const carton = $('carton')
const annonce = $('annonce')
const auDoigt = matchMedia('(pointer: coarse)')
const calme = matchMedia('(prefers-reduced-motion: reduce)')

// --- Réglages gardés dans le navigateur ------------------------------------------------------

interface Reglages {
  langue: Langue
  musique: number
  effets: number
  secousses: boolean
  fantome: boolean
}
const reglages: Reglages = { langue: navigator.language.startsWith('fr') ? 'fr' : 'en', musique: 50, effets: 70, secousses: true, fantome: true }
try {
  Object.assign(reglages, JSON.parse(localStorage.getItem('drol') ?? '{}'))
} catch {
  // Stockage refusé ou illisible : on garde les valeurs par défaut
}

// --- Progression, gardée de la même façon ------------------------------------------------------

const progres: { atteint: number; records: Record<number, Record1> } = { atteint: 1, records: {} }
try {
  Object.assign(progres, JSON.parse(localStorage.getItem('drol-progres') ?? '{}'))
} catch {
  // Sans sauvegarde lisible, la partie commence au premier galion
}
progres.atteint = Math.max(1, Math.min(NIVEAUX.length, Math.floor(Number(progres.atteint)) || 1))
if (typeof progres.records !== 'object' || !progres.records) progres.records = {}
function sauver(): void {
  try {
    localStorage.setItem('drol-progres', JSON.stringify(progres))
  } catch {
    // Sans stockage, la progression dure le temps de la page
  }
}
const cleSillage = (n: number) => `drol-sillage-${n}`
const lireSillage = (n: number) => {
  try {
    return relire(localStorage.getItem(cleSillage(n)))
  } catch {
    return null
  }
}
const duree = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

const options = { secousses: true, calme: false, reste: '', chef: '', fantome: true }
const son = new Son()
let T = TEXTES[reglages.langue]

function appliquer(): void {
  T = TEXTES[reglages.langue]
  document.documentElement.lang = reglages.langue
  document.title = T.titrePage
  canvas.setAttribute('aria-label', T.carte)
  boutonPause.setAttribute('aria-label', T.pause)
  options.secousses = reglages.secousses
  options.calme = calme.matches
  options.reste = T.reste
  options.chef = T.chef
  options.fantome = reglages.fantome
  son.regler(reglages.musique / 100, reglages.effets / 100)
  for (const b of tactile.querySelectorAll('button')) b.setAttribute('aria-label', T[b.dataset.action === 'haut' ? 'sauter' : (b.dataset.action as Exclude<Action, 'haut'>)])
  try {
    localStorage.setItem('drol', JSON.stringify(reglages))
  } catch {
    // Sans stockage, les réglages durent le temps de la page
  }
}

// --- État de la partie -------------------------------------------------------------------------

let etat: Etat = 'titre'
let titre: Titre
let scene: Scene | null = null
let monde: Monde | null = null
let numero = 1
let scoreEntree = 0
let finDepuis = 0
let porteSonnee = false
let nouveauRecord = false
let gagnees: Record<string, boolean> = {}
let greffier: Greffier | null = null
let mains: Manette = auDoigt.matches ? 'doigt' : 'clavier'
/** Consignes déjà lues, une fois pour toutes. */
const lues = new Set<Aide>()
let finConsigne = 0

function aller(e: Etat): void {
  etat = e
  dimensionner()
  boutonPause.hidden = e !== 'jeu'
  toileHud.hidden = e === 'titre' || e === 'ouverture'
  tactile.hidden = e !== 'jeu' || !auDoigt.matches
  if (e !== 'jeu') consigne.hidden = carton.hidden = true
  mesurerBas()
  lacher()
  ecran.className = e === 'pause' || e === 'niveauFini' || e === 'victoire' || e === 'defaite' ? 'voile' : ''
  menu()
}

function lancer(n: number, score: number): void {
  numero = n
  scoreEntree = score
  const niveau = NIVEAUX[n - 1]!()
  monde = new Monde(niveau, score)
  scene = new Scene(monde, niveau, n, options)
  scene.sillage = lireSillage(n)
  greffier = new Greffier(monde)
  finDepuis = 0
  porteSonnee = false
  nouveauRecord = false
  consigne.hidden = true
  finConsigne = 0
  void son.jouerPiste(n % 2 ? 'level1' : 'level2')
  annonce.textContent = `${T.navires[n - 1]![0]}. ${T.sauves(monde.aSauver)}`
  aller('jeu')
  const [nom, idee] = T.navires[n - 1]!
  carton.replaceChildren(el('small', {}, T.galion(n, NIVEAUX.length)), el('strong', {}, nom), el('span', {}, idee))
  carton.hidden = false
  finCarton = performance.now() + 2600
  ouvrirIris()
}

// --- D'un galion à l'autre : l'image se ferme sur le capitaine, puis s'ouvre sur le suivant ---------

const DUREE_IRIS = 420
let finCarton = 0
let passage: { ferme: boolean; t: number; puis: () => void } | null = null
function ouvrirIris(): void {
  passage = calme.matches ? null : { ferme: false, t: 0, puis: () => {} }
}
/** Ferme l'image avant `puis`. Sans partie derrière le menu, ou en mouvement réduit, rien à fermer. */
function quitterVers(puis: () => void): void {
  if (passage?.ferme) return
  if (!scene || calme.matches) return puis()
  ecran.className = ''
  ecran.replaceChildren()
  passage = { ferme: true, t: 0, puis }
}

/** Repart du dernier fanal allumé, avec l'équipage déjà sauvé. */
function reprendre(): void {
  monde!.reprendre()
  finDepuis = 0
  void son.jouerPiste(numero % 2 ? 'level1' : 'level2')
  aller('jeu')
  ouvrirIris()
}

/** Affiche une consigne quand le capitaine arrive à l'endroit où elle sert. */
function conseiller(m: Monde): void {
  if (finConsigne && performance.now() > finConsigne) {
    consigne.hidden = true
    finConsigne = 0
    mesurerBas()
  }
  if (finCarton && performance.now() > finCarton) {
    carton.hidden = true
    finCarton = 0
  }
  const j = m.joueur
  const c = (j.x + j.l / 2) / CASE
  const e = Math.floor((j.y + j.h - 2) / CASE / 4)
  for (const a of m.niveau.aides) {
    if (lues.has(a.cle) || Math.floor(a.y / CASE / 4) !== e || Math.abs(a.x / CASE + 0.5 - c) > 2.5) continue
    lues.add(a.cle)
    consigne.replaceChildren(...capsules(T.aides[a.cle], mains, T.touches, pinceau))
    consigne.hidden = false
    mesurerBas()
    finConsigne = performance.now() + 5200
    return
  }
}

function jouer(): void {
  son.reveiller()
  if (calme.matches || progres.atteint > 1) return lancer(progres.atteint, 0)
  titre.ouvert = 0
  son.planches()
  aller('ouverture')
}

function auTitre(): void {
  canvas.style.transform = ''
  scene = monde = null
  titre.ouvert = -1
  void son.jouerPiste('menu')
  aller('titre')
}

function sonner(e: Evenement): void {
  switch (e.type) {
    case 'saut': return void son.jouer('jump', 0.7)
    case 'atterrissage': return son.atterrir(scene!.mouille(e.y * ART))
    case 'coup': return void son.jouer(({ un: 'attack1', deux: 'attack2', trois: 'attack3', air: 'attack2', charge: 'attack3', plongeon: 'attack1' } as const)[e.coup!])
    case 'vaincu':
      if (e.serie! > 1) son.serie(e.serie!)
      return son.choc()
    case 'touche': case 'rebond': return son.choc()
    case 'pare': return son.parade()
    case 'esquive': return son.esquive()
    case 'annonce': return son.alerte()
    case 'tir': return e.espece === 'canon' ? son.canon() : son.tir()
    case 'impact': return son.pas()
    case 'meche': return son.meche()
    case 'explosion': return son.explosion()
    case 'piece': return son.piece()
    case 'coffre': return son.coffre()
    case 'potion': case 'chargePrete': return son.bienfait()
    case 'fanal': return son.bienfait(330)
    case 'gite': return son.grincer()
    case 'eau': case 'noyade': case 'remontee': return son.vagues()
    case 'boss': return son.chef()
    case 'blesse': return void son.jouer('touche')
    case 'mort': return void son.jouer('die')
    case 'defaite': return void son.jouer('gameover')
    case 'sauvetage':
      annonce.textContent = T.sauves(monde!.aSauver)
      return void son.jouer('sauvetage')
    case 'finNiveau': return noter()
    case 'apparition': case 'retombe': return son.pas()
  }
}

/** Galion fini : ouvre le suivant et garde le meilleur temps. */
function noter(): void {
  void son.jouer('lvlcompleted')
  const m = monde!
  const temps = m.maj / MAJ_PAR_SECONDE
  const ancien = progres.records[numero]
  nouveauRecord = !!ancien && temps < ancien.temps
  const avant = medailles(ancien, numero)
  progres.records[numero] = ameliorer(ancien, { temps, butin: m.butin, total: m.butinTotal, debout: m.chutes === 0 })
  const apres = medailles(progres.records[numero], numero)
  gagnees = Object.fromEntries(MEDAILLES.map((k) => [k, apres[k] && !avant[k]]))
  if (!ancien || nouveauRecord || !lireSillage(numero)) {
    try {
      localStorage.setItem(cleSillage(numero), JSON.stringify(greffier!.trace))
    } catch {
      // Stockage plein ou refusé : le galion se rejoue sans fantôme
    }
  }
  progres.atteint = Math.max(progres.atteint, Math.min(NIVEAUX.length, numero + 1))
  sauver()
}

// --- Menus ------------------------------------------------------------------------------------

type Enfant = Node | string
function el<K extends keyof HTMLElementTagNameMap>(nom: K, attributs: Record<string, string> = {}, ...enfants: Enfant[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(nom)
  for (const [k, v] of Object.entries(attributs)) e.setAttribute(k, v)
  e.append(...enfants)
  return e
}

function bouton(mot: string, agir: () => void, classe = ''): HTMLButtonElement {
  const b = el('button', { type: 'button', class: `bouton ${classe}`.trim() }, mot)
  b.addEventListener('click', () => {
    son.reveiller()
    agir()
  })
  return b
}

function montrer(e: HTMLElement): void {
  ecran.replaceChildren(e)
  e.querySelector<HTMLElement>('button, input')?.focus({ preventScroll: true, focusVisible: false } as FocusOptions)
}

const DEPOT = 'https://github.com/yanimohellebi26/DROL-GAME'

function menuReglages(retour: () => void): void {
  const curseur = (mot: string, cle: 'musique' | 'effets') => {
    const i = el('input', { type: 'range', min: '0', max: '100', step: '10', value: String(reglages[cle]) })
    i.addEventListener('input', () => {
      son.reveiller()
      reglages[cle] = Number(i.value)
      appliquer()
    })
    i.addEventListener('change', () => cle === 'effets' && void son.jouer('sauvetage'))
    return el('label', { class: 'reglage' }, mot, i)
  }
  const bascule = (mot: string, cle: 'secousses' | 'fantome') => {
    const b = bouton(reglages[cle] ? T.oui : T.non, () => {
      reglages[cle] = !reglages[cle]
      appliquer()
      b.textContent = reglages[cle] ? T.oui : T.non
      b.setAttribute('aria-pressed', String(reglages[cle]))
    })
    b.setAttribute('aria-pressed', String(reglages[cle]))
    b.setAttribute('aria-label', mot)
    return el('div', { class: 'reglage' }, el('span', {}, mot), b)
  }
  montrer(
    el('section', { class: 'panneau' },
      el('h2', {}, T.reglages),
      curseur(T.musique, 'musique'),
      curseur(T.effets, 'effets'),
      bascule(T.secousses, 'secousses'),
      bascule(T.fantome, 'fantome'),
      el('div', { class: 'actions' }, bouton(T.retour, retour)),
    ),
  )
}

function menuCredits(): void {
  montrer(
    el('section', { class: 'panneau' },
      el('h2', {}, T.credits),
      ...T.creditsTexte.map((l) => el('p', {}, l)),
      el('p', {}, el('a', { href: DEPOT, rel: 'noopener' }, T.source)),
      el('div', { class: 'actions' }, bouton(T.retour, menu)),
    ),
  )
}

function menuGalions(): void {
  const acquis = NIVEAUX.map((_, i) => medailles(progres.records[i + 1], i + 1))
  const compte = acquis.reduce((n, a) => n + MEDAILLES.filter((k) => a[k]).length, 0)
  montrer(
    el('section', { class: 'panneau galions' },
      el('h2', {}, T.galions),
      el('p', { class: 'compte' }, T.medailles(compte, NIVEAUX.length * MEDAILLES.length)),
      el('ol', {}, ...NIVEAUX.map((_, i) => {
        const [nom, idee] = T.navires[i]!
        const r = progres.records[i + 1]
        const ouvert = i < progres.atteint
        const b = bouton('', () => quitterVers(() => lancer(i + 1, 0)))
        b.append(el('span', { class: 'entete' }, el('strong', {}, nom), ...(ouvert ? [barreMedailles(acquis[i]!, T.medailles(MEDAILLES.filter((k) => acquis[i]![k]).length, MEDAILLES.length))] : [])), el('span', {}, ouvert ? idee : T.ferme), el('small', {}, r ? T.record(duree(r.temps), `${r.butin}/${r.total}`) : ''))
        b.disabled = !ouvert
        return el('li', {}, b)
      })),
      el('div', { class: 'actions' }, bouton(T.retour, menu)),
    ),
  )
}

/** Les trois médailles du galion : gagnées, à gagner, ou gagnées à l'instant. */
function recompenses(): HTMLElement {
  const a = medailles(progres.records[numero], numero)
  const noms = { butin: T.medaille.butin, debout: T.medaille.debout, chrono: T.medaille.chrono(duree(CHRONOS[numero - 1]!)) }
  return el('ul', { class: 'medailles' }, ...MEDAILLES.map((k) => el('li', { class: `${a[k] ? 'acquise' : ''} ${gagnees[k] ? 'neuve' : ''}`.trim() },
    dessinMedaille(k, a[k]), el('span', {}, noms[k]), el('span', { class: 'invisible' }, a[k] ? T.obtenue : T.aGagner))))
}

/** Rappel des commandes, avec les touches dessinées. */
function rappel(): HTMLElement {
  return el('ul', { class: 'commandes' }, ...T.commandes.map(([t, quoi]) => el('li', {}, el('span', {}, ...capsules(t, mains, T.touches, pinceau)), el('span', {}, quoi))))
}

/** Bilan d'un galion : temps, équipage, butin, défaites et score. */
function bilan(): HTMLElement {
  const m = monde!
  const t = m.maj / MAJ_PAR_SECONDE
  const lignes: [string, string][] = [
    [T.temps, duree(t)],
    [T.equipage, `${m.equipage.length - m.aSauver}/${m.equipage.length}`],
    [T.butin, `${m.butin}/${m.butinTotal}`],
    [T.chutes, String(m.chutes)],
    [T.score, String(m.joueur.score)],
    [T.serie, String(m.serieMax)],
  ]
  const r = progres.records[numero]
  if (r) lignes.push([nouveauRecord ? T.nouveau : T.meilleur, duree(r.temps)])
  return el('div', {},
    recompenses(),
    el('dl', { class: 'bilan' }, ...lignes.map(([a, b]) => el('div', {}, el('dt', {}, a), el('dd', {}, b)))))
}

function enseigne(): HTMLHeadingElement {
  const [c, k] = toile(46, 12)
  ecrire(k, 'DROL', 1, 0, 1, 11)
  c.setAttribute('role', 'img')
  c.setAttribute('aria-label', 'DROL')
  return el('h1', {}, c)
}

function menu(): void {
  const panneau = (h: string, p: string, ...reste: Enfant[]) => montrer(el('section', { class: 'panneau' }, el('h2', {}, h), ...(p ? [el('p', {}, p)] : []), ...reste))
  switch (etat) {
    case 'titre':
      return montrer(
        el('section', { class: 'titre' },
          enseigne(),
          el('p', { class: 'accroche' }, T.accroche),
          el('nav', {},
            bouton(progres.atteint > 1 ? T.continuer(T.navires[progres.atteint - 1]![0]) : T.jouer, jouer, progres.atteint > 1 ? 'principal long' : 'principal'),
            ...(progres.atteint > 1 ? [bouton(T.galions, menuGalions, 'large')] : []),
            bouton(T.reglages, () => menuReglages(menu)),
            bouton(T.credits, menuCredits),
            bouton(T.langue, () => {
              reglages.langue = reglages.langue === 'fr' ? 'en' : 'fr'
              appliquer()
              menu()
            }),
            el('a', { class: 'bouton', href: DEPOT, rel: 'noopener' }, T.source),
          ),
        ),
      )
    case 'pause':
      return panneau(T.pause, '', ...(mains === 'doigt' ? [] : [rappel()]), el('div', { class: 'actions' },
        bouton(T.reprendre, () => aller('jeu')),
        bouton(T.recommencer, () => quitterVers(() => lancer(numero, scoreEntree))),
        bouton(T.reglages, () => menuReglages(menu)),
        bouton(T.quitter, auTitre),
      ))
    case 'niveauFini':
      return panneau(T.fini(T.navires[numero - 1]![0]), '', bilan(), el('div', { class: 'actions' },
        bouton(T.suivant(T.navires[numero]![0]), () => quitterVers(() => lancer(numero + 1, monde!.joueur.score))),
        bouton(T.rejouer, () => quitterVers(() => lancer(numero, scoreEntree))),
        bouton(T.quitter, auTitre),
      ))
    case 'victoire':
      return panneau(T.victoire, T.victoireTexte, bilan(), el('div', { class: 'actions' }, bouton(T.galions, menuGalions), bouton(T.quitter, auTitre)))
    case 'defaite':
      return panneau(T.defaite, T.defaiteTexte(monde!.aSauver), el('div', { class: 'actions' },
        bouton(T.reessayer, reprendre), bouton(T.recommencer, () => quitterVers(() => lancer(numero, scoreEntree))), bouton(T.quitter, auTitre)))
    default:
      ecran.replaceChildren()
  }
}

// --- Commandes : clavier et doigts --------------------------------------------------------------

type Action = 'gauche' | 'droite' | 'haut' | 'bas' | 'sauter' | 'frapper' | 'esquiver'
const TOUCHES: Record<string, Action> = {
  ArrowLeft: 'gauche', KeyA: 'gauche', ArrowRight: 'droite', KeyD: 'droite', ArrowDown: 'bas', KeyS: 'bas',
  ArrowUp: 'haut', KeyW: 'haut', Space: 'sauter', KeyX: 'frapper', KeyJ: 'frapper', Enter: 'frapper',
  KeyC: 'esquiver', KeyK: 'esquiver', ShiftLeft: 'esquiver', ShiftRight: 'esquiver',
}
const tenues = new Map<string, Action>()

function commander(): void {
  if (!monde) return
  const t = new Set(tenues.values())
  monde.commandes = { gauche: t.has('gauche'), droite: t.has('droite'), haut: t.has('haut'), bas: t.has('bas'), saut: t.has('sauter'), frappe: t.has('frapper') }
}
function appuyer(source: string, a: Action): void {
  if (monde && tenues.get(source) !== a) {
    if (a === 'frapper') monde.frapper()
    else if (a === 'esquiver') monde.esquiver()
    else if (a === 'sauter') monde.sauter()
    else if (a === 'haut') monde.monter()
  }
  tenues.set(source, a)
  commander()
}
function relacher(source: string): void {
  tenues.delete(source)
  commander()
}
function lacher(): void {
  tenues.clear()
  tactile.querySelectorAll('.enfonce').forEach((b) => b.classList.remove('enfonce'))
  commander()
}

addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (e.repeat) return
    if (etat === 'jeu') aller('pause')
    else if (etat === 'pause' && !passage?.ferme) aller('jeu')
    return
  }
  if (passage?.ferme) return e.preventDefault()
  if (etat === 'jeu') {
    const a = TOUCHES[e.code]
    if (!a) return
    mains = 'clavier'
    e.preventDefault()
    son.reveiller()
    if (!e.repeat) appuyer(e.code, a)
    return
  }
  // Dans un menu, haut et bas passent d'un choix à l'autre
  if ((e.code === 'ArrowDown' || e.code === 'ArrowUp') && parcourir(e.code === 'ArrowDown' ? 1 : -1)) e.preventDefault()
})
function parcourir(pas: number): boolean {
  const choix = [...ecran.querySelectorAll<HTMLElement>('button:not(:disabled), input, a')]
  if (!choix.length) return false
  const i = choix.indexOf(document.activeElement as HTMLElement)
  choix[(i + pas + choix.length) % choix.length]!.focus()
  return true
}

/** Manette, disposition standard : croix ou stick, A saute, X frappe, B et gâchettes esquivent, Start met en pause. */
let boutonsAvant = new Set<string>()
function lireManette(): void {
  const m = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard')
  const b = new Set<string>()
  if (m) {
    const tenu = (...n: number[]) => n.some((i) => m.buttons[i]?.pressed)
    const [x = 0, y = 0] = m.axes
    if (tenu(14) || x < -0.4) b.add('gauche')
    if (tenu(15) || x > 0.4) b.add('droite')
    if (tenu(12) || y < -0.6) b.add('haut')
    if (tenu(13) || y > 0.6) b.add('bas')
    if (tenu(0)) b.add('sauter')
    if (tenu(2, 3)) b.add('frapper')
    if (tenu(1, 5, 7)) b.add('esquiver')
    if (tenu(9)) b.add('start')
  }
  const neuf = (n: string) => b.has(n) && !boutonsAvant.has(n)
  if (b.size) son.reveiller()
  if (passage?.ferme) b.clear()
  if (neuf('start') && (etat === 'jeu' || etat === 'pause')) aller(etat === 'jeu' ? 'pause' : 'jeu')
  else if (etat === 'jeu') {
    for (const a of ['gauche', 'droite', 'haut', 'bas', 'sauter', 'frapper', 'esquiver'] as const) {
      const source = `manette/${a}`
      if (neuf(a)) {
        mains = 'manette'
        // Le stick poussé vers le haut prend l'échelle ; seul A fait sauter
        if (a === 'haut') {
          tenues.set(source, a)
          commander()
        } else appuyer(source, a)
      } else if (!b.has(a) && tenues.has(source)) relacher(source)
    }
  } else if (neuf('bas') || neuf('droite')) parcourir(1)
  else if (neuf('haut') || neuf('gauche')) parcourir(-1)
  else if (neuf('sauter')) (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('#ecran button, #ecran a')?.click()
  boutonsAvant = b
}
addEventListener('keyup', (e) => relacher(e.code))
const interrompre = () => etat === 'jeu' && aller('pause')
addEventListener('blur', interrompre)
document.addEventListener('visibilitychange', () => document.hidden && interrompre())
boutonPause.addEventListener('click', () => aller('pause'))

function pinceau(action: Action): HTMLCanvasElement {
  const [c, k] = toile(28, 28)
  if (action === 'frapper') {
    // Touche A du pack, dont la lettre laisse place à un sabre
    poser(k, 'touches', 4, 0, 0)
    k.fillStyle = '#93a0a7'
    k.fillRect(6, 5, 16, 16)
    for (let i = 0; i < 11; i++) {
      k.fillStyle = '#33323d'
      k.fillRect(9 + i, 14 - i, 4, 4)
    }
    for (let i = 0; i < 11; i++) {
      k.fillStyle = '#eaf2e3'
      k.fillRect(10 + i, 15 - i, 2, 2)
    }
    k.fillStyle = '#33323d'
    k.fillRect(7, 13, 4, 2)
    k.fillRect(12, 17, 2, 4)
    k.fillStyle = '#b0735a'
    k.fillRect(7, 18, 3, 3)
  } else if (action === 'esquiver') {
    // Même touche, avec une botte et sa trace de vitesse
    poser(k, 'touches', 4, 0, 0)
    k.fillStyle = '#93a0a7'
    k.fillRect(6, 5, 16, 16)
    k.fillStyle = '#33323d'
    for (const [x, y, l, h] of [[12, 5, 8, 10], [11, 12, 13, 8], [5, 8, 5, 2], [4, 13, 5, 2], [6, 18, 3, 2]] as const) k.fillRect(x, y, l, h)
    k.fillStyle = '#b0735a'
    k.fillRect(13, 6, 6, 9)
    k.fillRect(12, 13, 11, 4)
    k.fillStyle = '#eaf2e3'
    k.fillRect(12, 17, 11, 2)
  } else {
    // La flèche du pack se confond avec sa touche : la même, claire et cernée
    poser(k, 'touches', 4, 0, 0)
    k.fillStyle = '#93a0a7'
    k.fillRect(6, 5, 16, 16)
    const [sx, sy] = ({ gauche: [-1, 0], droite: [1, 0], haut: [0, -1], sauter: [0, -1], bas: [0, 1] } as const)[action]
    for (const [teinte, d] of [['#33323d', 1], ['#eaf2e3', 0]] as const) {
      k.fillStyle = teinte
      for (let i = -7; i <= 6; i++) {
        // Hampe derrière, pointe devant
        const r = (i < 0 ? 2 : 6 - i) + d
        const [de, long] = [13.5 + i * (sx || sy) - 0.5 - d, 1 + 2 * d]
        if (sx) k.fillRect(de, 13 - r, long, r * 2 + 1)
        else k.fillRect(13 - r, de, r * 2 + 1, long)
      }
    }
  }
  return c
}

function poserTactile(): void {
  const groupe = (...actions: Action[]) =>
    el('div', {}, ...actions.map((a) => {
      const b = el('button', { type: 'button', 'data-action': a }, pinceau(a))
      b.addEventListener('contextmenu', (e) => e.preventDefault())
      return b
    }))
  // Au doigt, la flèche du haut sert à la fois à sauter et à prendre une échelle
  tactile.append(groupe('gauche', 'bas', 'droite'), groupe('esquiver', 'frapper', 'haut'))
  // Un doigt peut glisser d'un bouton à l'autre sans se lever
  const suivre = (e: PointerEvent) => {
    const id = `doigt${e.pointerId}`
    const b = e.type === 'pointerup' || e.type === 'pointercancel' ? null : (document.elementFromPoint(e.clientX, e.clientY)?.closest('#tactile button') as HTMLElement | null)
    const a = b?.dataset.action as Action | undefined
    if (tenues.get(id) !== a) {
      relacher(id)
      if (a) appuyer(id, a)
    }
    const actives = new Set(tenues.values())
    tactile.querySelectorAll<HTMLElement>('button').forEach((x) => x.classList.toggle('enfonce', actives.has(x.dataset.action as Action)))
  }
  tactile.addEventListener('pointerdown', (e) => {
    mains = 'doigt'
    son.reveiller()
    ;(e.target as Element).releasePointerCapture?.(e.pointerId)
    suivre(e)
  })
  for (const t of ['pointermove', 'pointerup', 'pointercancel'] as const) addEventListener(t, (e) => e.pointerType !== 'mouse' && !tactile.hidden && suivre(e))
}

// --- Image et temps -------------------------------------------------------------------------------

let L = 0
let H = 0
/** Pixels de l'écran par pixel d'art : pour l'écran titre, pour la partie et pour l'interface. */
let kTitre = 1
let kJeu = 1
let kHud = 2
const HAUTEUR_CAPITAINE = 28

/** Donne à une toile la taille de l'écran en pixels d'art, chacun couvrant k x k pixels. */
function tailler(c: HTMLCanvasElement, k: number, l: number, h: number, d: number): [number, number] {
  const [x, y] = [Math.ceil(l / k), Math.ceil(h / k)]
  if (c.width !== x || c.height !== y) {
    c.width = x
    c.height = y
  }
  c.style.width = `${(x * k) / d}px`
  c.style.height = `${(y * k) / d}px`
  c.getContext('2d')!.imageSmoothingEnabled = false
  return [x, y]
}

/** Hauteur que les boutons tactiles ou la consigne prennent en bas, en pixels de page. */
let basPris = 0
function mesurerBas(): void {
  basPris = 0
  for (const e of [tactile, consigne]) {
    if (e.hidden) continue
    const r = e.getBoundingClientRect()
    if (r.top > innerHeight / 2) basPris = Math.max(basPris, innerHeight - r.top + 4)
  }
}

function dimensionner(): void {
  mesurerBas()
  const d = devicePixelRatio || 1
  const [l, h] = [Math.round(innerWidth * d), Math.round(innerHeight * d)]
  // Titre : le galion entier doit tenir à côté du menu, ou dans la largeur en portrait
  const menu = l > h ? (innerHeight <= 480 ? 300 : 380) * d : 0
  const visee = innerHeight < 500 ? 262 : innerHeight < 700 ? 300 : 340
  kTitre = Math.max(1, Math.min(Math.floor(h / visee), Math.floor(l / 360), Math.floor((l - menu) / 448)))
  // Partie : le capitaine mesure au moins 60 px sur un téléphone couché, 90 px sur 900 px de haut
  const vu = 60 + Math.max(0, innerHeight - 390) * (30 / 510)
  kJeu = Math.max(1, Math.min(Math.ceil((vu / HAUTEUR_CAPITAINE) * d - 0.01), Math.floor(l / 190)))
  kHud = Math.max(1, Math.round((Math.min(innerWidth, innerHeight) < 500 ? 1.5 : innerHeight < 1200 ? 2 : 3) * d))
  ;[L, H] = tailler(canvas, etat === 'titre' || etat === 'ouverture' ? kTitre : kJeu, l, h, d)
  tailler(toileHud, kHud, l, h, d)
}

let avant = 0
let reste = 0
function image(t: number): void {
  requestAnimationFrame(image)
  const dt = Math.min(100, t - avant)
  avant = t
  lireManette()
  if (etat === 'titre' || etat === 'ouverture') {
    titre.animer(dt)
    titre.dessiner(g, L, H, calme.matches, kJeu / kTitre)
    if (etat === 'ouverture' && titre.ouvert >= OUVERTURE - 420) {
      lancer(1, 0)
      passage = null // la caméra est déjà entrée dans la coque
    }
    return
  }
  const s = scene!
  const m = monde!
  if (etat === 'jeu') {
    let libre = dt
    if (s.arret > 0) {
      const pris = Math.min(s.arret, libre)
      s.arret -= pris
      libre -= pris
    }
    reste += libre
    while (reste >= PAS && s.arret <= 0) {
      reste -= PAS
      s.memoriser()
      m.avancer()
      greffier!.suivre(m)
      for (const e of m.evenements.splice(0)) {
        s.recevoir(e)
        sonner(e)
      }
      if (m.avantVague > ANNONCE_PORTE || !m.portes.length) porteSonnee = false
      else if (!porteSonnee) {
        porteSonnee = true
        son.porte()
      }
      if (m.issue !== 'enCours') break
    }
    if (s.arret > 0) reste = Math.min(reste, PAS)
    conseiller(m)
    s.animer(dt)
    s.cadrer(L, H, dt, Math.min(1, reste / PAS))
    if (m.issue !== 'enCours') {
      // Le dernier sauvé a le temps d'arriver au canot
      finDepuis += dt
      reste = 0
      if (finDepuis > (m.issue === 'gagne' ? (numero === NIVEAUX.length ? 2600 : 1700) : 500)) aller(m.issue === 'perdu' ? 'defaite' : numero < NIVEAUX.length ? 'niveauFini' : 'victoire')
    }
  } else s.cadrer(L, H, 0)
  s.dessiner(g, L, H, m.issue === 'enCours' ? Math.min(1, reste / PAS) : 1, {
    g: gHud, L: toileHud.width, H: toileHud.height, f: kJeu / kHud, bord: Math.ceil((66 * (devicePixelRatio || 1)) / kHud),
    bas: Math.ceil((basPris * (devicePixelRatio || 1)) / kHud),
  })
  if (passage) {
    const p = passage
    p.t += dt
    const k = Math.min(1, p.t / DUREE_IRIS)
    const [x, y] = s.centre.map((v) => (v * kJeu) / kHud) as [number, number]
    const [l, h] = [toileHud.width, toileHud.height]
    const grand = Math.hypot(Math.max(x, l - x), Math.max(y, h - y))
    iris(gHud, l, h, x, y, grand * (p.ferme ? (1 - k) ** 2 : k * k))
    if (k === 1) {
      passage = null
      p.puis()
      return
    }
  }
  // Le pont penche pour de bon, l'interface reste droite
  const angle = options.calme ? 0 : Math.round(s.penche * 24) / 16
  const pose = angle ? `rotate(${angle}deg) scale(1.05)` : ''
  if (canvas.style.transform !== pose) canvas.style.transform = pose
}

async function demarrer(): Promise<void> {
  await chargerAtlas()
  titre = new Titre(NIVEAUX[0]!())
  poserTactile()
  appliquer()
  addEventListener('resize', dimensionner)
  auDoigt.addEventListener('change', () => {
    tactile.hidden = etat !== 'jeu' || !auDoigt.matches
    mesurerBas()
  })
  calme.addEventListener('change', appliquer)
  void son.jouerPiste('menu')
  addEventListener('pointerdown', () => son.reveiller(), { once: true })
  aller('titre')
  requestAnimationFrame((t) => {
    avant = t
    image(t)
  })
}

// Lecture seule, pour le test qui joue la partie dans un vrai navigateur (e2e/partie.mjs)
Object.defineProperty(window, '__drol', {
  get: () => ({ etat, numero, monde, scene, aller, lancer }),
})

void demarrer()
