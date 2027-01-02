// Client Supabase (projet « kilalao ») + accès aux données.
// Accueil et sorties publics ; chansons, calendrier et écritures via les RPC mikalo_* qui vérifient le code du groupe.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { PHOTOS_LOCALES, reduirePhoto } from './medias'
import type { Chanson, ChansonResume, Photo, Programme, Sortie } from '../types'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

// Sans limite, une connexion bloquée laisse l'app en attente sans rien dire.
const ATTENTE_MAX = 30_000
const fetchLimite: typeof fetch = async (cible, init) => {
  const c = new AbortController()
  const t = setTimeout(() => c.abort(), ATTENTE_MAX)
  init?.signal?.addEventListener('abort', () => c.abort())
  try { return await fetch(cible, { ...init, signal: c.signal }) }
  catch {
    throw new Error(init?.method === 'POST'
      ? 'Pas de réponse du serveur. Vérifie ta connexion, et regarde si c\'est enregistré avant de réessayer.'
      : 'Pas de réponse du serveur : vérifie ta connexion, puis recharge la page.')
  } finally { clearTimeout(t) }
}

export const supabase: SupabaseClient | null =
  url && key && !key.startsWith('sb_publishable_xxxx') ? createClient(url, key, { global: { fetch: fetchLimite } }) : null
export const dbReady = !!supabase

function db(): SupabaseClient {
  if (!supabase) throw new Error('Base de données non configurée (vérifie le fichier .env).')
  return supabase
}

function verifier(e: { message?: string; code?: string } | null) {
  if (!e) return
  if (e.code === 'PGRST205' || e.code === 'PGRST202')
    throw new Error('Tables Mikalo absentes : exécute sql/schema.sql dans Supabase (SQL Editor).')
  throw new Error(e.message?.replace(/^\w*Error: /, '') || 'Erreur de la base de données.')
}

export const messageErreur = (e: unknown) => (e instanceof Error ? e.message : String(e))

// ── Lecture ──────────────────────────────────────────────────────────────
// Chansons et calendrier : réservés aux membres, lus avec le code du groupe.
// La dernière réponse est gardée sur l'appareil, pour répéter sans réseau.
const GARDE = 'mikalo.garde.'
const PATIENCE = 6_000

async function lireMembre<T>(fonction: string, args: object, ancien: () => Promise<T>): Promise<T> {
  const cle = GARDE + fonction + JSON.stringify(args)
  let garde: string | null = null
  try { garde = localStorage.getItem(cle) } catch { /* ignore */ }

  const demande = (async () => {
    const { data, error } = await db().rpc(fonction, { p_code: lireCode(), ...args })
    if (error?.code === 'PGRST202') return ancien() // sql/espace_membres.sql pas encore exécuté
    if (error && !error.code) {
      if (garde) return JSON.parse(garde) as T
      throw new Error('Pas de réponse du serveur : vérifie ta connexion, puis recharge la page.')
    }
    if (error && /Code du groupe incorrect/.test(error.message))
      throw new Error("Le code du groupe a changé : déconnecte-toi avec le bouton en haut à droite, puis entre le nouveau.")
    verifier(error)
    // Réponse tardive après une déconnexion : ne rien garder.
    if (lireCode()) try { localStorage.setItem(cle, JSON.stringify(data)) } catch { /* plein : tant pis */ }
    return data as T
  })()
  if (!garde) return demande
  const secours = new Promise<T>((ok) => setTimeout(() => ok(JSON.parse(garde!) as T), PATIENCE))
  return Promise.race([demande, secours])
}

export const listerChansons = () => lireMembre<ChansonResume[]>('mikalo_lire_chansons', {}, async () => {
  const { data, error } = await db()
    .from('mikalo_chansons')
    .select('id,titre,auteur,statut,tonalite,mesure')
    .order('titre')
  verifier(error)
  return data as ChansonResume[]
})

export const lireChanson = (id: string) => lireMembre<Chanson | null>('mikalo_lire_chanson', { p_id: id }, async () => {
  const { data, error } = await db().from('mikalo_chansons').select('*').eq('id', id).limit(1)
  verifier(error)
  return (data?.[0] as Chanson | undefined) ?? null
})

export const listerProgrammes = () => lireMembre<Programme[]>('mikalo_lire_programmes', {}, async () => {
  const [p, l] = await Promise.all([
    db().from('mikalo_programmes').select('*').order('date_prog'),
    db().from('mikalo_programme_chansons').select('*').order('ordre'),
  ])
  verifier(p.error)
  verifier(l.error)
  const liens = l.data as { programme_id: string; chanson_id: string }[]
  return (p.data as Omit<Programme, 'chansons'>[]).map((x) => ({
    ...x,
    chansons: liens.filter((y) => y.programme_id === x.id).map((y) => y.chanson_id),
  }))
})

// ── Code du groupe (mémorisé sur l'appareil) ─────────────────────────────
const CLE = 'mikalo.code'
export const lireCode = () => { try { return localStorage.getItem(CLE) } catch { return null } }
/** Après une modification, ou au départ : les copies gardées ne valent plus rien. */
function oublierGarde() {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(GARDE)) localStorage.removeItem(k)
  } catch { /* ignore */ }
}
export const oublierCode = () => {
  oublierGarde()
  try { localStorage.removeItem(CLE) } catch { /* ignore */ }
}

export async function connecterCode(code: string): Promise<boolean> {
  const { data, error } = await db().rpc('mikalo_verifier', { p_code: code })
  verifier(error)
  if (data !== true) return false
  localStorage.setItem(CLE, code)
  return true
}

// ── Écriture ─────────────────────────────────────────────────────────────
export async function enregistrerChanson(id: string | null, champs: Partial<Chanson>): Promise<Chanson> {
  oublierGarde()
  const { data, error } = await db().rpc('mikalo_enregistrer_chanson', {
    p_code: lireCode(), p_id: id, p_data: champs,
  })
  verifier(error)
  return data as Chanson
}

export async function supprimerChanson(id: string) {
  oublierGarde()
  verifier((await db().rpc('mikalo_supprimer_chanson', { p_code: lireCode(), p_id: id })).error)
}

export async function enregistrerProgramme(id: string | null, { chansons, ...champs }: Omit<Programme, 'id'>) {
  oublierGarde()
  verifier((await db().rpc('mikalo_enregistrer_programme', {
    p_code: lireCode(), p_id: id, p_data: champs, p_chansons: chansons,
  })).error)
}

export async function supprimerProgramme(id: string) {
  oublierGarde()
  verifier((await db().rpc('mikalo_supprimer_programme', { p_code: lireCode(), p_id: id })).error)
}

// ── Sorties ──────────────────────────────────────────────────────────────
export async function listerSorties(): Promise<Sortie[]> {
  const { data, error } = await db().from('mikalo_sorties').select('*')
    .order('date_sortie', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
  if (error?.code === 'PGRST205')
    throw new Error('Table des sorties absente : exécute sql/sorties.sql dans Supabase (SQL Editor).')
  verifier(error)
  return data as Sortie[]
}

export async function enregistrerSortie(id: string | null, champs: Omit<Sortie, 'id'>) {
  verifier((await db().rpc('mikalo_enregistrer_sortie', { p_code: lireCode(), p_id: id, p_data: champs })).error)
}

export async function supprimerSortie(id: string) {
  verifier((await db().rpc('mikalo_supprimer_sortie', { p_code: lireCode(), p_id: id })).error)
}

const BUCKET_AUDIO = 'mikalo-audios'
export const urlFichier = (nom: string) => db().storage.from(BUCKET_AUDIO).getPublicUrl(nom).data.publicUrl

const SILENCE_MAX = 45_000

/**
 * Dépose un fichier dans un bucket. XMLHttpRequest plutôt que supabase-js : c'est
 * le seul moyen de suivre la progression, et d'abandonner un envoi qui n'avance plus.
 */
function deposer(bucket: string, nom: string, corps: Blob, type: string, suivre?: (part: number) => void, signal?: AbortSignal) {
  return new Promise<void>((ok, ko) => {
    const x = new XMLHttpRequest()
    let bloque = false
    let minuteur = 0
    const relancer = () => {
      clearTimeout(minuteur)
      minuteur = window.setTimeout(() => { bloque = true; x.abort() }, SILENCE_MAX)
    }
    const arreter = () => x.abort()
    x.open('POST', `${url}/storage/v1/object/${bucket}/${nom}`)
    x.setRequestHeader('apikey', key!)
    x.setRequestHeader('Authorization', `Bearer ${key}`)
    x.setRequestHeader('Content-Type', type)
    x.setRequestHeader('Cache-Control', 'max-age=31536000')
    x.upload.onprogress = (e) => { relancer(); if (e.lengthComputable) suivre?.(e.loaded / e.total) }
    x.onload = () => {
      if (x.status >= 200 && x.status < 300) return ok()
      let m = ''
      try { m = JSON.parse(x.responseText).message ?? '' } catch { /* réponse non JSON */ }
      ko(new Error(/mime type|exceeded the maximum/i.test(m)
        ? 'Fichier refusé (type ou taille). Pour les vidéos, exécute sql/sorties_fichiers.sql dans Supabase.'
        : `Envoi du fichier échoué : ${m || `erreur ${x.status}`}`))
    }
    x.onerror = () => ko(new Error('Envoi interrompu : vérifie ta connexion, puis réessaie.'))
    x.onabort = () => ko(new Error(bloque
      ? "L'envoi n'avance plus : la connexion est trop faible. Réessaie, ou choisis un fichier plus léger (mp3)."
      : 'Envoi annulé.'))
    x.onloadend = () => { clearTimeout(minuteur); signal?.removeEventListener('abort', arreter) }
    if (signal?.aborted) return ko(new Error('Envoi annulé.'))
    signal?.addEventListener('abort', arreter)
    relancer()
    x.send(corps)
  })
}

/** Envoie un fichier son ou vidéo et renvoie son nom dans le bucket. */
export async function envoyerFichier(fichier: File, suivre?: (part: number) => void, signal?: AbortSignal): Promise<string> {
  const ext = (fichier.name.split('.').pop() ?? '').toLowerCase()
  const { data, error } = await db().rpc('mikalo_ticket_audio', { p_code: lireCode(), p_ext: ext })
  if (error?.code === 'PGRST202')
    throw new Error("L'envoi d'audio n'est pas activé : exécute sql/sorties_audio.sql dans Supabase (SQL Editor).")
  verifier(error)
  await deposer(BUCKET_AUDIO, data as string, fichier, fichier.type || 'audio/mpeg', suivre, signal)
  return data as string
}

// ── Photos ───────────────────────────────────────────────────────────────
const BUCKET_PHOTOS = 'mikalo-photos'
export const urlPhoto = (nom: string) =>
  PHOTOS_LOCALES[nom.replace('.jpg', '')] ?? db().storage.from(BUCKET_PHOTOS).getPublicUrl(nom).data.publicUrl

/** null si sql/photos.sql n'a pas encore été exécuté (galerie en lecture seule). */
export async function listerPhotos(): Promise<Photo[] | null> {
  const { data, error } = await db().from('mikalo_photos').select('*').order('ordre')
  if (error?.code === 'PGRST205') return null
  verifier(error)
  return data as Photo[]
}

export async function ajouterPhoto(fichier: File) {
  const jpeg = await reduirePhoto(fichier)
  const ticket = await db().rpc('mikalo_ticket_audio', { p_code: lireCode(), p_ext: 'jpg' })
  verifier(ticket.error)
  const nom = ticket.data as string
  await deposer(BUCKET_PHOTOS, nom, jpeg, 'image/jpeg')
  verifier((await db().rpc('mikalo_ajouter_photo', { p_code: lireCode(), p_nom: nom })).error)
}

export async function supprimerPhoto(id: string) {
  const { data, error } = await db().rpc('mikalo_supprimer_photo', { p_code: lireCode(), p_id: id })
  verifier(error)
  const nom = data as string | null
  if (!nom || PHOTOS_LOCALES[nom.replace('.jpg', '')]) return
  const { error: e } = await db().storage.from(BUCKET_PHOTOS).remove([nom])
  if (e) throw new Error(`Photo retirée de la galerie, mais son fichier n'a pas pu être effacé : ${e.message}`)
}

export async function modifierPhoto(id: string, date: string | null, texte: string) {
  const { error } = await db().rpc('mikalo_modifier_photo', { p_code: lireCode(), p_id: id, p_date: date, p_texte: texte })
  if (error?.code === 'PGRST202')
    throw new Error('Dates pas encore activées : exécute sql/dates_sorties.sql dans Supabase (SQL Editor).')
  verifier(error)
}

export async function photoEnPremier(id: string) {
  verifier((await db().rpc('mikalo_photo_en_premier', { p_code: lireCode(), p_id: id })).error)
}

// ── Accueil ──────────────────────────────────────────────────────────────
/** null : jamais modifiée (ou sql/accueil.sql pas encore exécuté), l'app montre son texte par défaut. */
export async function lireDescription(): Promise<string | null> {
  const { data, error } = await db().from('mikalo_groupe').select('description').limit(1)
  if (error?.code === 'PGRST205') return null
  verifier(error)
  return data?.[0]?.description ?? null
}

export async function enregistrerDescription(texte: string) {
  const { error } = await db().rpc('mikalo_enregistrer_description', { p_code: lireCode(), p_texte: texte })
  if (error?.code === 'PGRST202')
    throw new Error("La description n'est pas encore modifiable : exécute sql/accueil.sql dans Supabase (SQL Editor).")
  verifier(error)
}
