import { useState } from 'react'
import Modal from './Modal'
import { useEnvoi } from './useEnvoi'
import { IcClose, IcDown, IcUp } from '../lib/icons'
import { STATUTS, type AudioChanson, type Chanson, type Statut } from '../types'
import { enregistrerChanson, messageErreur, supprimerChanson } from '../lib/supabase'

/** Audio déjà en ligne (`fichier`) ou choisi mais pas encore envoyé (`nouveau`). */
type Piste = { titre: string; fichier?: string; nouveau?: File }

interface Props {
  chanson?: Chanson
  onClose: () => void
  onSaved: (c: Chanson) => void
  onDeleted?: () => void
}

export default function ChansonModal({ chanson, onClose, onSaved, onDeleted }: Props) {
  const [f, setF] = useState({
    titre: chanson?.titre ?? '', auteur: chanson?.auteur ?? '',
    statut: chanson?.statut ?? ('a_apprendre' as Statut), lien: chanson?.lien ?? '',
    paroles: chanson?.paroles ?? '', notes: chanson?.notes ?? '',
  })
  const [audios, setAudios] = useState<Piste[]>(chanson?.audios ?? [])
  const [erreur, setErreur] = useState('')
  const { envoi, envoyer } = useEnvoi()
  const champ = (k: keyof typeof f) => ({
    value: f[k],
    onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }),
  })

  function monter(i: number) {
    const l = [...audios]
    ;[l[i - 1], l[i]] = [l[i], l[i - 1]]
    setAudios(l)
  }

  async function enregistrer() {
    if (!f.titre.trim()) return setErreur('Le titre est obligatoire.')
    if (f.lien && !/^https?:\/\//i.test(f.lien)) return setErreur('Le lien doit commencer par https://')
    if (audios.some((a) => !a.titre.trim())) return setErreur('Donne un titre à chaque audio.')
    const lourd = audios.find((a) => a.nouveau && a.nouveau.size > 50 * 1024 * 1024)
    if (lourd) return setErreur(`« ${lourd.titre} » dépasse 50 Mo : exporte-le en mp3.`)
    setErreur('')
    try {
      const pistes = [...audios]
      const liste: AudioChanson[] = []
      for (const [i, a] of pistes.entries()) {
        const fichier = a.fichier ?? await envoyer(a.nouveau!, a.titre.trim())
        pistes[i] = { titre: a.titre.trim(), fichier }
        setAudios([...pistes]) // déjà envoyé : pas de second envoi si la suite échoue
        liste.push({ titre: a.titre.trim(), fichier })
      }
      const champs = { ...f, audios: liste }
      const c = await enregistrerChanson(chanson?.id ?? null,
        chanson ? { ...champs, updated_at: chanson.updated_at } : champs)
      if (liste.length && !c.audios)
        return setErreur("Les audios n'ont pas été gardés : exécute sql/chansons_audio.sql dans Supabase, puis rouvre la chanson.")
      onSaved(c)
    } catch (e) { setErreur(messageErreur(e)) }
  }

  async function supprimer() {
    if (!chanson || !confirm(`Supprimer « ${chanson.titre} » et son solfa ? C'est définitif.`)) return
    try { await supprimerChanson(chanson.id); onDeleted?.() } catch (e) { setErreur(messageErreur(e)) }
  }

  return (
    <Modal titre={chanson ? 'Modifier la chanson' : 'Nouvelle chanson'} action="Enregistrer" envoi={envoi}
      erreur={erreur} onClose={onClose} onSubmit={enregistrer} onDelete={chanson && supprimer}>
      <label className="field">Titre<input autoFocus={!chanson} {...champ('titre')} /></label>
      <label className="field">Auteur, compositeur<input {...champ('auteur')} /></label>
      <label className="field">Où en est le groupe
        <select {...champ('statut')}>
          {Object.entries(STATUTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label className="field">Paroles<textarea rows={7} {...champ('paroles')} /></label>
      <div className="field">Audios
        {audios.map((a, i) => (
          <div className="ligne-audio" key={a.fichier ?? `${a.nouveau!.name}-${a.nouveau!.size}-${i}`}>
            <input aria-label={`Titre de l'audio ${i + 1}`} placeholder="Titre (Complet, Soprano…)" value={a.titre}
              onChange={(e) => setAudios(audios.map((x, j) => (j === i ? { ...x, titre: e.target.value } : x)))} />
            <button type="button" className="mini" aria-label="Monter" disabled={i === 0} onClick={() => monter(i)}><IcUp size={16} /></button>
            <button type="button" className="mini" aria-label="Descendre" disabled={i === audios.length - 1} onClick={() => monter(i + 1)}><IcDown size={16} /></button>
            <button type="button" className="mini" aria-label={`Retirer ${a.titre}`} onClick={() => setAudios(audios.filter((_, j) => j !== i))}><IcClose size={16} /></button>
          </div>
        ))}
        <label className="btn small choisir">Ajouter des audios
          <input type="file" accept="audio/*,video/*" multiple onChange={(e) => {
            const nouveaux = [...(e.target.files ?? [])].map((x) => ({ titre: x.name.replace(/\.[^.]+$/, ''), nouveau: x }))
            e.target.value = ''
            setAudios([...audios, ...nouveaux])
          }} />
        </label>
      </div>
      <label className="field">Lien d'écoute (YouTube, Facebook…)<input type="url" {...champ('lien')} /></label>
      <label className="field">Notes de travail<textarea rows={2} {...champ('notes')} /></label>
    </Modal>
  )
}
