import Chargement, { Roue } from './Chargement'
import { useCallback, useEffect, useState } from 'react'
import { useAdmin } from '../context/AdminContext'
import Modal from './Modal'
import { ajouterPhoto, listerPhotos, messageErreur, modifierPhoto, photoEnPremier, supprimerPhoto, urlPhoto } from '../lib/supabase'
import { dateComplete } from '../lib/format'
import { PHOTOS_LOCALES } from '../lib/medias'
import { IcClose, IcPlus } from '../lib/icons'
import type { Photo } from '../types'

const LOCALES: Photo[] = Object.keys(PHOTOS_LOCALES).reverse().map((id) => ({ id, nom: `${id}.jpg` }))

export default function Galerie() {
  const { admin } = useAdmin()
  const [photos, setPhotos] = useState<Photo[] | null>(null)
  const [figee, setFigee] = useState(false) // table absente
  const [ouverte, setOuverte] = useState<Photo | null>(null)
  const [aDecrire, setADecrire] = useState<Photo | null>(null)
  const [texte, setTexte] = useState('')
  const [date, setDate] = useState('')
  const [erreurTexte, setErreurTexte] = useState('')
  const [erreur, setErreur] = useState('')
  const [etat, setEtat] = useState('')

  const charger = useCallback(async () => {
    try {
      const p = await listerPhotos()
      setFigee(!p)
      setPhotos(p ?? LOCALES)
    } catch (e) {
      setErreur(messageErreur(e))
      setPhotos((x) => x ?? LOCALES)
    }
  }, [])
  useEffect(() => { void charger() }, [charger])
  useEffect(() => {
    if (!ouverte) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOuverte(null)
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [ouverte])

  async function agir(texte: string, action: () => Promise<void>) {
    setErreur('')
    setEtat(texte)
    try { await action() } catch (e) { setErreur(messageErreur(e)) }
    await charger()
    setEtat('')
  }

  const ajouter = (fichiers: File[]) => agir('Envoi…', async () => {
    for (const [i, f] of fichiers.entries()) {
      setEtat(`Envoi ${i + 1} sur ${fichiers.length}…`)
      await ajouterPhoto(f)
    }
  })
  function supprimer(p: Photo) {
    if (!confirm("Supprimer cette photo de l'app ? C'est définitif.")) return
    setOuverte(null)
    void agir('Suppression…', () => supprimerPhoto(p.id))
  }

  function decrire(p: Photo) {
    setOuverte(null)
    setErreurTexte('')
    setTexte(p.description ?? '')
    setDate(p.date_photo ?? '')
    setADecrire(p)
  }
  async function enregistrerTexte() {
    try {
      await modifierPhoto(aDecrire!.id, date || null, texte)
      setADecrire(null)
      await charger()
    } catch (e) { setErreurTexte(messageErreur(e)) }
  }

  const modifiable = admin && !figee
  return (
    <>
      {admin && figee && <div className="banner">Pour modifier les photos, exécute <code>sql/photos.sql</code> dans Supabase (SQL Editor).</div>}
      {erreur && <div className="banner" role="alert">{erreur}</div>}
      {modifiable && (
        <div className="galerie-outils">
          <label className={`btn small primary ${etat ? 'occupe' : ''}`}>
            {etat ? <><Roue taille={16} /> {etat}</> : <><IcPlus size={16} /> Ajouter des photos</>}
            <input type="file" accept="image/*" multiple disabled={!!etat} onChange={(e) => {
              const f = [...(e.target.files ?? [])]
              e.target.value = ''
              if (f.length) void ajouter(f)
            }} />
          </label>
          <span className="muted">Touche une photo pour la dater, la décrire, la supprimer ou la mettre en premier.</span>
        </div>
      )}
      {!photos && <Chargement />}
      {photos && !photos.length && <p className="vide">Aucune photo pour le moment.</p>}
      <div className="galerie">
        {photos?.map((p, i) => (
          <figure key={p.id}>
            <button aria-label={`Agrandir la photo ${i + 1}`} onClick={() => setOuverte(p)}><img src={urlPhoto(p.nom)} alt={p.description ?? ''} loading="lazy" /></button>
            {p.date_photo
              ? <figcaption><time dateTime={p.date_photo}>{dateComplete(p.date_photo)}</time></figcaption>
              : modifiable && <button className="lien" onClick={() => decrire(p)}>Ajouter la date</button>}
          </figure>
        ))}
      </div>
      {ouverte && (
        <div className="visionneuse" role="dialog" aria-modal="true" aria-label="Photo" onClick={() => setOuverte(null)}>
          <img src={urlPhoto(ouverte.nom)} alt={ouverte.description || 'Le groupe Mikalo'} />
          {(ouverte.description || ouverte.date_photo) && (
            <p>
              {ouverte.description}
              {ouverte.date_photo && <time dateTime={ouverte.date_photo}>{dateComplete(ouverte.date_photo)}</time>}
            </p>
          )}
          <button className="fermer" autoFocus aria-label="Fermer"><IcClose size={24} /></button>
          {modifiable && !etat && (
            <div className="visionneuse-actions" onClick={(e) => e.stopPropagation()}>
              <button className="btn" onClick={() => decrire(ouverte)}>Modifier</button>
              <button className="btn" onClick={() => { setOuverte(null); void agir('Déplacement…', () => photoEnPremier(ouverte.id)) }}>En premier</button>
              <button className="btn danger" onClick={() => supprimer(ouverte)}>Supprimer</button>
            </div>
          )}
        </div>
      )}
      {aDecrire && (
        <Modal titre="Modifier la photo" action="Enregistrer" erreur={erreurTexte}
          onClose={() => setADecrire(null)} onSubmit={enregistrerTexte}>
          <img className="apercu" src={urlPhoto(aDecrire.nom)} alt="" />
          <label className="field">Date
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="field">Titre ou description, visible quand on ouvre la photo
            <textarea rows={3} maxLength={500} placeholder="Où, quand, avec qui…" value={texte} onChange={(e) => setTexte(e.target.value)} />
          </label>
        </Modal>
      )}
    </>
  )
}
