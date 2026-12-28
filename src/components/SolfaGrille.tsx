import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Solfa } from '../types'
import { afficher, barreAvant, infoMesure, nbCouplets, tempsValide } from '../lib/solfa'

export interface Case { temps: number; ligne: number } // ligne : voix, puis couplets

interface Props {
  solfa: Solfa
  mesure: string
  courant?: number | null                 // temps en cours de lecture
  boucle?: [number, number] | null
  selection?: Case | null                 // édition
  voixFortes?: boolean[]                  // false → voix estompée
  onCase: (c: Case) => void
}

/** Grille solfa : une colonne par temps, répartie en lignes selon la largeur. */
export default function SolfaGrille(props: Props) {
  const { solfa, mesure, courant, selection } = props
  const ref = useRef<HTMLDivElement>(null)
  const [largeur, setLargeur] = useState(0)

  useLayoutEffect(() => {
    const el = ref.current!
    setLargeur(el.clientWidth)
    const o = new ResizeObserver(() => setLargeur(el.clientWidth))
    o.observe(el)
    return () => o.disconnect()
  }, [])

  const lignes = useMemo(() => {
    const total = solfa.temps.length
    const parMesure = infoMesure(mesure).temps
    // Largeur mini d'une colonne d'après le contenu le plus long.
    const max = Math.max(3, ...solfa.temps.flatMap((t) => [...t.v, ...t.p].map((s) => s.length)))
    const col = Math.min(84, 14 + max * 8)
    const mesures = Math.max(1, Math.floor((largeur - 22) / (col * parMesure)))
    const out: { debut: number; fin: number; colonnes: number }[] = []
    let debut = 0
    while (debut < total) {
      const colonnes = mesures * parMesure + (debut === 0 ? solfa.anacrouse : 0)
      out.push({ debut, fin: Math.min(total, debut + colonnes), colonnes })
      debut += colonnes
    }
    return out
  }, [solfa, mesure, largeur])

  // Suit la lecture / la saisie quand on change de ligne.
  const cible = courant ?? selection?.temps
  const ligneCible = lignes.findIndex((l) => cible != null && cible >= l.debut && cible < l.fin)
  useEffect(() => {
    if (ligneCible >= 0)
      ref.current?.children[ligneCible]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [ligneCible])

  const dans = (i: number | null | undefined, l: { debut: number; fin: number }) =>
    i != null && i >= l.debut && i < l.fin ? i : null

  return (
    <div className="solfa" ref={ref}>
      {largeur > 0 && lignes.map((l) => (
        <Portee key={l.debut} {...props} {...l} courant={dans(courant, l)}
          selection={selection && dans(selection.temps, l) != null ? selection : null} />
      ))}
    </div>
  )
}

const Portee = memo(function Portee({
  solfa, mesure, courant, boucle, selection, voixFortes, onCase, debut, fin, colonnes,
}: Props & { debut: number; fin: number; colonnes: number }) {
  const nv = solfa.voix.length
  const couplets = nbCouplets(solfa)
  const temps = solfa.temps.slice(debut, fin)

  return (
    <div className="portee" style={{ gridTemplateColumns: `22px repeat(${colonnes}, minmax(0, 1fr))` }}>
      {temps.map((t, k) => t.repere && (
        <span key={`r${k}`} className="repere" style={{ gridRow: 1, gridColumn: `${k + 2} / -1` }}>{t.repere}</span>
      ))}
      {temps.map((_, k) => {
        const i = debut + k
        const enBoucle = boucle && i >= boucle[0] && i < boucle[1]
        return (courant === i || enBoucle) && (
          <span key={`f${k}`} className={courant === i ? 'fond courant' : 'fond boucle'}
            style={{ gridRow: `2 / ${nv + 2}`, gridColumn: k + 2 }} />
        )
      })}
      {solfa.voix.map((v, j) => (
        <span key={`v${j}`} className={`etiquette ${voixFortes?.[j] === false ? 'faible' : ''}`} style={{ gridRow: j + 2, gridColumn: 1 }}>{v.nom}</span>
      ))}
      {Array.from({ length: couplets }, (_, j) => (
        <span key={`c${j}`} className={`etiquette ${j % 2 ? 'paire' : ''}`} style={{ gridRow: nv + 2 + j, gridColumn: 1 }}>
          {couplets > 1 ? `${j + 1}.` : ''}
        </span>
      ))}
      {temps.map((t, k) => {
        const i = debut + k
        const barre = k === 0 ? 'mesure' : barreAvant(i, solfa.anacrouse, mesure)
        const derniere = i === solfa.temps.length - 1 || k === colonnes - 1
        return [...t.v, ...t.p].map((s, ligne) => {
          const voix = ligne < nv
          const classes = [
            voix ? `note ${barre}` : `syllabe ${(ligne - nv) % 2 ? 'paire' : ''}`,
            voix && derniere && 'fin',
            voix && voixFortes?.[ligne] === false && 'faible',
            voix && !tempsValide(s) && 'invalide',
            selection?.temps === i && selection.ligne === ligne && 'choisie',
          ].filter(Boolean).join(' ')
          return (
            <span key={`${i}-${ligne}`} className={classes} style={{ gridRow: ligne + 2, gridColumn: k + 2 }}
              onClick={() => onCase({ temps: i, ligne })}>
              {voix ? afficher(s) : s}
            </span>
          )
        })
      })}
    </div>
  )
})
