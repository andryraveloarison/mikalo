// Lecteur audio du solfa (Web Audio, aucun fichier son).
// Un petit planificateur programme chaque temps un peu à l'avance : tempo,
// boucle et volumes des voix peuvent donc changer pendant la lecture.
import type { NoteJouable } from './solfa'

const AVANCE = 0.15 // s programmées à l'avance
const TIC = 40      // ms entre deux passages du planificateur

let ctx: AudioContext | null = null
function contexte(): AudioContext {
  ctx ??= new AudioContext()
  if (ctx.state !== 'running') void ctx.resume()
  return ctx
}

const frequence = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

/** Son doux type « ou », assez riche pour que les basses s'entendent sur un téléphone. */
function jouerNote(c: AudioContext, dest: AudioNode, midi: number, debut: number, duree: number) {
  const env = c.createGain()
  const filtre = c.createBiquadFilter()
  filtre.type = 'lowpass'
  filtre.frequency.value = Math.min(3200, frequence(midi) * 5)
  const fin = debut + Math.max(0.08, duree * 0.96)
  const attaque = Math.min(0.03, duree / 4)
  env.gain.setValueAtTime(0, debut)
  env.gain.linearRampToValueAtTime(0.2, debut + attaque)
  env.gain.setTargetAtTime(0.13, debut + attaque, 0.25)
  env.gain.setTargetAtTime(0, fin - 0.03, 0.025)
  for (const [type, niveau, desaccord] of [['triangle', 1, 0], ['sawtooth', 0.22, 4]] as const) {
    const o = c.createOscillator()
    const g = c.createGain()
    o.type = type
    o.frequency.value = frequence(midi)
    o.detune.value = desaccord
    g.gain.value = niveau
    o.connect(g).connect(filtre)
    o.start(debut)
    o.stop(fin + 0.2)
  }
  filtre.connect(env).connect(dest)
}

/** Aperçu d'une note pendant la saisie. */
export function apercu(midi: number) {
  const c = contexte()
  jouerNote(c, c.destination, midi, c.currentTime + 0.01, 0.4)
}

export interface Reglages {
  tempo: number
  boucle: [number, number] | null // [début, fin[ en temps
  metronome: boolean
  volumes: number[]               // 0..1 par voix
  estTempsFort: (i: number) => boolean
}

export class Lecteur {
  private sortie: GainNode | null = null
  private voies: GainNode[] = []
  private minuteur: number | undefined
  private affichages = new Set<number>()
  private suivant = 0
  private heure = 0
  private notes: NoteJouable[][] = []

  constructor(
    private reglages: Reglages,
    private surTemps: (i: number) => void,
    private surFin: () => void,
  ) {}

  regler(r: Reglages) {
    this.reglages = r
    this.voies.forEach((g, i) => g.gain.setTargetAtTime(r.volumes[i] ?? 1, g.context.currentTime, 0.02))
  }

  jouer(notes: NoteJouable[][], depuis: number) {
    this.arreter()
    const c = contexte()
    this.notes = notes
    this.sortie = c.createGain()
    this.sortie.gain.value = 0.8
    const limiteur = c.createDynamicsCompressor()
    this.sortie.connect(limiteur).connect(c.destination)
    this.voies = this.reglages.volumes.map((v) => {
      const g = c.createGain()
      g.gain.value = v
      g.connect(this.sortie!)
      return g
    })
    this.suivant = depuis
    this.heure = c.currentTime + 0.08
    this.minuteur = window.setInterval(() => this.planifier(c), TIC)
    this.planifier(c)
  }

  arreter() {
    clearInterval(this.minuteur)
    this.minuteur = undefined
    this.affichages.forEach(clearTimeout)
    this.affichages.clear()
    if (this.sortie) {
      const s = this.sortie
      s.gain.setTargetAtTime(0, s.context.currentTime, 0.015)
      setTimeout(() => s.disconnect(), 120)
    }
    this.sortie = null
    this.voies = []
  }

  private differer(quand: number, c: AudioContext, action: () => void) {
    const id = window.setTimeout(() => {
      this.affichages.delete(id)
      action()
    }, Math.max(0, (quand - c.currentTime) * 1000))
    this.affichages.add(id)
  }

  private planifier(c: AudioContext) {
    // Onglet en veille / contexte suspendu : on repart de maintenant plutôt
    // que de jouer d'un coup tous les temps manqués.
    if (this.heure < c.currentTime - 0.1) this.heure = c.currentTime + 0.05
    while (this.heure < c.currentTime + AVANCE) {
      const { boucle, tempo, metronome, estTempsFort } = this.reglages
      if (boucle && this.suivant >= boucle[1]) this.suivant = boucle[0]
      if (this.suivant >= this.notes.length) {
        clearInterval(this.minuteur)
        this.differer(this.heure, c, this.surFin)
        return
      }
      const i = this.suivant
      const spb = 60 / tempo
      for (const n of this.notes[i]) {
        const duree = boucle ? Math.min(n.duree, boucle[1] - i - n.decalage) : n.duree
        jouerNote(c, this.voies[n.voix], n.midi, this.heure + n.decalage * spb, duree * spb)
      }
      if (metronome) this.clic(c, estTempsFort(i))
      this.differer(this.heure, c, () => this.surTemps(i))
      this.suivant++
      this.heure += spb
    }
  }

  private clic(c: AudioContext, fort: boolean) {
    const o = c.createOscillator()
    const g = c.createGain()
    o.frequency.value = fort ? 1600 : 1100
    g.gain.setValueAtTime(fort ? 0.25 : 0.13, this.heure)
    g.gain.exponentialRampToValueAtTime(0.001, this.heure + 0.05)
    o.connect(g).connect(this.sortie!)
    o.start(this.heure)
    o.stop(this.heure + 0.06)
  }
}
