import { Link } from 'react-router-dom'
import { dateLongue, partieDate } from '../lib/format'
import { IcEdit } from '../lib/icons'
import { TYPES_PROGRAMME, type ChansonResume, type Programme } from '../types'

/** « Prise de son, 18:00, chez Aniel » : le type n'est répété que si le titre est personnalisé. */
const details = (p: Programme) =>
  [p.titre !== TYPES_PROGRAMME[p.type] && TYPES_PROGRAMME[p.type], p.heure, p.lieu].filter(Boolean).join(', ')

interface Props {
  p: Programme
  chansons: ChansonResume[]
  onModifier?: () => void
}

export default function CarteDate({ p, chansons, onModifier }: Props) {
  return (
    <article className={`date ${p.type}`}>
      <time dateTime={p.date_prog} aria-label={dateLongue(p.date_prog)}>
        <span>{partieDate(p.date_prog, { weekday: 'short' })}</span>
        <b>{partieDate(p.date_prog, { day: 'numeric' })}</b>
        <span>{partieDate(p.date_prog, { month: 'short' })}</span>
      </time>
      <div className="date-corps">
        <header>
          <h3>{p.titre}</h3>
          {onModifier && <button className="mini" aria-label={`Modifier ${p.titre}`} onClick={onModifier}><IcEdit size={17} /></button>}
        </header>
        {details(p) && <p className="date-details">{details(p)}</p>}
        {p.notes && <p className="date-notes">{p.notes}</p>}
        {p.chansons.length > 0 && (
          <ol className="titres">
            {p.chansons.map((id) => {
              const c = chansons.find((x) => x.id === id)
              return c && <li key={id}><Link to={`/chanson/${id}`}><span>{c.titre}</span><small>{c.tonalite}</small></Link></li>
            })}
          </ol>
        )}
      </div>
    </article>
  )
}
