// Scénario du clip de présentation : une chute d'étage, un combat et des sauvetages.
// Le départ est placé près de l'action ; ensuite, le pilote joue avec de vraies touches et les vraies règles.
import { piloter } from './pilote.mjs'

const TOUCHES = { gauche: 'ArrowLeft', droite: 'ArrowRight', saut: 'Space' }

export async function preparer(page) {
  await page.evaluate(() => {
    window.__drol.lancer(1, 15)
    document.getElementById('consigne').style.display = 'none'
    const { monde: m, scene } = window.__drol
    const vigie = m.equipage.find((e) => e.y < 232)
    vigie.sauve = true
    scene.passagers.push({ genre: vigie.genre, t: 9999 })
    m.joueur.x = 38 * 58
    m.joueur.y = 177
    m.joueur.enLAir = false
    m.joueur.sens = -1
  })
  await page.waitForFunction(() => window.__drol.monde.crabes.length > 0 && window.__drol.monde.maj > 480)
  await page.evaluate(() => {
    const { monde: m, scene } = window.__drol
    const crabes = m.crabes.filter((c) => c.y > 232 && c.y < 464)
    crabes[0].x = 25 * 58
    crabes[1].x = 16.5 * 58
    scene.arret = 1e9
  })
  await page.waitForTimeout(700)
}

export async function jouer(page) {
  await page.addStyleTag({ content: '#curseur-clip { display: none }' })
  await page.evaluate(() => (window.__drol.scene.arret = 0))
  const tenues = {}
  const fin = Date.now() + 9200
  while (Date.now() < fin) {
    const m = await page.evaluate(() => {
      const { joueur, crabes, equipage, carte } = window.__drol.monde
      return { joueur, crabes, equipage, carte }
    })
    const t = piloter(m)
    for (const [k, touche] of Object.entries(TOUCHES)) {
      if (t[k] === !!tenues[k]) continue
      tenues[k] = t[k]
      await page.keyboard[t[k] ? 'down' : 'up'](touche)
    }
    if (t.frappe) await page.keyboard.press('KeyX')
    await page.waitForTimeout(12)
  }
}
