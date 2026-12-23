// Joue les deux niveaux dans un vrai navigateur, au clavier seul, du titre à l'écran de victoire.
//   node e2e/partie.mjs [url] [dossier de captures]
// Sans url, sert le contenu de dist/ (lancer npm run build avant).
import { existsSync, mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { piloter } from './pilote.mjs'

let [url, captures] = process.argv.slice(2)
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

// Chrome du poste s'il est installé, sinon le Chromium de Playwright (CI)
const CHROME = '/opt/google/chrome/chrome'
const nav = await chromium.launch({ executablePath: existsSync(CHROME) ? CHROME : undefined })
try {
  const contexte = await nav.newContext({ viewport: { width: 1280, height: 720 }, locale: 'fr-FR' })
  const page = await contexte.newPage()
  const erreurs = []
  let octets = 0
  page.on('pageerror', (e) => erreurs.push(String(e)))
  page.on('console', (m) => m.type() === 'error' && erreurs.push(m.text()))
  const cdp = await contexte.newCDPSession(page)
  await cdp.send('Network.enable')
  cdp.on('Network.loadingFinished', (e) => (octets += e.encodedDataLength))
  const photo = (nom) => captures && page.screenshot({ path: `${captures}/${nom}.png` })

  await page.goto(url)
  await page.getByRole('button', { name: 'Jouer' }).waitFor()
  verifier((await page.getByRole('heading', { level: 1 }).count()) === 1, 'le titre est affiché')
  await photo('titre')

  // Le pilote ne lit que l'état ; il agit par de vraies touches
  const TOUCHES = { gauche: 'ArrowLeft', droite: 'ArrowRight', saut: 'Space' }
  const lire = () =>
    page.evaluate(() => {
      const { etat, numero, monde: m } = window.__drol
      return { etat, numero, m: m && { joueur: m.joueur, crabes: m.crabes, equipage: m.equipage, carte: m.carte, avantVague: m.avantVague, issue: m.issue } }
    })
  let essais = 0
  const finir = async (n, suite) => {
    const tenues = { gauche: false, droite: false, saut: false }
    const fin = Date.now() + 240000
    while (Date.now() < fin) {
      const { etat, m } = await lire()
      if (etat === suite) return m
      if (etat === 'defaite') {
        if (++essais > 4) throw new Error('trop de défaites')
        console.log(`   niveau ${n} : perdu, on réessaie`)
        for (const k of Object.keys(tenues)) tenues[k] = false
        await page.keyboard.press('Enter')
        continue
      }
      if (etat === 'jeu') {
        const t = piloter(m)
        for (const [k, touche] of Object.entries(TOUCHES)) {
          if (t[k] === tenues[k]) continue
          tenues[k] = t[k]
          await page.keyboard[t[k] ? 'down' : 'up'](touche)
        }
        if (t.frappe) await page.keyboard.press('KeyX')
      }
      await page.waitForTimeout(12)
    }
    throw new Error(`niveau ${n} : délai dépassé`)
  }

  await page.keyboard.press('Enter') // le bouton Jouer a le focus
  await page.waitForFunction(() => window.__drol.etat === 'jeu')
  verifier(true, 'Jouer ouvre la coque et lance le niveau 1')

  await page.keyboard.press('Escape')
  verifier((await lire()).etat === 'pause', 'Échap met en pause')
  const avant = await page.evaluate(() => window.__drol.monde.maj)
  await page.waitForTimeout(300)
  verifier((await page.evaluate(() => window.__drol.monde.maj)) === avant, 'la pause arrête la simulation')
  await photo('pause')
  await page.keyboard.press('Escape')

  const t0 = await page.evaluate(() => [window.__drol.monde.maj, performance.now()])
  await page.waitForTimeout(1000)
  const t1 = await page.evaluate(() => [window.__drol.monde.maj, performance.now()])
  const cadence = ((t1[0] - t0[0]) / (t1[1] - t0[1])) * 1000
  verifier(cadence > 185 && cadence < 215, `200 mises à jour par seconde (mesuré : ${cadence.toFixed(0)})`)

  const un = await finir(1, 'niveauFini')
  verifier(un.equipage.length === 6 && un.equipage.every((e) => e.sauve), `niveau 1 terminé, score ${un.joueur.score}`)
  await page.waitForTimeout(200)
  await photo('niveau-fini')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => window.__drol.numero === 2)
  const deux = await finir(2, 'victoire')
  verifier(deux.equipage.length === 4 && deux.equipage.every((e) => e.sauve), `niveau 2 terminé, score ${deux.joueur.score}`)
  verifier((deux.joueur.score - 15 * 10) % 10 === 0 && deux.joueur.score >= 150, '15 points par membre, 10 par crabe')
  await page.waitForTimeout(200)
  await photo('victoire')

  verifier(octets < 5e6, `moins de 5 Mo chargés (${(octets / 1e6).toFixed(2)} Mo)`)
  verifier(erreurs.length === 0, `aucune erreur dans la console ${erreurs.join(' | ')}`)
} finally {
  await nav.close()
  await serveur?.close()
}
