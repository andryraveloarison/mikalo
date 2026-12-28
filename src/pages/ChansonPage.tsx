import Chargement from '../components/Chargement'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import ChansonModal from '../components/ChansonModal'
import SolfaGrille, { type Case } from '../components/SolfaGrille'
import { useLecteur } from '../components/useLecteur'
import { useAdmin } from '../context/AdminContext'
import { lireChanson, messageErreur, urlFichier } from '../lib/supabase'
import { bornesMesure } from '../lib/solfa'
import { IcEdit, IcLeft, IcLink, IcPause, IcPlay, IcSettings } from '../lib/icons'
import { STATUTS, type Chanson } from '../types'

export default function ChansonPage() {
  const { id = '' } = useParams()
  const [chanson, setChanson] = useState<Chanson | null | undefined>()
  const [erreur, setErreur] = useState('')
  useEffect(() => { lireChanson(id).then(setChanson, (e) => setErreur(messageErreur(e))) }, [id])

  if (erreur) return <div className="banner" role="alert">{erreur}</div>
  if (chanson === undefined) return <Chargement />
  if (!chanson) return <p className="vide">Chanson introuvable. <Link to="/chansons">Voir la liste</Link></p>
  return <Vue key={chanson.id} chanson={chanson} onChange={setChanson} />
}

function Vue({ chanson, onChange }: { chanson: Chanson; onChange: (c: Chanson) => void }) {
  const { admin } = useAdmin()
  const navigate = useNavigate()
  const { solfa, mesure } = chanson
  const [onglet, setOnglet] = useState<'paroles' | 'solfa'>('paroles')
  const [edition, setEdition] = useState(false)
  const [options, setOptions] = useState(false)

  // Le lecteur reste en place d'un onglet à l'autre : on écoute en lisant les paroles.
  const audios = chanson.audios ?? []
  const [piste, setPiste] = useState<string | null>(null) // null : la première, sans lancer la lecture
  const enCours = audios.find((a) => a.fichier === piste) ?? audios[0]
  const sources = [audios.length && 'audio', solfa && 'solfa'].filter(Boolean) as ('audio' | 'solfa')[]
  const [choix, setChoix] = useState<'audio' | 'solfa'>('audio')
  const source = sources.includes(choix) ? choix : sources[0]

  const [tempo, setTempo] = useState(chanson.tempo)
  const [metronome, setMetronome] = useState(false)
  const [actives, setActives] = useState<boolean[]>(() => solfa?.voix.map(() => true) ?? [])
  const [maVoix, setMaVoix] = useState<number | null>(null)
  const [boucle, setBoucle] = useState<[number, number] | null>(null)
  const [choixBoucle, setChoixBoucle] = useState<number | 'debut' | null>(null)

  const volumes = actives.map((a, i) => (!a ? 0 : maVoix === null || maVoix === i ? 1 : 0.22))
  const { enLecture, courant, setCourant, jouer, pause } = useLecteur(
    solfa, chanson.tonalite, mesure, { tempo, metronome, boucle, volumes })

  const basculer = () => (enLecture ? pause() : jouer(courant ?? boucle?.[0] ?? 0))

  const surCase = useCallback(({ temps }: Case) => {
    if (!solfa || source !== 'solfa') return
    if (choixBoucle === 'debut') {
      setChoixBoucle(temps)
      setCourant(temps)
    } else if (choixBoucle !== null) {
      const [a] = bornesMesure(Math.min(choixBoucle, temps), solfa, mesure)
      const [, b] = bornesMesure(Math.max(choixBoucle, temps), solfa, mesure)
      setBoucle([a, b])
      setChoixBoucle(null)
      jouer(a)
    } else if (enLecture) jouer(temps)
    else setCourant(temps)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solfa, mesure, source, choixBoucle, enLecture, tempo, metronome, boucle, actives, maVoix])

  return (
    <>
      <div className="barre-haut">
        <button className="mini" aria-label="Retour" onClick={() => navigate('/chansons')}><IcLeft size={22} /></button>
        {admin && <button className="btn small" onClick={() => { pause(); setEdition(true) }}><IcEdit size={16} /> Modifier</button>}
      </div>
      <header className="titre-chanson">
        <h1>{chanson.titre}</h1>
        <p>{chanson.auteur && <span>{chanson.auteur}</span>}<span className={`statut ${chanson.statut}`}>{STATUTS[chanson.statut]}</span></p>
        {chanson.lien && <a className="lien" href={chanson.lien} target="_blank" rel="noreferrer"><IcLink size={16} /> Écouter l'original</a>}
        {chanson.notes && <p className="notes">{chanson.notes}</p>}
      </header>

      <div className="onglets" role="tablist">
        <button role="tab" aria-selected={onglet === 'paroles'} onClick={() => { setChoixBoucle(null); setOnglet('paroles') }}>Paroles</button>
        <button role="tab" aria-selected={onglet === 'solfa'} onClick={() => setOnglet('solfa')}>Solfa</button>
      </div>

      {source && (
        <div className="lecteur">
          {sources.length > 1 && (
            <div className="source" role="group" aria-label="Que veux-tu écouter ?">
              <button aria-pressed={source === 'audio'} onClick={() => { pause(); setChoixBoucle(null); setPiste(null); setChoix('audio') }}>{audios.length > 1 ? 'Écouter les audios' : "Écouter l'audio"}</button>
              <button aria-pressed={source === 'solfa'} onClick={() => setChoix('solfa')}>Écouter le solfa</button>
            </div>
          )}
          {source === 'audio' && enCours && (
            <>
              <div className="pistes" role="group" aria-label="Audios">
                {audios.map((a) => (
                  <button key={a.fichier} aria-pressed={a === enCours} onClick={() => setPiste(a.fichier)}>{a.titre}</button>
                ))}
              </div>
              <audio key={enCours.fichier} src={urlFichier(enCours.fichier)} controls preload="metadata" autoPlay={piste !== null} />
            </>
          )}
          {source === 'solfa' && solfa && (
            <>
                <div className="lecteur-ligne">
                  <button className="lecture" aria-label={enLecture ? 'Pause' : 'Lecture'} onClick={basculer}>
                    {enLecture ? <IcPause size={24} /> : <IcPlay size={24} />}
                  </button>
                  <button className="infos" aria-expanded={options} onClick={() => setOptions(!options)}>
                    <b>Do = {chanson.tonalite}</b>
                    <small>{mesure}, ♩ = {tempo} <IcSettings size={13} /></small>
                  </button>
                  <div className="voix">
                    {solfa.voix.map((v, i) => (
                      <button key={i} aria-pressed={actives[i]} title={actives[i] ? `Couper ${v.nom}` : `Activer ${v.nom}`}
                        onClick={() => setActives(actives.map((a, j) => (j === i ? !a : a)))}>{v.nom}</button>
                    ))}
                  </div>
                </div>
                {options && (
                  <div className="options">
                    <label>Tempo <input type="range" min={30} max={200} value={tempo} onChange={(e) => setTempo(+e.target.value)} /> <b>{tempo}</b></label>
                    <div>Ma voix
                      <span className="filtres">
                        <button aria-pressed={maVoix === null} onClick={() => setMaVoix(null)}>Toutes</button>
                        {solfa.voix.map((v, i) => (
                          <button key={i} aria-pressed={maVoix === i} onClick={() => {
                            setMaVoix(i)
                            setActives(actives.map((a, j) => a || j === i))
                          }}>{v.nom}</button>
                        ))}
                      </span>
                    </div>
                    <label><input type="checkbox" checked={metronome} onChange={(e) => setMetronome(e.target.checked)} /> Métronome</label>
                  </div>
                )}
                <div className="passage">
                  {choixBoucle !== null ? (
                    <>
                      <span>{choixBoucle === 'debut' ? 'Touche le début du passage' : 'Touche la fin du passage'}</span>
                      <button className="lien" onClick={() => setChoixBoucle(null)}>Annuler</button>
                    </>
                  ) : boucle ? (
                    <button className="lien" onClick={() => setBoucle(null)}>Arrêter la répétition du passage</button>
                  ) : onglet === 'solfa' && (
                    <button className="lien" onClick={() => { pause(); setChoixBoucle('debut') }}>Répéter un passage</button>
                  )}
                  {courant !== null && !enLecture && choixBoucle === null && (
                    <button className="lien" onClick={() => setCourant(null)}>Revenir au début</button>
                  )}
                </div>
            </>
          )}
        </div>
      )}

      {onglet === 'paroles' && (chanson.paroles
        ? <div className="paroles">{chanson.paroles}</div>
        : <p className="vide">Les paroles ne sont pas encore saisies.</p>)}

      {onglet === 'solfa' && !solfa && (
        <div className="vide">
          <p>Le solfa n'est pas encore écrit.</p>
          {admin && <Link className="btn primary" to={`/chanson/${chanson.id}/solfa`}>Écrire le solfa</Link>}
        </div>
      )}

      {onglet === 'solfa' && solfa && (
        <>
          <SolfaGrille solfa={solfa} mesure={mesure} courant={source === 'solfa' ? courant : null} boucle={boucle}
            voixFortes={volumes.map((v) => v === 1)} onCase={surCase} />
          {admin && <Link className="btn block" to={`/chanson/${chanson.id}/solfa`}><IcEdit size={16} /> Modifier le solfa</Link>}
        </>
      )}

      {edition && (
        <ChansonModal chanson={chanson} onClose={() => setEdition(false)}
          onSaved={(c) => { onChange(c); setEdition(false) }} onDeleted={() => navigate('/chansons')} />
      )}
    </>
  )
}
