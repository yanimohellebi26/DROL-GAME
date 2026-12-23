// Relie le pilote à une page : il lit l'état du monde et agit par de vraies touches.
import { piloter } from './pilote.mjs'

const TOUCHES = { gauche: 'ArrowLeft', droite: 'ArrowRight', haut: 'ArrowUp', bas: 'ArrowDown', saut: 'Space' }

export function clavier(page) {
  let tenues = {}
  let fixe = null // la carte et les échelles ne changent pas pendant un galion
  const relacher = () => (tenues = {})

  /** Lit la partie, presse ce que le pilote demande, rend ce qui a été lu. */
  async function pas() {
    const etat = await page.evaluate((avecCarte) => {
      const { etat, numero, monde: m } = window.__drol
      if (!m) return { etat, numero }
      const { joueur, ennemis, tirs, barils, equipage, issue, maj, chutes, butin, butinTotal } = m
      return { etat, numero, carte: avecCarte && { carte: m.carte, echelles: m.echelles }, m: { joueur, ennemis, tirs, barils, equipage, issue, maj, chutes, butin, butinTotal, eau: Number.isFinite(m.eau) ? m.eau : null } }
    }, !fixe)
    if (etat.carte) fixe = etat.carte
    if (etat.etat !== 'jeu') return etat
    const t = piloter({ ...etat.m, ...fixe })
    for (const [k, touche] of Object.entries(TOUCHES)) {
      if (t[k] === !!tenues[k]) continue
      tenues[k] = t[k]
      await page.keyboard[t[k] ? 'down' : 'up'](touche)
    }
    if (t.frappe) await page.keyboard.press('KeyX')
    if (t.esquive && !tenues.esquive) await page.keyboard.press('KeyC')
    tenues.esquive = t.esquive
    return etat
  }
  return { pas, relacher, changer: () => ((fixe = null), relacher()) }
}
