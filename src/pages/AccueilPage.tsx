import Chargement from '../components/Chargement'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import CarteDate from '../components/CarteDate'
import Modal from '../components/Modal'
import { useAdmin } from '../context/AdminContext'
import { aujourdhui } from '../lib/format'
import { IcEdit } from '../lib/icons'
import { enregistrerDescription, lireDescription, listerChansons, listerProgrammes, messageErreur } from '../lib/supabase'
import type { ChansonResume, Programme } from '../types'
import portrait from '../assets/photos/958700386264582.jpg'

const FACEBOOK = 'https://www.facebook.com/profile.php?id=100063738895070'
const PAR_DEFAUT = `Mikalo est un groupe a cappella : rien que des voix, sans instrument.

Nous chantons en malgache, en français et en anglais, et nous reprenons aussi des chants de Noël.

N'oubliez pas vos écouteurs à basses profondes !`

// Dernier texte lu, gardé sur l'appareil : il s'affiche sans attendre le réseau.
const CLE = 'mikalo.description'
const texteGarde = () => { try { return localStorage.getItem(CLE) } catch { return null } }
const garder = (t: string) => { try { localStorage.setItem(CLE, t) } catch { /* ignore */ } }

export default function AccueilPage() {
  const { admin } = useAdmin()
  const [texte, setTexte] = useState<string | null>(texteGarde) // null : en cours de lecture
  const [brouillon, setBrouillon] = useState<string | null>(null)
  const [erreur, setErreur] = useState('')
  const [prochaine, setProchaine] = useState<{ p: Programme; chansons: ChansonResume[] } | null>(null)

  useEffect(() => {
    lireDescription().then((t) => {
      setTexte(t ?? PAR_DEFAUT)
      garder(t ?? PAR_DEFAUT)
    }, () => setTexte((x) => x ?? PAR_DEFAUT))
    // Sans réseau, l'accueil reste lisible : la page Programme affichera l'erreur.
    Promise.all([listerProgrammes(), listerChansons()]).then(([l, chansons]) => {
      const p = l.find((x) => x.date_prog >= aujourdhui())
      if (p) setProchaine({ p, chansons })
    }, () => {})
  }, [])

  async function enregistrer() {
    const t = brouillon!.trim()
    if (!t) return setErreur('Écris une description.')
    try {
      await enregistrerDescription(t)
      setTexte(t)
      garder(t)
      setBrouillon(null)
    } catch (e) { setErreur(messageErreur(e)) }
  }

  return (
    <>
      <div className="accueil">
        <div className="photo-groupe"><img src={portrait} width={1068} height={1600} alt="Les six chanteurs de Mikalo, en portrait de studio" /></div>
        <section className="presentation">
          {texte === null && <Chargement />}
          {texte?.split(/\n\s*\n/).map((p, i) => <p key={i} style={{ animationDelay: `${0.25 + Math.min(i, 5) * 0.12}s` }}>{p}</p>)}
          {admin && texte !== null && (
            <button className="lien" onClick={() => { setErreur(''); setBrouillon(texte) }}><IcEdit size={16} /> Modifier la description</button>
          )}
          <a className="lien" href={FACEBOOK} target="_blank" rel="noreferrer">Notre page Facebook</a>
        </section>
      </div>

      {prochaine && (
        <section>
          <div className="section-title">
            <h2>Prochaine date</h2>
            <Link className="lien" to="/programme">Tout le programme</Link>
          </div>
          <CarteDate p={prochaine.p} chansons={prochaine.chansons} />
        </section>
      )}

      {brouillon !== null && (
        <Modal titre="Description du groupe" action="Enregistrer" erreur={erreur}
          onClose={() => setBrouillon(null)} onSubmit={enregistrer}>
          <label className="field">Texte de l'accueil
            <textarea rows={10} maxLength={3000} value={brouillon} onChange={(e) => setBrouillon(e.target.value)} />
          </label>
        </Modal>
      )}
    </>
  )
}
