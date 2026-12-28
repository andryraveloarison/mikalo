import Chargement from '../components/Chargement'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import ChansonModal from '../components/ChansonModal'
import LigneChanson from '../components/LigneChanson'
import { useAdmin } from '../context/AdminContext'
import { listerChansons, messageErreur } from '../lib/supabase'
import { simplifier } from '../lib/format'
import { IcPlus, IcSearch } from '../lib/icons'
import { STATUTS, type ChansonResume, type Statut } from '../types'

export default function ChansonsPage() {
  const { admin } = useAdmin()
  const navigate = useNavigate()
  const [chansons, setChansons] = useState<ChansonResume[] | null>(null)
  const [erreur, setErreur] = useState('')
  const [q, setQ] = useState('')
  const [statut, setStatut] = useState<Statut | null>(null)
  const [creation, setCreation] = useState(false)

  useEffect(() => { listerChansons().then(setChansons, (e) => setErreur(messageErreur(e))) }, [])

  const liste = (chansons ?? []).filter((c) =>
    (!statut || c.statut === statut) && simplifier(`${c.titre} ${c.auteur}`).includes(simplifier(q.trim())))

  return (
    <>
      <div className="section-title">
        <h2>Chansons</h2>
        {admin && <button className="btn small primary" onClick={() => setCreation(true)}><IcPlus size={16} /> Chanson</button>}
      </div>
      <label className="recherche"><IcSearch size={18} />
        <input type="search" placeholder="Titre ou auteur" aria-label="Rechercher" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      <div className="filtres">
        <button aria-pressed={!statut} onClick={() => setStatut(null)}>Toutes</button>
        {(Object.keys(STATUTS) as Statut[]).map((s) => (
          <button key={s} aria-pressed={statut === s} onClick={() => setStatut(s)}>{STATUTS[s]}</button>
        ))}
      </div>
      {erreur && <div className="banner" role="alert">{erreur}</div>}
      {!erreur && !chansons && <Chargement />}
      {chansons && !liste.length && (
        <p className="vide">{chansons.length ? 'Aucune chanson ne correspond.' : 'Aucune chanson pour le moment.'}</p>
      )}
      {liste.map((c) => <LigneChanson key={c.id} c={c} />)}
      {creation && (
        <ChansonModal onClose={() => setCreation(false)} onSaved={(c) => navigate(`/chanson/${c.id}`)} />
      )}
    </>
  )
}
