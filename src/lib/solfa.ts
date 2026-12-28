// Moteur solfa : notation d'un temps → notes jouables, mise en mesures, saisie texte.
//
// Notation d'un temps :
//   d r m f s l t      notes ; altérations : di ri fi si li (♯), ra ma ta (♭)
//   '  ,               octave au-dessus / en dessous (d'  s,)
//   -                  tenue de la note précédente
//   .                  coupe le temps en parts égales (d.r = 2 moitiés, d.r.m = triolet)
//   ;                  coupe une part en deux (d;r.m = 2 quarts + 1 moitié)
//   vide, 0 ou *       silence
import type { Solfa, Temps, Voix } from '../types'

export const TONALITES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const
export const MESURES: Record<string, { temps: number; accent: number }> = {
  '2/4': { temps: 2, accent: 0 },
  '3/4': { temps: 3, accent: 0 },
  '4/4': { temps: 4, accent: 2 },
  '6/8': { temps: 6, accent: 3 },
  '9/8': { temps: 9, accent: 3 },
  '12/8': { temps: 12, accent: 3 },
}
export const infoMesure = (m: string) => MESURES[m] ?? MESURES['4/4']

const DEGRES: Record<string, number> = {
  d: 0, di: 1, de: 1, ra: 1, r: 2, ri: 3, re: 3, ma: 3, m: 4, f: 5, fi: 6, fe: 6,
  s: 7, si: 8, se: 8, l: 9, li: 10, le: 10, ta: 10, t: 11,
}
const NOTE = /^([a-z]+)([',]*)$/

type Atome = { type: 'note'; demi: number } | { type: 'tenue' } | { type: 'silence' }

function lireAtome(s: string): Atome | null {
  if (s === '' || s === '0' || s === '*') return { type: 'silence' }
  if (s === '-') return { type: 'tenue' }
  const m = NOTE.exec(s)
  if (!m || !(m[1] in DEGRES)) return null
  let demi = DEGRES[m[1]]
  for (const c of m[2]) demi += c === "'" ? 12 : -12
  return { type: 'note', demi }
}

/** Uniformise tirets, apostrophes et espaces (copier-coller, claviers mobiles). */
export const normaliser = (s: string) =>
  s.replace(/[–—−]/g, '-').replace(/[’‘ʼ′`]/g, "'").replace(/\s+/g, '').toLowerCase()

export interface Fragment { atome: Atome; debut: number; duree: number } // en fraction de temps

/** Découpe un temps. Renvoie null si la notation est invalide. */
export function lireTemps(brut: string): Fragment[] | null {
  const parts = normaliser(brut).split('.')
  const out: Fragment[] = []
  for (let i = 0; i < parts.length; i++) {
    const sous = parts[i].split(';')
    for (let j = 0; j < sous.length; j++) {
      const atome = lireAtome(sous[j])
      if (!atome) return null
      const duree = 1 / parts.length / sous.length
      out.push({ atome, debut: i / parts.length + j * duree, duree })
    }
  }
  return out
}

export const tempsValide = (s: string) => lireTemps(s) !== null

/** Affichage : tiret long pour la tenue, virgule pour le quart de temps. */
export const afficher = (s: string) => s.replace(/-/g, '–').replace(/;/g, ',')

export interface NoteJouable { voix: number; midi: number; duree: number; decalage: number }

export function midi(demi: number, tonalite: string, grave: boolean): number {
  const t = (TONALITES as readonly string[]).indexOf(tonalite)
  return 60 + Math.max(0, t) + demi - (grave ? 12 : 0)
}

/** Notes attaquées sur chaque temps, tenues fusionnées dans la durée. */
export function compiler(solfa: Solfa, tonalite: string): NoteJouable[][] {
  const out: NoteJouable[][] = solfa.temps.map(() => [])
  solfa.voix.forEach((vx, v) => {
    let courante: NoteJouable | null = null
    solfa.temps.forEach((t, i) => {
      for (const f of lireTemps(t.v[v] ?? '') ?? []) {
        if (f.atome.type === 'note') {
          courante = { voix: v, midi: midi(f.atome.demi, tonalite, vx.grave), duree: f.duree, decalage: f.debut }
          out[i].push(courante)
        } else if (f.atome.type === 'tenue') {
          if (courante) courante.duree += f.duree
        } else courante = null
      }
    })
  })
  return out
}

// ── Mise en page ─────────────────────────────────────────────────────────
export type Barre = 'mesure' | 'accent' | 'temps'

/** Séparateur placé avant le temps i. */
export function barreAvant(i: number, anacrouse: number, mesure: string): Barre {
  const { temps, accent } = infoMesure(mesure)
  if (i === 0) return 'mesure'
  const pos = (((i - anacrouse) % temps) + temps) % temps
  if (pos === 0) return 'mesure'
  return accent && pos % accent === 0 ? 'accent' : 'temps'
}

/** Bornes [début, fin[ de la mesure contenant le temps i. */
export function bornesMesure(i: number, solfa: Solfa, mesure: string): [number, number] {
  const n = infoMesure(mesure).temps
  const a = solfa.anacrouse
  if (i < a) return [0, Math.min(a, solfa.temps.length)]
  const d = a + Math.floor((i - a) / n) * n
  return [d, Math.min(d + n, solfa.temps.length)]
}

// ── Création / saisie ────────────────────────────────────────────────────
export const VOIX_SATB: Voix[] = [
  { nom: 'S', grave: false }, { nom: 'A', grave: false },
  { nom: 'T', grave: true }, { nom: 'B', grave: true },
]

export const tempsVide = (voix: number, couplets: number): Temps => ({
  v: Array(voix).fill(''), p: Array(couplets).fill(''),
})

export function solfaVide(mesure: string): Solfa {
  return {
    voix: VOIX_SATB,
    anacrouse: 0,
    temps: Array.from({ length: infoMesure(mesure).temps * 4 }, () => tempsVide(4, 1)),
  }
}

export const nbCouplets = (s: Solfa) => s.temps[0]?.p.length ?? 1

/** « s | m : -.f | s : d' » → un élément par temps. Barres et « : » sont équivalents. */
export function decouperLigne(texte: string): string[] {
  const t = texte.replace(/\n/g, ' ').trim().replace(/^\|+/, '').replace(/\|+$/, '')
  if (!t.trim()) return []
  return t.split(/\|+|:/).map(normaliser)
}

/** « A-vi-a, mi-on-dre » → ['A-', 'vi-', 'a,', 'mi-', …] */
export const syllabes = (texte: string) =>
  texte.trim().replace(/-\s+/g, '-').split(/\s+|(?<=-)/).filter(Boolean)

/**
 * Place les syllabes sous les attaques de la première voix à partir d'un temps
 * donné. « _ » saute une note (mélisme).
 */
export function placerParoles(solfa: Solfa, couplet: number, texte: string, depuis: number): Solfa {
  const file = syllabes(texte)
  const temps = solfa.temps.map((t, i) => {
    if (i < depuis) return t
    const attaques = (lireTemps(t.v[0] ?? '') ?? []).filter((f) => f.atome.type === 'note').length
    const mots = file.splice(0, attaques).filter((s) => s !== '_')
    const p = [...t.p]
    p[couplet] = mots.join(' ').replace(/- /g, '-')
    return { ...t, p }
  })
  return { ...solfa, temps }
}
