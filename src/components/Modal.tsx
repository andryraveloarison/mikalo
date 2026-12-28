import { useEffect, useState, type ReactNode } from 'react'

import { Roue } from './Chargement'
import type { Envoi } from './useEnvoi'

interface Props {
  titre: string
  action: string
  erreur?: string
  onClose: () => void
  onSubmit: () => unknown
  onDelete?: () => unknown
  envoi?: Envoi | null
  children: ReactNode
}

export default function Modal({ titre, action, erreur, onClose, onSubmit, onDelete, envoi, children }: Props) {
  const [busy, setBusy] = useState<'action' | 'suppression' | null>(null)

  async function lancer(quoi: 'action' | 'suppression', f: () => unknown) {
    if (busy) return
    setBusy(quoi)
    try { await f() } finally { setBusy(null) }
  }
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [onClose])

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal" role="dialog" aria-modal="true" aria-label={titre}
        onSubmit={(e) => { e.preventDefault(); void lancer('action', onSubmit) }}>
        <h3>{titre}</h3>
        {children}
        <div className="modal-pied">
        {erreur && <div className="erreur" role="alert">{erreur}</div>}
        {envoi && (
          <div className="envoi">
            <span>{envoi.texte}</span>
            <progress max={1} value={envoi.part} aria-label="Envoi du fichier" />
          </div>
        )}
        <div className="modal-actions">
          {onDelete && <button type="button" className="btn danger" disabled={!!busy} onClick={() => lancer('suppression', onDelete)}>{busy === 'suppression' && <Roue />}Supprimer</button>}
          <span className="espace" />
          <button type="button" className="btn" onClick={onClose}>Annuler</button>
          <button className="btn primary" disabled={!!busy} aria-busy={busy === 'action'}>{busy === 'action' && <Roue />}{action}</button>
        </div>
        </div>
      </form>
    </div>
  )
}
