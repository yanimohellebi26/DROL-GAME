// Scénario du clip de présentation : un baril renvoyé sur une dent et un crabe, puis le duel contre le chef.
// Les deux départs sont placés près de l'action ; ensuite, tout se joue avec de vraies touches et les vraies règles.
import { clavier } from './clavier.mjs'

const placer = (page, galion, colonne, etage) =>
  page.evaluate(([n, c, e]) => {
    window.__drol.lancer(n, 0)
    document.getElementById('consigne').style.display = 'none'
    const j = window.__drol.monde.joueur
    j.x = c * 58
    j.y = (e * 4 + 4) * 58 - 55
    j.enLAir = false
    j.sens = 1
  }, [galion, colonne, etage])

async function piloter(page, ms) {
  const pilote = clavier(page)
  const fin = Date.now() + ms
  while (Date.now() < fin) {
    await pilote.pas()
    await page.waitForTimeout(8)
  }
  for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']) await page.keyboard.up(k)
}

export async function preparer(page) {
  await placer(page, 3, 28.4, 0)
  await page.evaluate(() => {
    const { monde: m, scene } = window.__drol
    const sur = (espece, c) => Object.assign(m.ennemis.find((e) => e.espece === espece && Math.abs(e.x / 58 - c) < 5), { x: c * 58, sens: -1, repos: 400 })
    sur('dent', 33.6)
    sur('crabe', 35)
    scene.arret = 1e9
    // Le réglage « secousses » du jeu, coupé : l'image se compresse mieux
    scene.options.secousses = false
  })
  await page.waitForTimeout(500)
}

export async function jouer(page) {
  await page.addStyleTag({ content: '#curseur-clip { display: none }' })
  await page.evaluate(() => (window.__drol.scene.arret = 0))
  await page.waitForTimeout(600)
  await page.keyboard.down('ArrowRight')
  await page.waitForTimeout(150)
  await page.keyboard.press('KeyX')
  await page.keyboard.up('ArrowRight')
  await page.waitForTimeout(1050)
  await piloter(page, 250)
  // Le duel : le chef est réveillé et prépare ses bombes
  await placer(page, 6, 25, 0)
  await page.evaluate(() => {
    const b = window.__drol.monde.boss
    Object.assign(b, { etat: 'repos', t: 110, motif: 1 })
  })
  await piloter(page, 6000)
}
