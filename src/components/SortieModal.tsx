import { useState } from 'react'
import Modal from './Modal'
import { useEnvoi } from './useEnvoi'
import type { Sortie, TypeSortie } from '../types'
import { enregistrerSortie, messageErreur, supprimerSortie } from '../lib/supabase'

interface Props { sortie?: Sortie; type: TypeSortie; onClose: () => void; onSaved: () => void }

export default function SortieModal({ sortie, type, onClose, onSaved }: Props) {
  const [f, setF] = useState<Omit<Sortie, 'id'>>(
    sortie ?? { type, format: 'paysage', titre: '', description: '', lien: '', audio: null, date_sortie: null })
  const [fichier, setFichier] = useState<File | null>(null)
  const [erreur, setErreur] = useState('')
  const { envoi, envoyer } = useEnvoi()
  const maj = (x: Partial<typeof f>) => setF({ ...f, ...x })

  async function enregistrer() {
    if (!f.titre.trim()) return setErreur('Le titre est obligatoire.')
    const lien = f.lien?.trim() ?? ''
    if (lien && !/^https?:\/\//i.test(lien)) return setErreur('Le lien doit commencer par https://')
    if (!lien && !f.audio && !fichier) return setErreur(f.type === 'clip' ? 'Choisis la vidéo ou colle un lien.' : 'Choisis le fichier audio.')
    if (fichier && fichier.size > 50 * 1024 * 1024) return setErreur('Le fichier dépasse 50 Mo : réduis-le avant de l\'envoyer.')
    setErreur('')
    try {
      const audio = fichier ? await envoyer(fichier, f.titre.trim()) : f.audio
      maj({ audio })
      setFichier(null) // déjà envoyé : pas de second envoi si l'enregistrement échoue
      await enregistrerSortie(sortie?.id ?? null, { ...f, audio })
      onSaved()
    } catch (e) { setErreur(messageErreur(e)) }
  }
  async function supprimer() {
    if (!sortie || !confirm(`Retirer « ${sortie.titre} » des sorties ? La publication d'origine n'est pas touchée.`)) return
    try { await supprimerSortie(sortie.id); onSaved() } catch (e) { setErreur(messageErreur(e)) }
  }

  return (
    <Modal titre={sortie ? 'Modifier la sortie' : 'Nouvelle sortie'} action="Enregistrer" envoi={envoi} erreur={erreur}
      onClose={onClose} onSubmit={enregistrer} onDelete={sortie && supprimer}>
      <div className="field-row">
        <label className="field">Type
          <select value={f.type} onChange={(e) => maj({ type: e.target.value as TypeSortie })}>
            <option value="audio">Audio</option>
            <option value="clip">Clip</option>
          </select>
        </label>
        {f.type === 'clip' && <label className="field">Format
          <select value={f.format} onChange={(e) => maj({ format: e.target.value as Sortie['format'] })}>
            <option value="paysage">Paysage</option>
            <option value="carre">Carré</option>
            <option value="portrait">Portrait</option>
            <option value="externe">S'ouvre à part</option>
          </select>
        </label>}
        <label className="field">Date de sortie
          <input type="date" value={f.date_sortie ?? ''} onChange={(e) => maj({ date_sortie: e.target.value || null })} />
        </label>
      </div>
      <label className="field">Titre<input autoFocus={!sortie} value={f.titre} onChange={(e) => maj({ titre: e.target.value })} /></label>
      <label className="field">{f.audio ? 'Remplacer le fichier' : f.type === 'clip' ? 'Vidéo du clip (mp4, 50 Mo max), lue dans l\'app' : 'Fichier audio, ou vidéo dont on garde le son'}
        <input type="file" accept={f.type === 'clip' ? 'video/*' : 'audio/*,video/*'} onChange={(e) => setFichier(e.target.files?.[0] ?? null)} />
      </label>
      <label className="field">{f.type === 'clip' ? 'Ou lien du clip (Facebook, YouTube…)' : 'Publication liée (facultatif, sert pour la pochette)'}
        <input type="url" value={f.lien ?? ''} onChange={(e) => maj({ lien: e.target.value })} />
      </label>
      <label className="field">Description<input value={f.description} onChange={(e) => maj({ description: e.target.value })} /></label>
    </Modal>
  )
}
