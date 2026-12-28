import Chargement from '../components/Chargement'
import { useCallback, useEffect, useState } from 'react'
import Galerie from '../components/Galerie'
import SortieModal from '../components/SortieModal'
import { useAdmin } from '../context/AdminContext'
import { listerSorties, messageErreur, urlFichier } from '../lib/supabase'
import { dateComplete } from '../lib/format'
import { media, pochette } from '../lib/medias'
import { IcEdit, IcLink, IcNote, IcPlay, IcPlus } from '../lib/icons'
import type { Sortie, TypeSortie } from '../types'

type Onglet = TypeSortie | 'photos'

export default function SortiesPage() {
  const { admin } = useAdmin()
  const [sorties, setSorties] = useState<Sortie[] | null>(null)
  const [erreur, setErreur] = useState('')
  const [onglet, setOnglet] = useState<Onglet>('audio')
  const [ouverte, setOuverte] = useState<string | null>(null) // une seule lecture à la fois
  const [modal, setModal] = useState<Sortie | 'nouvelle' | null>(null)

  const charger = useCallback(() => listerSorties().then(
    (s) => { setSorties(s); setErreur('') }, (e) => setErreur(messageErreur(e))), [])
  useEffect(() => { void charger() }, [charger])

  const liste = sorties?.filter((s) => s.type === onglet) ?? []
  const changer = (o: Onglet) => { setOnglet(o); setOuverte(null) }

  return (
    <>
      <div className="section-title">
        <h2>Nos sorties</h2>
        {admin && onglet !== 'photos' && !erreur && (
          <button className="btn small primary" onClick={() => setModal('nouvelle')}><IcPlus size={16} /> {onglet === 'clip' ? 'Clip' : 'Audio'}</button>
        )}
      </div>
      <div className="onglets" role="tablist">
        {([['audio', 'Audios'], ['clip', 'Clips'], ['photos', 'Photos']] as [Onglet, string][]).map(([k, nom]) => (
          <button key={k} role="tab" aria-selected={onglet === k} onClick={() => changer(k)}>{nom}</button>
        ))}
      </div>

      {onglet !== 'photos' && (
        <>
          {erreur && <div className="banner" role="alert">{erreur}</div>}
          {!erreur && !sorties && <Chargement />}
          {sorties && !liste.length && <p className="vide">{onglet === 'clip' ? 'Aucun clip pour le moment.' : 'Aucun audio pour le moment.'}</p>}
          <div className={`sorties ${onglet}`}>
            {liste.map((s) => {
              const Carte = s.type === 'audio' ? CarteAudio : CarteClip
              return <Carte key={s.id} s={s} ouverte={ouverte === s.id} onOuvrir={() => setOuverte(s.id)}
                onModifier={admin ? () => setModal(s) : undefined} />
            })}
          </div>
        </>
      )}

      {onglet === 'photos' && <Galerie />}

      {modal && (
        <SortieModal sortie={modal === 'nouvelle' ? undefined : modal} type={onglet === 'clip' ? 'clip' : 'audio'}
          onClose={() => setModal(null)} onSaved={() => { setModal(null); setOuverte(null); void charger() }} />
      )}
    </>
  )
}

interface CarteProps { s: Sortie; ouverte: boolean; onOuvrir: () => void; onModifier?: () => void }

function Infos({ s, onModifier }: Pick<CarteProps, 's' | 'onModifier'>) {
  return (
    <div className="sortie-infos">
      <div>
        <h3>{s.titre}</h3>
        {s.description && <small>{s.description}</small>}
        {s.date_sortie
          ? <time dateTime={s.date_sortie}>{dateComplete(s.date_sortie)}</time>
          : onModifier && <button className="lien" onClick={onModifier}>Ajouter la date</button>}
      </div>
      {s.type === 'clip' && s.lien && (
        <a className="mini" href={s.lien} target="_blank" rel="noreferrer" aria-label="Ouvrir la publication d'origine"><IcLink size={18} /></a>
      )}
      {onModifier && <button className="mini" aria-label={`Modifier ${s.titre}`} onClick={onModifier}><IcEdit size={18} /></button>}
    </div>
  )
}

/** Son seul : jamais de lecteur vidéo, même si la publication liée en est une. */
function CarteAudio({ s, ouverte, onOuvrir, onModifier }: CarteProps) {
  const m = media(s.lien)
  const src = s.audio ? urlFichier(s.audio) : m?.genre === 'audio' ? m.src : null
  const image = pochette(s.lien)
  return (
    <article className="sortie piste">
      <button className="pochette" disabled={!src || ouverte} aria-label={`Écouter ${s.titre}`} onClick={onOuvrir}>
        {image ? <img src={image} alt="" loading="lazy" /> : <IcNote size={30} />}
        {src && !ouverte && <span className="jouer"><IcPlay size={18} /></span>}
      </button>
      <div className="piste-corps">
        <Infos s={s} onModifier={onModifier} />
        {ouverte && src && <audio src={src} controls autoPlay />}
        {!src && <p className="manque">{onModifier ? 'Fichier audio à ajouter (bouton crayon)' : 'Audio bientôt disponible'}</p>}
      </div>
    </article>
  )
}

function CarteClip({ s, ouverte, onOuvrir, onModifier }: CarteProps) {
  const fichier = s.audio ? urlFichier(s.audio) : null // vidéo hébergée par nous : prioritaire
  const m = s.format === 'externe' ? null : media(s.lien)
  const image = pochette(s.lien)
  const vignette = <>{image ? <img src={image} alt="" loading="lazy" /> : <IcNote size={40} />}<span className="jouer">{fichier || m ? <IcPlay size={24} /> : <IcLink size={22} />}</span></>
  return (
    <article className="sortie">
      <div className={`ecran ${ouverte ? (fichier ? 'libre' : m ? s.format : '') : ''}`}>
        {/* Le lecteur externe n'est chargé qu'au clic : page légère, pas de pistage. */}
        {ouverte && fichier ? (
          <video src={fichier} poster={image ?? undefined} controls autoPlay playsInline />
        ) : ouverte && m ? (
          <><Chargement /><iframe src={m.src} title={s.titre} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen /></>
        ) : fichier || m?.genre === 'iframe' ? (
          <button aria-label={`Lire ${s.titre}`} onClick={onOuvrir}>{vignette}</button>
        ) : (
          <a href={s.lien ?? '#'} target="_blank" rel="noreferrer" aria-label={`Ouvrir ${s.titre}`}>{vignette}</a>
        )}
      </div>
      <Infos s={s} onModifier={onModifier} />
    </article>
  )
}
