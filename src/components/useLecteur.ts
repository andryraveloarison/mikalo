import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Solfa } from '../types'
import { barreAvant, compiler } from '../lib/solfa'
import { Lecteur, type Reglages } from '../lib/lecteur'

type Options = Omit<Reglages, 'estTempsFort'>

/** Relie le lecteur audio à React : temps courant, lecture/pause, réglages à chaud. */
export function useLecteur(solfa: Solfa | null, tonalite: string, mesure: string, options: Options) {
  const [enLecture, setEnLecture] = useState(false)
  const [courant, setCourant] = useState<number | null>(null)
  const anacrouse = solfa?.anacrouse ?? 0

  const reglages: Reglages = {
    ...options,
    estTempsFort: (i) => barreAvant(i, anacrouse, mesure) === 'mesure' && !(i === 0 && anacrouse > 0),
  }
  const ref = useRef<Lecteur | null>(null)
  ref.current ??= new Lecteur(reglages, setCourant, () => { setEnLecture(false); setCourant(null) })
  useEffect(() => { ref.current!.regler(reglages) })
  useEffect(() => () => ref.current!.arreter(), [])

  const notes = useMemo(() => (solfa ? compiler(solfa, tonalite) : []), [solfa, tonalite])

  const pause = useCallback(() => { ref.current!.arreter(); setEnLecture(false) }, [])
  const jouer = (depuis: number) => {
    if (!notes.length) return
    ref.current!.regler(reglages)
    ref.current!.jouer(notes, depuis)
    setCourant(depuis)
    setEnLecture(true)
  }
  return { enLecture, courant, setCourant, jouer, pause }
}
