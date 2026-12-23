import '@fontsource/pixelify-sans/400.css'
import '@fontsource/pixelify-sans/500.css'
import '@fontsource/pixelify-sans/600.css'
import '@fontsource/pixelify-sans/700.css'
import './style.css'
import { chargerAtlas, ecrire, poser, toile, type Ctx } from './rendu/atlas'
import { EAU_CALE } from './rendu/navire'
import { ANNONCE, ART, Scene } from './rendu/scene'
import { OUVERTURE, Titre } from './rendu/titre'
import { lireNiveau, type Niveau } from './sim/collisions'
import { MAJ_PAR_SECONDE, Monde, type Evenement } from './sim/monde'
import { Son } from './son'
import { TEXTES, type Langue } from './textes'

const PAS = 1000 / MAJ_PAR_SECONDE
const NIVEAUX = 2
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
const annonce = $('annonce')
const auDoigt = matchMedia('(pointer: coarse)')
const calme = matchMedia('(prefers-reduced-motion: reduce)')

// --- Réglages gardés dans le navigateur ------------------------------------------------------

interface Reglages {
  langue: Langue
  musique: number
  effets: number
  secousses: boolean
}
const reglages: Reglages = { langue: navigator.language.startsWith('fr') ? 'fr' : 'en', musique: 50, effets: 70, secousses: true }
try {
  Object.assign(reglages, JSON.parse(localStorage.getItem('drol') ?? '{}'))
} catch {
  // Stockage refusé ou illisible : on garde les valeurs par défaut
}
const options = { secousses: true, calme: false, reste: '' }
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
  son.regler(reglages.musique / 100, reglages.effets / 100)
  for (const b of tactile.querySelectorAll('button')) b.setAttribute('aria-label', T[b.dataset.action as Action])
  try {
    localStorage.setItem('drol', JSON.stringify(reglages))
  } catch {
    // Sans stockage, les réglages durent le temps de la page
  }
}

// --- État de la partie -------------------------------------------------------------------------

let etat: Etat = 'titre'
let niveaux: Niveau[] = []
let titre: Titre
let scene: Scene | null = null
let monde: Monde | null = null
let numero = 1
let scoreEntree = 0
let finDepuis = 0
let porteSonnee = false
let consigneVue = false

function aller(e: Etat): void {
  etat = e
  dimensionner()
  boutonPause.hidden = e !== 'jeu'
  toileHud.hidden = e === 'titre' || e === 'ouverture'
  tactile.hidden = e !== 'jeu' || !auDoigt.matches
  if (e !== 'jeu') consigne.hidden = true
  lacher()
  ecran.className = e === 'pause' || e === 'niveauFini' || e === 'victoire' || e === 'defaite' ? 'voile' : ''
  menu()
}

function lancer(n: number, score: number): void {
  numero = n
  scoreEntree = score
  monde = new Monde(niveaux[n - 1]!, score)
  scene = new Scene(monde, niveaux[n - 1]!, n, options)
  finDepuis = 0
  porteSonnee = false
  void son.jouerPiste(n === 1 ? 'level1' : 'level2')
  annonce.textContent = T.sauves(monde.aSauver)
  aller('jeu')
  if (n === 1 && !consigneVue) {
    consigneVue = true
    consigne.textContent = auDoigt.matches ? T.aideTactile : `${T.aideClavier} ${T.aideTactile}`
    consigne.hidden = false
    setTimeout(() => (consigne.hidden = true), 7000)
  }
}

function jouer(): void {
  son.reveiller()
  if (calme.matches) return lancer(1, 0)
  titre.ouvert = 0
  son.planches()
  aller('ouverture')
}

function auTitre(): void {
  scene = monde = null
  titre.ouvert = -1
  void son.jouerPiste('menu')
  aller('titre')
}

function sonner(e: Evenement): void {
  switch (e.type) {
    case 'saut': return void son.jouer('jump', 0.7)
    case 'atterrissage': return son.atterrir(e.y * ART > EAU_CALE)
    case 'attaque': return void son.jouer((['attack1', 'attack2', 'attack3'] as const)[Math.floor(Math.random() * 3)]!)
    case 'crabeVaincu': return son.choc()
    case 'crabeAttaque': return son.pas()
    case 'blesse': return void son.jouer('touche')
    case 'mort': return void son.jouer('die')
    case 'defaite': return void son.jouer('gameover')
    case 'sauvetage':
      annonce.textContent = T.sauves(monde!.aSauver)
      return void son.jouer('sauvetage')
    case 'finNiveau': return void son.jouer('lvlcompleted')
    case 'apparition': return son.pas()
  }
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
  const secousses = bouton(reglages.secousses ? T.oui : T.non, () => {
    reglages.secousses = !reglages.secousses
    appliquer()
    secousses.textContent = reglages.secousses ? T.oui : T.non
    secousses.setAttribute('aria-pressed', String(reglages.secousses))
  })
  secousses.setAttribute('aria-pressed', String(reglages.secousses))
  secousses.setAttribute('aria-label', T.secousses)
  montrer(
    el('section', { class: 'panneau' },
      el('h2', {}, T.reglages),
      curseur(T.musique, 'musique'),
      curseur(T.effets, 'effets'),
      el('div', { class: 'reglage' }, el('span', {}, T.secousses), secousses),
      el('div', { class: 'actions' }, bouton(T.retour, retour)),
    ),
  )
}

function menuCredits(): void {
  montrer(
    el('section', { class: 'panneau' },
      el('h2', {}, T.credits),
      ...T.creditsTexte.map((l) => el('p', {}, l)),
      el('p', {}, el('a', { href: 'https://github.com/yanimohellebi26/DROL-GAME', rel: 'noopener' }, T.source)),
      el('div', { class: 'actions' }, bouton(T.retour, menu)),
    ),
  )
}

function enseigne(): HTMLHeadingElement {
  const [c, k] = toile(46, 12)
  ecrire(k, 'DROL', 1, 0, 1, 11)
  c.setAttribute('role', 'img')
  c.setAttribute('aria-label', 'DROL')
  return el('h1', {}, c)
}

function menu(): void {
  const total = () => el('p', { class: 'total' }, `${T.score} ${monde!.joueur.score}`)
  const panneau = (h: string, p: string, ...reste: Enfant[]) => montrer(el('section', { class: 'panneau' }, el('h2', {}, h), ...(p ? [el('p', {}, p)] : []), ...reste))
  switch (etat) {
    case 'titre':
      return montrer(
        el('section', { class: 'titre' },
          enseigne(),
          el('p', { class: 'accroche' }, T.accroche),
          el('nav', {},
            bouton(T.jouer, jouer, 'principal'),
            bouton(T.reglages, () => menuReglages(menu)),
            bouton(T.credits, menuCredits),
            bouton(T.langue, () => {
              reglages.langue = reglages.langue === 'fr' ? 'en' : 'fr'
              appliquer()
              menu()
            }),
          ),
        ),
      )
    case 'pause':
      return panneau(T.pause, '', el('div', { class: 'actions' },
        bouton(T.reprendre, () => aller('jeu')),
        bouton(T.recommencer, () => lancer(numero, scoreEntree)),
        bouton(T.reglages, () => menuReglages(menu)),
        bouton(T.quitter, auTitre),
      ))
    case 'niveauFini':
      return panneau(T.niveauFini, T.niveauFiniTexte, total(), el('div', { class: 'actions' }, bouton(T.suivant, () => lancer(numero + 1, monde!.joueur.score))))
    case 'victoire':
      return panneau(T.victoire, T.victoireTexte, total(), el('div', { class: 'actions' }, bouton(T.rejouer, () => lancer(1, 0)), bouton(T.quitter, auTitre)))
    case 'defaite':
      return panneau(T.defaite, T.defaiteTexte(monde!.aSauver), total(), el('div', { class: 'actions' }, bouton(T.reessayer, () => lancer(numero, scoreEntree)), bouton(T.quitter, auTitre)))
    default:
      ecran.replaceChildren()
  }
}

// --- Commandes : clavier et doigts --------------------------------------------------------------

type Action = 'gauche' | 'droite' | 'sauter' | 'frapper'
const TOUCHES: Record<string, Action> = {
  ArrowLeft: 'gauche', KeyA: 'gauche', ArrowRight: 'droite', KeyD: 'droite',
  ArrowUp: 'sauter', Space: 'sauter', KeyW: 'sauter', KeyX: 'frapper', KeyJ: 'frapper', Enter: 'frapper',
}
const tenues = new Map<string, Action>()

function commander(): void {
  if (!monde) return
  const t = new Set(tenues.values())
  monde.commandes = { gauche: t.has('gauche'), droite: t.has('droite'), saut: t.has('sauter') }
}
function appuyer(source: string, a: Action): void {
  if (a === 'frapper' && !tenues.has(source)) monde?.frapper()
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
    else if (etat === 'pause') aller('jeu')
    return
  }
  if (etat === 'jeu') {
    const a = TOUCHES[e.code]
    if (!a) return
    e.preventDefault()
    son.reveiller()
    if (!e.repeat) appuyer(e.code, a)
    return
  }
  // Dans un menu, haut et bas passent d'un choix à l'autre
  if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
    const choix = [...ecran.querySelectorAll<HTMLElement>('button, input, a')]
    if (!choix.length) return
    e.preventDefault()
    const i = choix.indexOf(document.activeElement as HTMLElement)
    choix[(i + (e.code === 'ArrowDown' ? 1 : -1) + choix.length) % choix.length]!.focus()
  }
})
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
  } else poser(k, 'touches', { gauche: 2, droite: 3, sauter: 1 }[action], 0, 0)
  return c
}

function poserTactile(): void {
  const groupe = (...actions: Action[]) =>
    el('div', {}, ...actions.map((a) => {
      const b = el('button', { type: 'button', 'data-action': a }, pinceau(a))
      b.addEventListener('contextmenu', (e) => e.preventDefault())
      return b
    }))
  tactile.append(groupe('gauche', 'droite'), groupe('frapper', 'sauter'))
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

function dimensionner(): void {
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
  if (etat === 'titre' || etat === 'ouverture') {
    titre.animer(dt)
    titre.dessiner(g, L, H, calme.matches, kJeu / kTitre)
    if (etat === 'ouverture' && titre.ouvert >= OUVERTURE - 420) lancer(1, 0)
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
      for (const e of m.evenements.splice(0)) {
        s.recevoir(e)
        sonner(e)
      }
      if (m.avantVague > ANNONCE) porteSonnee = false
      else if (!porteSonnee) {
        porteSonnee = true
        son.porte()
      }
      if (m.issue !== 'enCours') break
    }
    if (s.arret > 0) reste = Math.min(reste, PAS)
    s.animer(dt)
    s.cadrer(L, H, dt, Math.min(1, reste / PAS))
    if (m.issue !== 'enCours') {
      // Le dernier sauvé a le temps d'arriver au canot
      finDepuis += dt
      reste = 0
      if (finDepuis > (m.issue === 'gagne' ? 1700 : 500)) aller(m.issue === 'perdu' ? 'defaite' : numero < NIVEAUX ? 'niveauFini' : 'victoire')
    }
  } else s.cadrer(L, H, 0)
  s.dessiner(g, L, H, m.issue === 'enCours' ? Math.min(1, reste / PAS) : 1, {
    g: gHud, L: toileHud.width, H: toileHud.height, f: kJeu / kHud, bord: Math.ceil((66 * (devicePixelRatio || 1)) / kHud),
  })
}

async function charger(n: number): Promise<Niveau> {
  const i = new Image()
  i.src = `niveaux/${n}.png`
  await i.decode()
  const [c, k] = toile(i.width, i.height)
  k.drawImage(i, 0, 0)
  return lireNiveau(k.getImageData(0, 0, c.width, c.height).data, c.width, c.height)
}

async function demarrer(): Promise<void> {
  ;[, ...niveaux] = (await Promise.all([chargerAtlas(), charger(1), charger(2)])) as [void, Niveau, Niveau]
  titre = new Titre(niveaux[0]!)
  poserTactile()
  appliquer()
  addEventListener('resize', dimensionner)
  auDoigt.addEventListener('change', () => (tactile.hidden = etat !== 'jeu' || !auDoigt.matches))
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
