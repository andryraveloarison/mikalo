// Client Supabase (projet « kilalao ») + accès aux données.
// Lecture publique ; écritures via les RPC mikalo_* qui vérifient le code du groupe.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { PHOTOS_LOCALES, reduirePhoto } from './medias'
import type { Chanson, ChansonResume, Photo, Programme, Sortie } from '../types'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const supabase: SupabaseClient | null =
  url && key && !key.startsWith('sb_publishable_xxxx') ? createClient(url, key) : null
export const dbReady = !!supabase

function db(): SupabaseClient {
  if (!supabase) throw new Error('Base de données non configurée (vérifie le fichier .env).')
  return supabase
}

function verifier(e: { message?: string; code?: string } | null) {
  if (!e) return
  if (e.code === 'PGRST205' || e.code === 'PGRST202')
    throw new Error('Tables Mikalo absentes : exécute sql/schema.sql dans Supabase (SQL Editor).')
  throw new Error(e.message || 'Erreur de la base de données.')
}

export const messageErreur = (e: unknown) => (e instanceof Error ? e.message : String(e))

// ── Lecture ──────────────────────────────────────────────────────────────
export async function listerChansons(): Promise<ChansonResume[]> {
  const { data, error } = await db()
    .from('mikalo_chansons')
    .select('id,titre,auteur,statut,tonalite,mesure')
    .order('titre')
  verifier(error)
  return data as ChansonResume[]
}

export async function lireChanson(id: string): Promise<Chanson | null> {
  const { data, error } = await db().from('mikalo_chansons').select('*').eq('id', id).limit(1)
  verifier(error)
  return (data?.[0] as Chanson | undefined) ?? null
}

export async function listerProgrammes(): Promise<Programme[]> {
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
}

// ── Code du groupe (mémorisé sur l'appareil) ─────────────────────────────
const CLE = 'mikalo.code'
export const lireCode = () => { try { return localStorage.getItem(CLE) } catch { return null } }
export const oublierCode = () => { try { localStorage.removeItem(CLE) } catch { /* ignore */ } }

export async function connecterCode(code: string): Promise<boolean> {
  const { data, error } = await db().rpc('mikalo_verifier', { p_code: code })
  verifier(error)
  if (data !== true) return false
  localStorage.setItem(CLE, code)
  return true
}

// ── Écriture ─────────────────────────────────────────────────────────────
export async function enregistrerChanson(id: string | null, champs: Partial<Chanson>): Promise<Chanson> {
  const { data, error } = await db().rpc('mikalo_enregistrer_chanson', {
    p_code: lireCode(), p_id: id, p_data: champs,
  })
  verifier(error)
  return data as Chanson
}

export async function supprimerChanson(id: string) {
  verifier((await db().rpc('mikalo_supprimer_chanson', { p_code: lireCode(), p_id: id })).error)
}

export async function enregistrerProgramme(id: string | null, { chansons, ...champs }: Omit<Programme, 'id'>) {
  verifier((await db().rpc('mikalo_enregistrer_programme', {
    p_code: lireCode(), p_id: id, p_data: champs, p_chansons: chansons,
  })).error)
}

export async function supprimerProgramme(id: string) {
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

/** Envoie un fichier son ou vidéo et renvoie son nom dans le bucket. */
export async function envoyerFichier(fichier: File): Promise<string> {
  const ext = (fichier.name.split('.').pop() ?? '').toLowerCase()
  const { data, error } = await db().rpc('mikalo_ticket_audio', { p_code: lireCode(), p_ext: ext })
  if (error?.code === 'PGRST202')
    throw new Error("L'envoi d'audio n'est pas activé : exécute sql/sorties_audio.sql dans Supabase (SQL Editor).")
  verifier(error)
  const envoi = await db().storage.from(BUCKET_AUDIO)
    .upload(data as string, fichier, { contentType: fichier.type || 'audio/mpeg', cacheControl: '31536000' })
  if (envoi.error && /mime type|exceeded the maximum/i.test(envoi.error.message))
    throw new Error('Fichier refusé (type ou taille). Pour les vidéos, exécute sql/sorties_fichiers.sql dans Supabase.')
  if (envoi.error) throw new Error(`Envoi du fichier échoué : ${envoi.error.message}`)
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
  const envoi = await db().storage.from(BUCKET_PHOTOS).upload(nom, jpeg, { contentType: 'image/jpeg', cacheControl: '31536000' })
  if (envoi.error) throw new Error(`Envoi de la photo échoué : ${envoi.error.message}`)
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

export async function decrirePhoto(id: string, texte: string) {
  const { error } = await db().rpc('mikalo_decrire_photo', { p_code: lireCode(), p_id: id, p_texte: texte })
  if (error?.code === 'PGRST202')
    throw new Error('Descriptions pas encore activées : exécute sql/photos_descriptions.sql dans Supabase (SQL Editor).')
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
