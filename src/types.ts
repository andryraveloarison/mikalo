export type Statut = 'a_apprendre' | 'en_cours' | 'acquise'

export const STATUTS: Record<Statut, string> = {
  a_apprendre: 'À apprendre',
  en_cours: 'En cours',
  acquise: 'Acquise',
}

/** Une voix du solfa. `grave` = sonne une octave plus bas (ténor, basse). */
export interface Voix {
  nom: string
  grave: boolean
}

/** Un temps (une « case » entre deux séparateurs), toutes voix confondues. */
export interface Temps {
  v: string[]      // notation par voix, ex. "m", "-.f", "d'"
  p: string[]      // syllabes par couplet
  repere?: string  // indication au-dessus de la portée (Refrain, Miadanadana…)
}

export interface Solfa {
  voix: Voix[]
  anacrouse: number // nb de temps avant la première barre (0 = aucun)
  temps: Temps[]
}

/** `fichier` : nom dans le bucket mikalo-audios. */
export interface AudioChanson {
  titre: string
  fichier: string
}

export interface Chanson {
  id: string
  titre: string
  auteur: string
  statut: Statut
  tonalite: string
  mesure: string
  tempo: number
  paroles: string
  notes: string
  lien: string
  solfa: Solfa | null
  audios?: AudioChanson[]
  created_at: string
  updated_at: string
}

export type ChansonResume = Pick<Chanson, 'id' | 'titre' | 'auteur' | 'statut' | 'tonalite' | 'mesure'>

export type TypeProgramme = 'repetition' | 'concert' | 'reunion' | 'prise_son' | 'clip'

export const TYPES_PROGRAMME: Record<TypeProgramme, string> = {
  repetition: 'Répétition',
  concert: 'Concert',
  reunion: 'Réunion',
  prise_son: 'Prise de son',
  clip: 'Clip',
}

export interface Programme {
  id: string
  titre: string
  type: TypeProgramme
  date_prog: string
  heure: string
  lieu: string
  notes: string
  chansons: string[] // ids, dans l'ordre de passage
}

export type TypeSortie = 'audio' | 'clip'

export interface Sortie {
  id: string
  type: TypeSortie
  format: 'paysage' | 'carre' | 'portrait' | 'externe' // externe : non intégrable, s'ouvre dans un onglet
  titre: string
  description: string
  lien: string | null
  audio?: string | null // fichier (son, ou vidéo) dans le bucket mikalo-audios
  date_sortie: string | null
}

export interface Photo {
  id: string
  nom: string
  description?: string
  date_photo?: string | null
}
