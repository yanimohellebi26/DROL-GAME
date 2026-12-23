// Joueur automatique, partagé par les tests de simulation et le test dans le navigateur.
// Il ne lit que l'état du monde et ne rend que des touches : tout ce qu'il fait est faisable au clavier.
const CASE = 58
const VIDE = 11
const ECHELLE = 12

const etage = (b) => Math.floor((b.y + b.h - 2) / CASE / 4)
const milieu = (b) => b.x + b.l / 2
const colonne = (b) => Math.floor(milieu(b) / CASE)

/** Tous les endroits où l'on peut se tenir, et comment passer de l'un à l'autre. */
export function voisins(carte, c, e) {
  const sol = e * 4 + 4
  const l = carte[0].length
  const plein = (x, y) => carte[y][x] !== VIDE
  const mur = (x) => x < 1 || x > l - 2 || plein(x, sol - 3)
  const trou = (x) => !plein(x, sol)
  const r = []
  if (e < 3 && trou(c)) {
    let f = e + 1
    while (f < 3 && !plein(c, f * 4 + 4)) f++
    r.push({ c, e: f, par: 'tombe', cout: 1 })
  }
  for (const s of [-1, 1]) {
    if (mur(c + s)) continue
    if (!trou(c + s)) r.push({ c: c + s, e, par: 'marche', cout: 1 })
    else {
      // Tomber, ou sauter par-dessus la trappe
      let f = e + 1
      while (f < 3 && !plein(c + s, f * 4 + 4)) f++
      r.push({ c: c + s, e: f, par: 'chute', cout: 3, s })
      let x = c + s
      while (!mur(x) && trou(x)) x += s
      if (!mur(x) && Math.abs(x - c) <= 4) r.push({ c: x, e, par: 'saut', cout: Math.abs(x - c), s })
    }
  }
  if (e < 3 && carte[sol][c] === ECHELLE) r.push({ c, e: e + 1, par: 'descend', cout: 6 })
  if (e > 0 && carte[sol - 4][c] === ECHELLE) r.push({ c, e: e - 1, par: 'monte', cout: 6 })
  return r
}

/** Itinéraires déjà calculés, par carte : le pilote repose sans cesse les mêmes questions. */
const memoire = new Map()

/** Étapes de (c, e) jusqu'au but le moins cher à atteindre, ou null. */
export function chemin(carte, c, e, buts) {
  const plan = carte.join(';')
  if (!memoire.has(plan)) memoire.set(plan, new Map())
  const connus = memoire.get(plan)
  const question = `${c},${e}>${buts.map((b) => `${b.c},${b.e}`).sort()}`
  if (!connus.has(question)) connus.set(question, dijkstra(carte, c, e, buts))
  return connus.get(question)
}

function dijkstra(carte, c, e, buts) {
  const cle = (a, b) => a * 4 + b
  const dist = new Map([[cle(c, e), 0]])
  const vient = new Map()
  const file = [{ c, e, d: 0 }]
  while (file.length) {
    let k = 0
    for (let i = 1; i < file.length; i++) if (file[i].d < file[k].d) k = i
    const n = file.splice(k, 1)[0]
    if (n.d > dist.get(cle(n.c, n.e))) continue
    if (buts.some((b) => b.c === n.c && b.e === n.e)) {
      const etapes = []
      for (let x = cle(n.c, n.e); vient.has(x); x = vient.get(x).de) etapes.unshift(vient.get(x).v)
      return etapes
    }
    for (const v of voisins(carte, n.c, n.e)) {
      const d = n.d + v.cout
      if (d < (dist.get(cle(v.c, v.e)) ?? Infinity)) {
        dist.set(cle(v.c, v.e), d)
        vient.set(cle(v.c, v.e), { de: cle(n.c, n.e), v })
        file.push({ c: v.c, e: v.e, d })
      }
    }
  }
  return null
}

const RIEN = { gauche: false, droite: false, haut: false, bas: false, saut: false, frappe: false, esquive: false }

export function piloter(m) {
  const j = m.joueur
  const t = { ...RIEN }
  if (j.vie <= 0) return t
  const e = etage(j)
  const x = milieu(j)
  const c = colonne(j)
  const l = m.carte[0].length
  const vers = (but) => {
    if (but > x) t.droite = true
    else t.gauche = true
  }

  // --- Où aller ---
  if (j.etat === 'echelle') {
    // Vers celui des deux ponts qui rapproche du but
    const k = m.echelles.find((v) => v.x === c && j.y + j.h <= v.bas * CASE + 1 && j.y + j.h >= v.haut * CASE - 2)
    const reste = buts(m)
    const haut = chemin(m.carte, c, k.haut / 4 - 1, reste)
    const bas = chemin(m.carte, c, k.bas / 4 - 1, reste)
    const cout = (p) => (p ? p.reduce((a, v) => a + v.cout, 0) : 1e9)
    if (cout(haut) <= cout(bas)) t.haut = true
    else t.bas = true
    return t
  }

  // --- Dangers immédiats : ce qui arrive vers le capitaine sur ce pont ---
  const ici = (b) => etage(b) === e
  const tirs = m.tirs.filter((b) => !b.ami && ici(b) && b.genre !== 'bombe' && (milieu(b) - x) * b.vx < 0 && Math.abs(milieu(b) - x) < 95)
  const basse = tirs.find((b) => b.y + b.h > j.y - 4)
  const ennemis = m.ennemis.filter((k) => k.etat !== 'mort' && ici(k)).map((k) => ({ k, d: milieu(k) - x })).sort((a, b) => Math.abs(a.d) - Math.abs(b.d))
  const fonce = ennemis.find(({ k, d }) => ((k.etat === 'attaque' && ['charge', 'roulade', 'ruee'].includes(k.attaque) && d * k.sens < 0 && Math.abs(d) < 130)
    || (k.espece === 'boss' && k.etat === 'annonce' && k.attaque === 'sabre' && k.t > 78 && Math.abs(d) < 160)))
  const souffle = [...m.barils.filter((b) => b.meche >= 0 && b.meche < 130 && ici(b)).map((b) => [b, 215]), ...m.tirs.filter((b) => b.genre === 'bombe' && !b.ami && b.t > 60).map((b) => [b, 150])]
    .find(([b, r]) => Math.abs(milieu(b) - x) < r)

  if (!j.enLAir && fonce && j.invulnerable < 20) {
    // Traverser l'attaque en esquivant ; à défaut, sauter
    vers(milieu(fonce.k))
    t.esquive = true
    if (j.etat !== 'esquive' && Math.abs(fonce.d) < 90) t.saut = true
    return t
  }
  if (!j.enLAir && basse && j.invulnerable < 10) {
    t.saut = true
    vers(x - Math.sign(basse.vx) * 100)
    return t
  }
  if (souffle && !j.enLAir) {
    const [b] = souffle
    let s = x < milieu(b) ? -1 : 1
    const libre = (k) => k > 0 && k < l - 1 && m.carte[e * 4 + 3][k] === VIDE && m.carte[e * 4 + 4][k] !== VIDE
    if (!libre(c + s) || !libre(c + 2 * s)) s = -s
    // Une bombe à portée de lame se renvoie
    if (b.genre === 'bombe' && b.vy >= -0.2 && Math.abs(milieu(b) - x) < 78 && m.ennemis.some((k) => k.espece === 'boss' && Math.sign(milieu(k) - x) === Math.sign(milieu(b) - x))) {
      vers(milieu(b))
      t.frappe = true
      return t
    }
    vers(x + s * 100)
    return t
  }

  // --- En l'air, un ennemi juste dessous : plonger dessus ---
  const dessous = ennemis.find(({ k, d }) => Math.abs(d) < 34 && k.y > j.y + j.h + 6 && k.espece !== 'boss')
  if (j.enLAir && dessous) {
    t.bas = t.frappe = true
    return t
  }

  // --- Combat au contact ---
  const portee = ({ k }) => (k.espece === 'boss' ? 88 : 60) + k.l / 2 - 12
  const cible = ennemis.find(({ k, d }) => Math.abs(d) < (k.espece === 'boss' ? 420 : 200) && !entre(m.carte, e, c, colonne(k)) && k.etat !== 'dort')
  if (cible && !j.enLAir) {
    const { k, d } = cible
    const prudent = k.etat === 'annonce' && k.t > 50 && ['charge', 'roulade', 'ruee', 'sabre', 'morsure', 'pince'].includes(k.attaque)
    if (Math.abs(d) < portee(cible)) {
      if (Math.sign(d) !== j.sens && j.etat !== 'attaque') vers(milieu(k))
      if (prudent && k.espece !== 'crabe' && k.espece !== 'dent' && k.espece !== 'etoile') vers(x - d)
      else t.frappe = true
      return t
    }
    if (k.espece === 'boss' && k.etat === 'annonce') {
      if (Math.abs(d) < 230) vers(x - d)
      return t
    }
    // Aller au contact, sans tomber dans une trappe
    const s = Math.sign(d)
    const pas = m.carte[e * 4 + 4][Math.floor((x + s * 34) / CASE)] !== VIDE
    if (pas) {
      vers(milieu(k))
      t.saut = caisseDevant(m, e, x, s)
      return t
    }
  }

  // --- Avancer vers le but ---
  if (!j.enLAir && m.carte[e * 4 + 4][c] === VIDE) {
    // Déjà à moitié au-dessus d'une trappe : finir le pas
    vers(x + j.sens * 100)
    return t
  }
  const p = chemin(m.carte, c, e, buts(m))
  if (!p) return t
  if (!p.length) {
    const b = [...m.equipage.filter((k) => !k.sauve), ...m.ennemis.filter((k) => k.espece === 'boss')].find((k) => ici(k) && colonne(k) === c)
    if (b) vers(milieu(b))
    return t
  }
  const v = p[0]
  const centre = c * CASE + CASE / 2
  if (v.par === 'monte' || v.par === 'descend') {
    if (Math.abs(centre - x) > 10) vers(centre)
    else if (!j.enLAir) t[v.par === 'monte' ? 'haut' : 'bas'] = true
    return t
  }
  if (v.par === 'tombe') return t
  const s = v.s ?? Math.sign(v.c - c)
  vers(x + s * 100)
  const pied = Math.floor((s > 0 ? j.x + j.l + 12 : j.x - 12) / CASE)
  if (v.par === 'saut') t.saut = j.enLAir ? j.vy < 0 : m.carte[e * 4 + 4][pied] === VIDE
  else if (v.par === 'marche') t.saut = j.enLAir ? j.vy < 0 : caisseDevant(m, e, x, s)
  return t
}

function caisseDevant(m, e, x, s) {
  for (const d of [30, 62]) {
    const c = Math.floor((x + s * d) / CASE)
    if (m.carte[e * 4 + 3][c] !== VIDE && m.joueur.y + m.joueur.h > (e * 4 + 3) * CASE + 4) return true
  }
  return false
}

function entre(carte, e, a, b) {
  for (let c = Math.min(a, b); c <= Math.max(a, b); c++) if (carte[e * 4 + 2][c] !== VIDE || carte[e * 4 + 4][c] === VIDE) return true
  return false
}

function buts(m) {
  const equipage = m.equipage.filter((k) => !k.sauve)
  // Quand l'eau monte, vider d'abord le pont le plus bas
  const bas = m.eau !== undefined && m.eau !== null && Number.isFinite(m.eau) ? Math.max(...equipage.map(etage)) : null
  const r = equipage.filter((k) => bas === null || etage(k) === bas).map((k) => ({ c: colonne(k), e: etage(k) }))
  if (!r.length || (m.ennemis.some((k) => k.espece === 'boss') && equipage.every((k) => etage(k) === 0))) {
    for (const k of m.ennemis) if (k.espece === 'boss') r.push({ c: colonne(k), e: etage(k) })
  }
  return r
}

/** Presse et relâche les commandes d'un monde simulé, comme le ferait un clavier. */
export function appliquer(m, t, avant = RIEN) {
  m.commandes = { gauche: t.gauche, droite: t.droite, haut: t.haut, bas: t.bas, saut: t.saut, frappe: false }
  if (t.haut && !avant.haut) m.monter()
  if (t.saut && !avant.saut) m.sauter()
  if (t.frappe) m.frapper()
  if (t.esquive && !avant.esquive) m.esquiver()
  return t
}
