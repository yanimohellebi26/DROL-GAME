// Musiques et effets. Les fichiers viennent de tools/sons_web.py ; les petits bruits (pas de porte,
// choc, atterrissage) sont synthétisés ici.
import boucles from './boucles.json'

export type Piste = keyof typeof boucles.durees
const EFFETS = ['attack1', 'attack2', 'attack3', 'die', 'gameover', 'jump', 'lvlcompleted', 'sauvetage', 'touche'] as const
export type Bruit = (typeof EFFETS)[number]

export class Son {
  private ctx: AudioContext | null = null
  private musique!: GainNode
  private effets!: GainNode
  private tampons = new Map<string, Promise<AudioBuffer | null>>()
  private source: AudioBufferSourceNode | null = null
  private piste: Piste | null = null
  private voulue: Piste | null = null
  volumeMusique = 0.5
  volumeEffets = 0.7

  /** Les navigateurs n'autorisent le son qu'après un geste : à appeler au premier. */
  reveiller(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume()
      return
    }
    if (!('AudioContext' in window)) return
    this.ctx = new AudioContext()
    this.musique = this.ctx.createGain()
    this.effets = this.ctx.createGain()
    this.musique.connect(this.ctx.destination)
    this.effets.connect(this.ctx.destination)
    this.regler(this.volumeMusique, this.volumeEffets)
    for (const n of EFFETS) void this.charger(n)
    if (this.voulue) void this.jouerPiste(this.voulue)
  }

  regler(musique: number, effets: number): void {
    this.volumeMusique = musique
    this.volumeEffets = effets
    if (!this.ctx) return
    this.musique.gain.value = musique * musique * 0.8
    this.effets.gain.value = effets * effets * 1.2
  }

  private charger(nom: string): Promise<AudioBuffer | null> {
    let p = this.tampons.get(nom)
    if (!p) {
      p = fetch(`sons/${nom}.mp3`)
        .then((r) => r.arrayBuffer())
        .then((b) => this.ctx!.decodeAudioData(b))
        .catch(() => null)
      this.tampons.set(nom, p)
    }
    return p
  }

  async jouerPiste(p: Piste | null): Promise<void> {
    this.voulue = p
    if (!this.ctx || this.piste === p) return
    this.source?.stop()
    this.source = null
    this.piste = p
    if (!p) return
    const b = await this.charger(p)
    if (!b || this.piste !== p) return
    const s = this.ctx.createBufferSource()
    s.buffer = b
    s.loop = true
    // Une marge de musique entoure la boucle, pour cacher le silence ajouté par le MP3
    s.loopStart = boucles.marge
    s.loopEnd = boucles.marge + boucles.durees[p]
    s.connect(this.musique)
    s.start(0, boucles.marge)
    this.source = s
  }

  async jouer(nom: Bruit, volume = 1): Promise<void> {
    if (!this.ctx) return
    const b = await this.charger(nom)
    if (!b) return
    const s = this.ctx.createBufferSource()
    const v = this.ctx.createGain()
    v.gain.value = volume
    s.buffer = b
    s.connect(v).connect(this.effets)
    s.start()
  }

  private bruit(duree: number, frequence: number, volume: number, quand = 0): void {
    const c = this.ctx
    if (!c) return
    const n = Math.floor(c.sampleRate * duree)
    const b = c.createBuffer(1, n, c.sampleRate)
    const d = b.getChannelData(0)
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2
    const s = c.createBufferSource()
    const f = c.createBiquadFilter()
    const v = c.createGain()
    f.type = 'lowpass'
    f.frequency.value = frequence
    v.gain.value = volume
    s.buffer = b
    s.connect(f).connect(v).connect(this.effets)
    s.start(c.currentTime + quand)
  }

  private note(type: OscillatorType, de: number, a: number, duree: number, volume: number, quand = 0): void {
    const c = this.ctx
    if (!c) return
    const o = c.createOscillator()
    const v = c.createGain()
    const t = c.currentTime + quand
    o.type = type
    o.frequency.setValueAtTime(de, t)
    o.frequency.exponentialRampToValueAtTime(a, t + duree)
    v.gain.setValueAtTime(volume, t)
    v.gain.exponentialRampToValueAtTime(0.001, t + duree)
    o.connect(v).connect(this.effets)
    o.start(t)
    o.stop(t + duree)
  }

  choc(): void {
    this.bruit(0.16, 2600, 0.8)
    this.note('square', 220, 70, 0.14, 0.35)
  }

  atterrir(eau: boolean): void {
    this.bruit(eau ? 0.26 : 0.09, eau ? 1700 : 420, eau ? 0.5 : 0.7)
  }

  /** Trois coups derrière la porte, puis le bois qui grince. */
  porte(): void {
    for (const i of [0, 0.13, 0.26]) this.note('triangle', 150, 60, 0.09, 0.5, i)
    this.note('sawtooth', 90, 160, 0.42, 0.07, 0.42)
  }

  pas(): void {
    this.bruit(0.05, 700, 0.35)
  }

  explosion(): void {
    this.bruit(0.7, 420, 1.6)
    this.bruit(0.18, 2800, 0.7)
    this.note('sine', 120, 32, 0.5, 0.8)
  }

  canon(): void {
    this.bruit(0.3, 800, 1.1)
    this.note('sine', 170, 45, 0.24, 0.6)
  }

  tir(): void {
    this.note('triangle', 520, 180, 0.12, 0.3)
  }

  /** Tintement bref : quelque chose se prépare. */
  alerte(): void {
    this.note('square', 660, 640, 0.06, 0.1)
    this.note('square', 880, 860, 0.08, 0.1, 0.07)
  }

  parade(): void {
    this.note('triangle', 1500, 900, 0.2, 0.35)
    this.bruit(0.06, 6000, 0.5)
  }

  /** Une note plus haute à chaque ennemi de la série. */
  serie(n: number): void {
    const h = 392 * 2 ** ([0, 2, 4, 7, 9, 12][Math.min(n - 1, 5)]! / 12)
    this.note('square', h, h, 0.1, 0.12, 0.05)
    this.note('triangle', h * 2, h * 2, 0.18, 0.2, 0.1)
  }

  piece(): void {
    this.note('square', 980, 990, 0.06, 0.09)
    this.note('square', 1470, 1480, 0.14, 0.09, 0.06)
  }

  coffre(): void {
    this.bruit(0.12, 900, 0.5)
    for (const [i, h] of [523, 659, 784, 1046].entries()) this.note('triangle', h, h, 0.16, 0.25, 0.08 + i * 0.07)
  }

  /** Potion bue ou fanal allumé : deux notes qui montent. */
  bienfait(grave = 440): void {
    this.note('triangle', grave, grave, 0.16, 0.3)
    this.note('triangle', grave * 1.5, grave * 1.5, 0.26, 0.3, 0.12)
  }

  esquive(): void {
    this.bruit(0.14, 1500, 0.4)
  }

  meche(): void {
    this.bruit(0.5, 7000, 0.18)
  }

  grincer(): void {
    this.note('sawtooth', 70, 130, 0.8, 0.1)
    this.note('sawtooth', 95, 62, 0.9, 0.08, 0.5)
  }

  vagues(): void {
    this.bruit(1.1, 900, 0.6)
  }

  chef(): void {
    this.note('sawtooth', 110, 55, 0.8, 0.25)
    this.note('square', 82, 41, 1, 0.2, 0.1)
  }

  planches(): void {
    for (let i = 0; i < 12; i++) this.bruit(0.12, 500 + i * 60, 0.4, 0.15 + i * 0.07)
  }
}
