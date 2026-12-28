// Lecture intégrée des liens Facebook / YouTube / fichiers audio, et images locales.
const images = (m: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(m).map(([k, v]) => [k.split('/').pop()!.replace('.jpg', ''), v as string]))

const POCHETTES = images(import.meta.glob('../assets/sorties/*.jpg', { eager: true, query: '?url', import: 'default' }))
/** Photos livrées avec l'app : id → url. Les autres sont dans le bucket mikalo-photos. */
export const PHOTOS_LOCALES = images(import.meta.glob('../assets/photos/*.jpg', { eager: true, query: '?url', import: 'default' }))

export type Media = { genre: 'iframe' | 'audio'; src: string } | null // null → lien externe

function analyser(lien: string): URL | null {
  try { return new URL(lien) } catch { return null }
}

function idYoutube(u: URL): string | null {
  if (u.hostname === 'youtu.be') return u.pathname.slice(1) || null
  if (!/(^|\.)youtube\.com$/.test(u.hostname)) return null
  return u.searchParams.get('v') ?? u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]+)/)?.[1] ?? null
}

function idFacebook(u: URL): string | null {
  if (!/(^|\.)facebook\.com$/.test(u.hostname)) return null
  return u.searchParams.get('v') ?? u.pathname.match(/\/(?:videos|reel)\/(?:.*\/)?(\d+)/)?.[1] ?? null
}

export function media(lien: string | null): Media {
  if (!lien) return null
  const u = analyser(lien)
  if (!u) return null
  const yt = idYoutube(u)
  if (yt) return { genre: 'iframe', src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(yt)}?autoplay=1` }
  if (idFacebook(u))
    return { genre: 'iframe', src: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(lien)}&show_text=false&autoplay=true` }
  if (/\.(mp3|m4a|ogg|wav|aac)$/i.test(u.pathname)) return { genre: 'audio', src: lien }
  return null
}

export function pochette(lien: string | null): string | null {
  if (!lien) return null
  const u = analyser(lien)
  if (!u) return null
  const yt = idYoutube(u)
  if (yt) return `https://i.ytimg.com/vi/${encodeURIComponent(yt)}/hqdefault.jpg`
  return POCHETTES[idFacebook(u) ?? ''] ?? null
}

/** Réduit à 1600 px en JPEG : envoi rapide, et la position GPS du téléphone est retirée. */
export async function reduirePhoto(fichier: File): Promise<Blob> {
  const image = await createImageBitmap(fichier, { imageOrientation: 'from-image' })
    .catch(() => { throw new Error(`« ${fichier.name} » n'est pas une image lisible (essaie en JPEG).`) })
  const k = Math.min(1, 1600 / Math.max(image.width, image.height))
  const c = document.createElement('canvas')
  c.width = Math.round(image.width * k)
  c.height = Math.round(image.height * k)
  c.getContext('2d')!.drawImage(image, 0, 0, c.width, c.height)
  image.close()
  return new Promise((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error('Conversion impossible.'))), 'image/jpeg', 0.85))
}
