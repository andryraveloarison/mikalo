import { Link } from 'react-router-dom'
import { STATUTS, type ChansonResume } from '../types'

export default function LigneChanson({ c }: { c: ChansonResume }) {
  return (
    <Link to={`/chanson/${c.id}`} className="ligne-chanson">
      <span className="meta">
        <b>{c.titre}</b>
        <small>{c.auteur && `${c.auteur}, `}<i className={c.statut}>{STATUTS[c.statut].toLowerCase()}</i></small>
      </span>
      <span className="ton" title={`Do = ${c.tonalite}`}>{c.tonalite}</span>
    </Link>
  )
}
