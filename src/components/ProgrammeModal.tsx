import { useState } from 'react'
import Modal from './Modal'
import { TYPES_PROGRAMME, type ChansonResume, type Programme, type TypeProgramme } from '../types'
import { enregistrerProgramme, messageErreur, supprimerProgramme } from '../lib/supabase'
import { aujourdhui } from '../lib/format'
import { IcClose, IcDown, IcUp } from '../lib/icons'

interface Props {
  programme?: Programme
  chansons: ChansonResume[]
  onClose: () => void
  onSaved: () => void
}

export default function ProgrammeModal({ programme, chansons, onClose, onSaved }: Props) {
  const [f, setF] = useState<Omit<Programme, 'id'>>(programme ?? {
    titre: 'Répétition', type: 'repetition', date_prog: aujourdhui(), heure: '', lieu: '', notes: '', chansons: [],
  })
  const [erreur, setErreur] = useState('')
  const maj = (x: Partial<typeof f>) => setF({ ...f, ...x })

  function deplacer(i: number, d: number) {
    const l = [...f.chansons]
    ;[l[i], l[i + d]] = [l[i + d], l[i]]
    maj({ chansons: l })
  }

  async function enregistrer() {
    if (!f.titre.trim() || !f.date_prog) return setErreur('Le titre et la date sont obligatoires.')
    try { await enregistrerProgramme(programme?.id ?? null, f); onSaved() } catch (e) {
      const m = messageErreur(e)
      setErreur(m.includes('type_check') ? 'Ce type n\'est pas encore activé : exécute sql/programme_types.sql dans Supabase.' : m)
    }
  }
  async function supprimer() {
    if (!programme || !confirm(`Supprimer « ${programme.titre} » du programme ? Les chansons sont conservées.`)) return
    try { await supprimerProgramme(programme.id); onSaved() } catch (e) { setErreur(messageErreur(e)) }
  }

  return (
    <Modal titre={programme ? 'Modifier la date' : 'Nouvelle date'} action="Enregistrer"
      erreur={erreur} onClose={onClose} onSubmit={enregistrer} onDelete={programme && supprimer}>
      <div className="field-row">
        <label className="field">Type
          <select value={f.type} onChange={(e) => {
            const type = e.target.value as TypeProgramme
            // Le titre suit le type tant qu'il n'a pas été personnalisé.
            const parDefaut = !f.titre.trim() || Object.values(TYPES_PROGRAMME).includes(f.titre)
            maj({ type, titre: parDefaut ? TYPES_PROGRAMME[type] : f.titre })
          }}>
            {Object.entries(TYPES_PROGRAMME).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="field">Titre<input value={f.titre} onChange={(e) => maj({ titre: e.target.value })} /></label>
      </div>
      <div className="field-row">
        <label className="field">Date<input type="date" value={f.date_prog} onChange={(e) => maj({ date_prog: e.target.value })} /></label>
        <label className="field">Heure<input type="time" value={f.heure} onChange={(e) => maj({ heure: e.target.value })} /></label>
      </div>
      <label className="field">Lieu<input value={f.lieu} onChange={(e) => maj({ lieu: e.target.value })} /></label>

      <div className="field">Chansons, dans l'ordre
        <ol className="ordre">
          {f.chansons.map((id, i) => (
            <li key={id}>
              <span>{chansons.find((c) => c.id === id)?.titre ?? '…'}</span>
              <button type="button" className="mini" aria-label="Monter" disabled={i === 0} onClick={() => deplacer(i, -1)}><IcUp size={16} /></button>
              <button type="button" className="mini" aria-label="Descendre" disabled={i === f.chansons.length - 1} onClick={() => deplacer(i, 1)}><IcDown size={16} /></button>
              <button type="button" className="mini" aria-label="Retirer" onClick={() => maj({ chansons: f.chansons.filter((x) => x !== id) })}><IcClose size={16} /></button>
            </li>
          ))}
        </ol>
        <select aria-label="Ajouter une chanson" value="" onChange={(e) => maj({ chansons: [...f.chansons, e.target.value] })}>
          <option value="">Ajouter une chanson…</option>
          {chansons.filter((c) => !f.chansons.includes(c.id)).map((c) => <option key={c.id} value={c.id}>{c.titre}</option>)}
        </select>
      </div>
      <label className="field">Notes<textarea rows={2} value={f.notes} onChange={(e) => maj({ notes: e.target.value })} /></label>
    </Modal>
  )
}
