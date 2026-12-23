// Joueur automatique, partagé par le test de simulation et le test dans le navigateur.
// Il ne lit que l'état du monde et ne rend que des touches : tout ce qu'il fait est faisable au clavier.
const CASE = 58
const ETAGE = 4

const etage = (b) => Math.floor(b.y / CASE / ETAGE)
const milieu = (b) => b.x + b.l / 2

/** Colonnes ouvertes dans le plancher de l'étage `e`. */
function trappes(carte, e) {
  const ligne = carte[(e + 1) * ETAGE]
  const r = []
  for (let x = 1; x < ligne.length - 1; x++) if (ligne[x] === 11 && ligne[x - 1] === 11 && ligne[x + 1] === 11) r.push(x)
  return r
}

/** Un mur sépare-t-il x de cible à cet étage ? */
function mur(carte, e, x, cible) {
  const ligne = carte[e * ETAGE + 2]
  const [a, b] = [Math.min(x, cible), Math.max(x, cible)].map((v) => Math.floor(v / CASE))
  for (let c = a; c <= b; c++) if (ligne[c] !== 11) return true
  return false
}

export function piloter(m) {
  const j = m.joueur
  const t = { gauche: false, droite: false, saut: false, frappe: false }
  if (j.vie <= 0) return t
  const e = etage(j)
  const x = milieu(j)
  const ici = m.equipage.filter((k) => !k.sauve && etage(k) === e && !mur(m.carte, e, x, milieu(k)))
  let cible
  if (ici.length) cible = ici.map(milieu).sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0]
  else {
    // Descendre par la trappe la plus proche qui mène vers quelqu'un
    const dessous = m.equipage.filter((k) => !k.sauve && etage(k) > e)
    const passages = trappes(m.carte, e).filter((c) => !dessous.length || e + 1 < 3 || dessous.some((k) => etage(k) !== e + 1 || !mur(m.carte, e + 1, c * CASE + 29, milieu(k))))
    cible = passages.map((c) => c * CASE + 29).sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0]
  }
  if (cible === undefined) return t
  const sens = cible > x ? 1 : -1
  if (Math.abs(cible - x) > 6 || ici.length) t[sens > 0 ? 'droite' : 'gauche'] = true
  // Sauter par-dessus une trappe quand on veut rester à cet étage
  if (ici.length) {
    const pied = Math.floor((sens > 0 ? j.x + j.l + 14 : j.x - 14) / CASE)
    t.saut = m.carte[(e + 1) * ETAGE][pied] === 11
  }
  if (j.enLAir) return t

  // L'épée porte de 16 à 100 px devant, 20 à 104 px derrière ; un crabe pince à moins de 58 px.
  const crabes = m.crabes.filter((c) => c.etat !== 'mort' && etage(c) === e).map((c) => ({ c, d: c.x - j.x }))
  crabes.sort((a, b) => Math.abs(a.d) - Math.abs(b.d))
  const pres = crabes[0]
  if (!pres || Math.abs(pres.d) > 150) return t
  const { d } = pres
  const occupe = j.etat === 'attaque'
  t.saut = false
  t.droite = d > 0
  t.gauche = !t.droite
  if (occupe || Math.abs(d) < 24) [t.gauche, t.droite] = [t.droite, t.gauche] // reculer entre deux coups
  else t.frappe = d > 0 ? d < 98 : d > -102
  return t
}
