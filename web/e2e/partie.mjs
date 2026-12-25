// Finit les six galions dans un vrai navigateur, au clavier seul, chacun dans son onglet et en parallèle.
//   node e2e/partie.mjs [--galions 1,2] [--url http://...] [--captures dossier]
// Sans url, sert le contenu de dist/ (lancer npm run build avant).
import { existsSync, mkdirSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { clavier } from './clavier.mjs'

const { values: options } = parseArgs({ options: { galions: { type: 'string', default: '1,2,3,4,5,6' }, url: { type: 'string' }, captures: { type: 'string' } } })
const galions = options.galions.split(',').map(Number)
const { captures } = options
let { url } = options
let serveur
if (!url) {
  serveur = await preview({ preview: { port: 4199 } })
  url = serveur.resolvedUrls.local[0]
}
if (captures) mkdirSync(captures, { recursive: true })
const verifier = (vrai, quoi) => {
  if (!vrai) throw new Error(`échec : ${quoi}`)
  console.log('ok', quoi)
}
const NOMS = ['Le Goéland', 'Le Tonnerre', 'La Marmite', 'La Baleine', 'La Sorcière', 'Le Corbeau']

// Chrome du poste s'il est installé, sinon le Chromium de Playwright (CI)
const CHROME = '/opt/google/chrome/chrome'
const nav = await chromium.launch({ executablePath: existsSync(CHROME) ? CHROME : undefined })

async function jouer(n) {
  const contexte = await nav.newContext({ viewport: { width: 1280, height: 720 }, locale: 'fr-FR' })
  const page = await contexte.newPage()
  const erreurs = []
  let octets = 0
  page.on('pageerror', (e) => erreurs.push(String(e)))
  page.on('console', (m) => m.type() === 'error' && erreurs.push(m.text()))
  const cdp = await contexte.newCDPSession(page)
  await cdp.send('Network.enable')
  cdp.on('Network.loadingFinished', (e) => (octets += e.encodedDataLength))
  const photo = (nom) => captures && page.screenshot({ path: `${captures}/${n}-${nom}.png` })
  const etat = () => page.evaluate(() => window.__drol.etat)

  await page.goto(url)
  if (n > 1) {
    // Une sauvegarde qui a atteint ce galion : le titre propose de continuer
    await page.evaluate((a) => localStorage.setItem('drol-progres', JSON.stringify({ atteint: a, records: {} })), n)
    await page.reload()
  }
  const nom = NOMS[n - 1]
  await page.getByRole('button', { name: n === 1 ? 'Jouer' : /^Continuer/ }).waitFor()
  if (n === 1) {
    verifier((await page.getByRole('heading', { level: 1 }).count()) === 1, 'le titre est affiché')
    verifier((await page.getByRole('button', { name: 'Choisir un galion' }).count()) === 0, 'au premier lancement, un seul galion est ouvert')
    verifier((await page.getByRole('link', { name: 'Code source' }).getAttribute('href')) === 'https://github.com/yanimohellebi26/DROL-GAME', 'le titre mène au code source')
  }
  await page.keyboard.press('Enter') // le bouton principal a le focus
  await page.waitForFunction(() => window.__drol.etat === 'jeu')
  verifier((await page.evaluate(() => window.__drol.numero)) === n, `${nom} s'ouvre depuis le titre`)

  if (n === 1) {
    await page.keyboard.press('Escape')
    verifier((await etat()) === 'pause', 'Échap met en pause')
    const avant = await page.evaluate(() => window.__drol.monde.maj)
    await page.waitForTimeout(300)
    verifier((await page.evaluate(() => window.__drol.monde.maj)) === avant, 'la pause arrête la simulation')
    await photo('pause')
    await page.keyboard.press('Escape')
    // Au repos : un arrêt sur image pendant un combat fausserait la mesure
    const mesure = () => page.evaluate(() => [window.__drol.monde.maj, performance.now()])
    const t0 = await mesure()
    await page.waitForTimeout(1000)
    const t1 = await mesure()
    const cadence = ((t1[0] - t0[0]) / (t1[1] - t0[1])) * 1000
    verifier(cadence > 185 && cadence < 215, `200 mises à jour par seconde (mesuré : ${cadence.toFixed(0)})`)
  }

  const pilote = clavier(page)
  const suite = n === 6 ? 'victoire' : 'niveauFini'
  const debut = Date.now()
  let m
  let defaites = 0
  for (;;) {
    const lu = await pilote.pas()
    m = lu.m
    if (lu.etat === suite) break
    if (lu.etat === 'defaite') {
      if (++defaites > 8) throw new Error(`${nom} : trop de défaites`)
      pilote.relacher()
      await page.keyboard.press('Enter') // reprendre au dernier fanal
    }
    if (Date.now() - debut > 270000) throw new Error(`${nom} : délai dépassé, reste ${m.equipage.filter((e) => !e.sauve).length}`)
    await page.waitForTimeout(8)
  }
  verifier(m.equipage.every((e) => e.sauve) && !m.ennemis.some((e) => e.espece === 'boss'),
    `${nom} fini au clavier en ${(m.maj / 200).toFixed(0)} s de jeu, ${defaites} défaite(s), butin ${m.butin}/${m.butinTotal}, score ${m.joueur.score}`)
  await page.waitForTimeout(200)
  await photo('bilan')
  const lignes = await page.locator('.bilan dt').allTextContents()
  verifier(['Temps', 'Équipage', 'Butin'].every((l) => lignes.includes(l)), `${nom} : le bilan donne le temps, l'équipage et le butin`)
  verifier((await page.locator('.medailles li').count()) === 3 && (await page.locator('.medailles .acquise').count()) >= (defaites ? 0 : 1), `${nom} : le bilan montre trois médailles`)

  if (n < 6) {
    await page.keyboard.press('Enter')
    await page.waitForFunction((k) => window.__drol.etat === 'jeu' && window.__drol.numero === k, n + 1)
    await page.reload()
    await page.getByRole('button', { name: 'Choisir un galion' }).click()
    const ouverts = await page.locator('.galions li button:not(:disabled)').count()
    verifier(ouverts === n + 1, `${nom} : la sauvegarde garde ${n + 1} galions ouverts après rechargement`)
    if (n === 1) {
      await page.locator('.galions li button').first().click()
      await page.waitForFunction(() => window.__drol.etat === 'jeu' && window.__drol.numero === 1)
      verifier(true, 'un galion déjà atteint se rejoue depuis le menu')
      const pas = await page.evaluate(() => {
        const s = window.__drol.scene.sillage
        return s && [s.a(0).x, s.trace.s.length]
      })
      verifier(pas?.[0] === 200 && pas[1] === m.equipage.length, 'le fantôme du meilleur temps court pendant la nouvelle partie')
    }
  }
  verifier(octets < 5e6, `${nom} : moins de 5 Mo chargés (${(octets / 1e6).toFixed(2)} Mo)`)
  verifier(erreurs.length === 0, `${nom} : aucune erreur dans la console ${erreurs.join(' | ')}`)
  await contexte.close()
}

try {
  const issues = await Promise.allSettled(galions.map(jouer))
  const rates = issues.filter((i) => i.status === 'rejected')
  for (const r of rates) console.error(r.reason)
  if (rates.length) process.exitCode = 1
} finally {
  await nav.close()
  await serveur?.close()
}
