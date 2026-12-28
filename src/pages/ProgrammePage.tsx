import Chargement from '../components/Chargement'
import { useCallback, useEffect, useState } from 'react'
import CarteDate from '../components/CarteDate'
import LigneChanson from '../components/LigneChanson'
import ProgrammeModal from '../components/ProgrammeModal'
import { useAdmin } from '../context/AdminContext'
import { listerChansons, listerProgrammes, messageErreur } from '../lib/supabase'
import { aujourdhui } from '../lib/format'
import { IcPlus } from '../lib/icons'
import type { ChansonResume, Programme } from '../types'

export default function ProgrammePage() {
  const { admin } = useAdmin()
  const [chansons, setChansons] = useState<ChansonResume[] | null>(null)
  const [programmes, setProgrammes] = useState<Programme[]>([])
  const [erreur, setErreur] = useState('')
  const [modal, setModal] = useState<Programme | 'nouveau' | null>(null)
  const [passes, setPasses] = useState(false)

  const charger = useCallback(async () => {
    try {
      const [c, p] = await Promise.all([listerChansons(), listerProgrammes()])
      setChansons(c)
      setProgrammes(p)
      setErreur('')
    } catch (e) { setErreur(messageErreur(e)) }
  }, [])
  useEffect(() => { void charger() }, [charger])

  if (erreur) return <div className="banner" role="alert">{erreur}</div>
  if (!chansons) return <Chargement />

  const auj = aujourdhui()
  const aApprendre = chansons.filter((c) => c.statut !== 'acquise')
  const visibles = passes
    ? programmes.filter((p) => p.date_prog < auj).reverse()
    : programmes.filter((p) => p.date_prog >= auj)

  return (
    <>
      {aApprendre.length > 0 && (
        <section>
          <div className="section-title"><h2>À apprendre</h2></div>
          <div className="liste">{aApprendre.map((c) => <LigneChanson key={c.id} c={c} />)}</div>
        </section>
      )}

      <div className="section-title">
        <h2>{passes ? 'Dates passées' : 'Prochaines dates'}</h2>
        <span className="actions">
          <button className="btn small" onClick={() => setPasses(!passes)}>{passes ? 'À venir' : 'Passées'}</button>
          {admin && <button className="btn small primary" onClick={() => setModal('nouveau')}><IcPlus size={16} /> Date</button>}
        </span>
      </div>
      {visibles.length === 0 && (
        <p className="vide">{passes ? 'Aucune date passée.' : 'Aucune date prévue.'}</p>
      )}
      {visibles.map((p) => (
        <CarteDate key={p.id} p={p} chansons={chansons} onModifier={admin ? () => setModal(p) : undefined} />
      ))}

      {modal && (
        <ProgrammeModal programme={modal === 'nouveau' ? undefined : modal} chansons={chansons}
          onClose={() => setModal(null)} onSaved={() => { setModal(null); void charger() }} />
      )}
    </>
  )
}
