import Chargement, { Roue } from '../components/Chargement'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useBlocker, useNavigate, useParams } from 'react-router-dom'
import Modal from '../components/Modal'
import SolfaGrille, { type Case } from '../components/SolfaGrille'
import { useLecteur } from '../components/useLecteur'
import { useAdmin } from '../context/AdminContext'
import { enregistrerChanson, lireChanson, messageErreur } from '../lib/supabase'
import { apercu } from '../lib/lecteur'
import {
  MESURES, TONALITES, bornesMesure, decouperLigne, infoMesure, lireTemps, midi, nbCouplets,
  normaliser, placerParoles, solfaVide, tempsValide, tempsVide,
} from '../lib/solfa'
import { IcDown, IcLeft, IcPause, IcPlay, IcRight, IcUndo, IcUp } from '../lib/icons'
import type { Chanson, Solfa } from '../types'

export default function EditeurSolfaPage() {
  const { id = '' } = useParams()
  const { admin, ouvrir } = useAdmin()
  const [chanson, setChanson] = useState<Chanson | null | undefined>()
  const [erreur, setErreur] = useState('')
  useEffect(() => { lireChanson(id).then(setChanson, (e) => setErreur(messageErreur(e))) }, [id])

  if (erreur) return <div className="banner" role="alert">{erreur}</div>
  if (chanson === undefined) return <Chargement />
  if (!chanson) return <p className="vide">Chanson introuvable. <Link to="/chansons">Voir la liste</Link></p>
  if (!admin) return (
    <div className="vide"><p>Il faut le code du groupe pour écrire le solfa.</p>
      <button className="btn primary" onClick={ouvrir}>Entrer le code</button></div>
  )
  return <Editeur chanson={chanson} />
}

interface Doc { solfa: Solfa; mesure: string; tonalite: string; tempo: number }

const TOUCHES = ['d', 'r', 'm', 'f', 's', 'l', 't', "'", ',', '-', '.', ';']
const ALTEREES = ['di', 'ri', 'fi', 'si', 'li', 'ra', 'ma', 'ta']
const LIBELLE: Record<string, string> = { "'": 'haut', ',': 'bas', '-': 'tenue', '.': '½', ';': '¼' }
const tactile = matchMedia('(pointer: coarse)').matches

function Editeur({ chanson }: { chanson: Chanson }) {
  const navigate = useNavigate()
  const [doc, setDoc] = useState<Doc>(() => ({
    solfa: chanson.solfa ?? solfaVide(chanson.mesure),
    mesure: chanson.mesure, tonalite: chanson.tonalite, tempo: chanson.tempo,
  }))
  const historique = useRef<Doc[]>([])
  const [sel, setSel] = useState<Case>({ temps: 0, ligne: 0 })
  const [modifie, setModifie] = useState(false)
  const [busy, setBusy] = useState(false)
  const [erreur, setErreur] = useState('')
  const [reglages, setReglages] = useState(!chanson.solfa)
  const [texte, setTexte] = useState<string | null>(null)
  const saisie = useRef<HTMLInputElement>(null)

  const { solfa, mesure, tonalite, tempo } = doc
  const nv = solfa.voix.length
  const couplets = nbCouplets(solfa)
  const total = solfa.temps.length
  const surVoix = sel.ligne < nv
  const valeur = (surVoix ? solfa.temps[sel.temps].v[sel.ligne] : solfa.temps[sel.temps].p[sel.ligne - nv]) ?? ''
  const nomLigne = surVoix ? solfa.voix[sel.ligne].nom : `Couplet ${sel.ligne - nv + 1}`

  const { enLecture, courant, setCourant, jouer, pause } = useLecteur(solfa, tonalite, mesure, {
    tempo, metronome: false, boucle: null, volumes: solfa.voix.map(() => 1),
  })

  // ── Modifications (avec annulation) ──
  function changer(x: Partial<Doc>) {
    if (enLecture) { pause(); setCourant(null) }
    historique.current = [...historique.current.slice(-99), doc]
    setDoc({ ...doc, ...x })
    setModifie(true)
  }
  const changerSolfa = (x: Partial<Solfa>) => changer({ solfa: { ...solfa, ...x } })
  function annuler() {
    const d = historique.current.pop()
    if (!d) return
    pause()
    setCourant(null)
    setDoc(d)
    setSel((s) => ({
      temps: Math.min(s.temps, d.solfa.temps.length - 1),
      ligne: Math.min(s.ligne, d.solfa.voix.length + nbCouplets(d.solfa) - 1),
    }))
  }

  function ecrire(s: string) {
    const v = surVoix ? normaliser(s) : s
    changerSolfa({
      temps: solfa.temps.map((t, i) => {
        if (i !== sel.temps) return t
        const cle = surVoix ? 'v' : 'p'
        const l = [...t[cle]]
        l[surVoix ? sel.ligne : sel.ligne - nv] = v
        return { ...t, [cle]: l }
      }),
    })
    // Fait entendre la dernière note tapée.
    if (surVoix && v.length > valeur.length) {
      const a = lireTemps(v)?.at(-1)?.atome
      if (a?.type === 'note') apercu(midi(a.demi, tonalite, solfa.voix[sel.ligne].grave))
    }
  }

  function aller(dt: number, dl = 0) {
    const temps = sel.temps + dt
    if (temps < 0) return
    if (temps >= total) {
      // En bout de partition, on ajoute une mesure pour continuer à écrire.
      changerSolfa({ temps: [...solfa.temps, ...nouvelleMesure()] })
    }
    setSel({ temps, ligne: Math.min(nv + couplets - 1, Math.max(0, sel.ligne + dl)) })
  }

  // ── Mesures ──
  const nouvelleMesure = () => Array.from({ length: infoMesure(mesure).temps }, () => tempsVide(nv, couplets))
  const [debutM, finM] = bornesMesure(sel.temps, solfa, mesure)
  const surAnacrouse = sel.temps < solfa.anacrouse
  function inserer(quoi: Solfa['temps']) {
    changerSolfa({ temps: [...solfa.temps.slice(0, finM), ...quoi, ...solfa.temps.slice(finM)] })
    setSel({ ...sel, temps: finM })
  }
  function supprimerMesure() {
    const temps = [...solfa.temps.slice(0, debutM), ...solfa.temps.slice(finM)]
    if (!temps.length) return
    changerSolfa({ temps })
    setSel({ ...sel, temps: Math.min(debutM, temps.length - 1) })
  }

  // ── Structure ──
  function changerAnacrouse(n: number) {
    const diff = n - solfa.anacrouse
    const temps = diff >= 0
      ? [...Array.from({ length: diff }, () => tempsVide(nv, couplets)), ...solfa.temps]
      : solfa.temps.slice(-diff)
    changerSolfa({ anacrouse: n, temps })
    setSel({ ...sel, temps: 0 })
  }
  function changerMesure(m: string) {
    const max = infoMesure(m).temps - 1
    if (solfa.anacrouse > max) return setErreur(`Réduis d'abord la levée à ${max} temps au plus.`)
    changer({ mesure: m })
  }
  function changerCouplets(n: number) {
    const perdu = solfa.temps.some((t) => t.p.slice(n).some(Boolean))
    if (perdu && !confirm('Effacer les paroles des couplets retirés ?')) return
    changerSolfa({ temps: solfa.temps.map((t) => ({ ...t, p: Array.from({ length: n }, (_, i) => t.p[i] ?? '') })) })
    setSel({ ...sel, ligne: 0 })
  }
  function ajouterVoix() {
    changerSolfa({
      voix: [...solfa.voix, { nom: `V${nv + 1}`, grave: false }],
      temps: solfa.temps.map((t) => ({ ...t, v: [...t.v, ''] })),
    })
  }
  function retirerVoix(i: number) {
    if (solfa.temps.some((t) => t.v[i]) && !confirm(`Supprimer la voix ${solfa.voix[i].nom} et ses notes ?`)) return
    changerSolfa({
      voix: solfa.voix.filter((_, j) => j !== i),
      temps: solfa.temps.map((t) => ({ ...t, v: t.v.filter((_, j) => j !== i) })),
    })
    setSel({ ...sel, ligne: 0 })
  }

  // ── Saisie d'une ligne entière ──
  function appliquerTexte() {
    if (texte === null) return
    if (!surVoix) {
      changer({ solfa: placerParoles(solfa, sel.ligne - nv, texte, sel.temps) })
    } else {
      const cases = decouperLigne(texte)
      const faux = cases.find((c) => !tempsValide(c))
      if (faux) return setErreur(`« ${faux} » n'est pas une notation reconnue.`)
      const temps = [...solfa.temps]
      while (temps.length < sel.temps + cases.length) temps.push(...nouvelleMesure())
      cases.forEach((c, k) => {
        const v = [...temps[sel.temps + k].v]
        v[sel.ligne] = c
        temps[sel.temps + k] = { ...temps[sel.temps + k], v }
      })
      changerSolfa({ temps })
    }
    setErreur('')
    setTexte(null)
  }

  // ── Enregistrement ──
  const invalide = solfa.temps.findIndex((t) => t.v.some((s) => !tempsValide(s)))
  const sortieLibre = useRef(false)
  async function enregistrer() {
    if (invalide >= 0) {
      setSel({ temps: invalide, ligne: solfa.temps[invalide].v.findIndex((s) => !tempsValide(s)) })
      return setErreur('Une case contient une notation non reconnue (soulignée en rouge).')
    }
    setBusy(true)
    setErreur('')
    try {
      await enregistrerChanson(chanson.id, { ...doc, updated_at: chanson.updated_at })
      sortieLibre.current = true
      navigate(`/chanson/${chanson.id}`, { replace: true })
    } catch (e) {
      setErreur(messageErreur(e))
      setBusy(false)
    }
  }

  const bloqueur = useBlocker(() => modifie && !sortieLibre.current)
  useEffect(() => {
    if (bloqueur.state !== 'blocked') return
    if (confirm('Quitter sans enregistrer le solfa ?')) bloqueur.proceed()
    else bloqueur.reset()
  }, [bloqueur])
  useEffect(() => {
    if (!modifie) return
    const f = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', f)
    return () => removeEventListener('beforeunload', f)
  }, [modifie])

  useEffect(() => { if (texte === null && !reglages) saisie.current?.focus({ preventScroll: true }) }, [sel, texte, reglages])

  function touche(e: React.KeyboardEvent<HTMLInputElement>) {
    const { selectionStart: a, selectionEnd: b } = e.currentTarget
    const k = e.key
    const faire = (f: () => void) => { e.preventDefault(); f() }
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') faire(annuler)
    else if (k === ' ' || k === 'Enter' || (surVoix && (k === ':' || k === '|'))) faire(() => aller(1))
    else if (k === 'ArrowDown') faire(() => aller(0, 1))
    else if (k === 'ArrowUp') faire(() => aller(0, -1))
    else if (k === 'ArrowRight' && a === valeur.length) faire(() => aller(1))
    else if (k === 'ArrowLeft' && a === 0 && b === 0) faire(() => aller(-1))
    else if (k === 'Backspace' && !valeur) faire(() => aller(-1))
  }

  const surCase = useCallback((c: Case) => setSel(c), [])

  return (
    <div className="editeur">
      <div className="barre-haut">
        <button className="mini" aria-label="Retour" onClick={() => navigate(`/chanson/${chanson.id}`)}><IcLeft size={22} /></button>
        <b className="tronque">{chanson.titre}</b>
        <button className="mini" aria-label="Annuler la dernière modification" disabled={!historique.current.length} onClick={annuler}><IcUndo size={20} /></button>
        <button className="mini" aria-label={enLecture ? 'Pause' : 'Écouter depuis la case choisie'}
          onClick={() => { if (enLecture) { pause(); setCourant(null) } else jouer(sel.temps) }}>
          {enLecture ? <IcPause size={20} /> : <IcPlay size={20} />}
        </button>
        <button className="btn small primary" disabled={busy || (!modifie && !!chanson.solfa)} onClick={enregistrer}>{busy && <Roue taille={16} />}Enregistrer</button>
      </div>
      {erreur && <div className="banner" role="alert">{erreur}</div>}

      <details className="reglages" open={reglages} onToggle={(e) => setReglages(e.currentTarget.open)}>
        <summary>Do = {tonalite}, {mesure}, ♩ = {tempo}, {solfa.voix.map((v) => v.nom).join(' ')}</summary>
        <div className="field-row">
          <label className="field">Do =
            <select value={tonalite} onChange={(e) => changer({ tonalite: e.target.value })}>
              {TONALITES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <label className="field">Mesure
            <select value={mesure} onChange={(e) => changerMesure(e.target.value)}>
              {Object.keys(MESURES).map((m) => <option key={m}>{m}</option>)}
            </select>
          </label>
          <label className="field">Tempo
            <input key={tempo} type="number" min={20} max={300} defaultValue={tempo}
              onBlur={(e) => {
                const n = Math.round(Math.min(300, Math.max(20, +e.target.value || tempo)))
                e.target.value = String(n)
                if (n !== tempo) changer({ tempo: n })
              }} />
          </label>
        </div>
        <div className="field-row">
          <label className="field">Levée (temps avant la 1re barre)
            <select value={solfa.anacrouse} onChange={(e) => changerAnacrouse(+e.target.value)}>
              {Array.from({ length: infoMesure(mesure).temps }, (_, i) => <option key={i}>{i}</option>)}
            </select>
          </label>
          <label className="field">Couplets
            <select value={couplets} onChange={(e) => changerCouplets(+e.target.value)}>
              {[1, 2, 3, 4, 5, 6].map((n) => <option key={n}>{n}</option>)}
            </select>
          </label>
        </div>
        <div className="field">Voix
          {solfa.voix.map((v, i) => (
            <div className="ligne-voix" key={i}>
              <input aria-label="Nom de la voix" maxLength={4} value={v.nom}
                onChange={(e) => changerSolfa({ voix: solfa.voix.map((x, j) => (j === i ? { ...x, nom: e.target.value } : x)) })} />
              <label><input type="checkbox" checked={v.grave}
                onChange={(e) => changerSolfa({ voix: solfa.voix.map((x, j) => (j === i ? { ...x, grave: e.target.checked } : x)) })} /> Voix grave (octave basse)</label>
              {nv > 1 && <button type="button" className="lien" onClick={() => retirerVoix(i)}>Retirer</button>}
            </div>
          ))}
          {nv < 8 && <button type="button" className="lien" onClick={ajouterVoix}>Ajouter une voix</button>}
        </div>
      </details>

      <SolfaGrille solfa={solfa} mesure={mesure} courant={enLecture ? courant : null} selection={sel} onCase={surCase} />

      <div className="outils">
        <button className="btn small" onClick={() => inserer(nouvelleMesure())}>Ajouter une mesure</button>
        <button className="btn small" disabled={surAnacrouse}
          onClick={() => inserer(solfa.temps.slice(debutM, finM).map((t) => ({ v: [...t.v], p: t.p.map(() => '') })))}>Dupliquer</button>
        <button className="btn small" disabled={surAnacrouse || total === finM - debutM} onClick={supprimerMesure}>Supprimer la mesure</button>
        <button className="btn small" onClick={() => {
          const r = prompt('Indication au-dessus de ce temps (Refrain, Miadana…)', solfa.temps[sel.temps].repere ?? '')
          if (r !== null) changerSolfa({ temps: solfa.temps.map((t, i) => (i === sel.temps ? { ...t, repere: r.trim() || undefined } : t)) })
        }}>Repère</button>
      </div>

      <div className="clavier">
        <div className="clavier-saisie">
          <b>{nomLigne}</b>
          <input ref={saisie} value={valeur} aria-label={`${nomLigne}, temps ${sel.temps + 1}`}
            className={surVoix && !tempsValide(valeur) ? 'invalide' : ''}
            inputMode={surVoix && tactile ? 'none' : 'text'} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false}
            placeholder={surVoix ? 'silence' : 'syllabe'}
            onChange={(e) => ecrire(e.target.value)} onKeyDown={touche} />
          <button className="mini" aria-label="Ligne du dessus" onClick={() => aller(0, -1)}><IcUp size={18} /></button>
          <button className="mini" aria-label="Ligne du dessous" onClick={() => aller(0, 1)}><IcDown size={18} /></button>
          <button className="mini" aria-label="Temps précédent" onClick={() => aller(-1)}><IcLeft size={18} /></button>
          <button className="mini fort" aria-label="Temps suivant" onClick={() => aller(1)}><IcRight size={18} /></button>
        </div>
        {surVoix && (
          <>
            <div className="touches">
              {TOUCHES.map((t) => (
                <button key={t} onClick={() => ecrire(valeur + t)}>
                  {t === '-' ? '–' : t === ';' ? ',' : t}{LIBELLE[t] && <small>{LIBELLE[t]}</small>}
                </button>
              ))}
            </div>
            <div className="touches alterees">
              {ALTEREES.map((t) => <button key={t} onClick={() => ecrire(valeur + t)}>{t}</button>)}
              <button onClick={() => ecrire(valeur.slice(0, -1))} aria-label="Effacer un caractère">⌫</button>
            </div>
          </>
        )}
        <button className="lien" onClick={() => { setErreur(''); setTexte('') }}>
          {surVoix ? `Écrire toute la ligne ${nomLigne} en texte` : `Coller les paroles du ${nomLigne.toLowerCase()}`}
        </button>
      </div>

      {texte !== null && (
        <Modal titre={surVoix ? `Ligne ${nomLigne}` : nomLigne} action="Placer" erreur={erreur}
          onClose={() => { setErreur(''); setTexte(null) }} onSubmit={appliquerTexte}>
          <p className="muted">
            {surVoix
              ? <>Sépare les temps par <code>:</code> ou <code>|</code>, à partir du temps {sel.temps + 1}. Exemple : <code>m : -.f | s : d'</code></>
              : <>Coupe les mots avec des tirets : <code>A-vi-a, mi-on-dre-ha</code>. Chaque syllabe va sous une note de {solfa.voix[0].nom}, à partir du temps {sel.temps + 1}. Mets <code>_</code> pour sauter une note.</>}
          </p>
          <label className="field">{surVoix ? 'Notes' : 'Paroles'}
            <textarea rows={5} autoFocus value={texte} onChange={(e) => setTexte(e.target.value)} autoCapitalize="none" spellCheck={false} />
          </label>
        </Modal>
      )}
    </div>
  )
}
