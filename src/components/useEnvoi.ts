import { useEffect, useRef, useState } from 'react'
import { envoyerFichier } from '../lib/supabase'

export interface Envoi { texte: string; part: number }
const mo = (n: number) => (n / 1048576).toLocaleString('fr-FR', { maximumFractionDigits: 1 })

/** Envoi de fichiers avec progression ; il s'arrête si la fenêtre est fermée. */
export function useEnvoi() {
  const [envoi, setEnvoi] = useState<Envoi | null>(null)
  const arret = useRef<AbortController | null>(null)
  useEffect(() => () => arret.current?.abort(), [])

  async function envoyer(fichier: File, titre: string) {
    arret.current = new AbortController()
    const suivre = (fait: number) => setEnvoi({
      texte: fait < 1
        ? `Envoi de « ${titre} » : ${Math.floor(fait * 100)} % de ${mo(fichier.size)} Mo`
        : `« ${titre} » envoyé, vérification…`,
      part: fait,
    })
    suivre(0)
    try { return await envoyerFichier(fichier, suivre, arret.current.signal) } finally { setEnvoi(null) }
  }
  return { envoi, envoyer }
}
