import { useEffect, useState, type ReactNode } from 'react'

interface Props {
  titre: string
  action: string
  erreur?: string
  onClose: () => void
  onSubmit: () => unknown
  onDelete?: () => void
  children: ReactNode
}

export default function Modal({ titre, action, erreur, onClose, onSubmit, onDelete, children }: Props) {
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [onClose])

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal" role="dialog" aria-modal="true" aria-label={titre}
        onSubmit={async (e) => {
          e.preventDefault()
          if (busy) return
          setBusy(true)
          try { await onSubmit() } finally { setBusy(false) }
        }}>
        <h3>{titre}</h3>
        {children}
        {erreur && <div className="erreur" role="alert">{erreur}</div>}
        <div className="modal-actions">
          {onDelete && <button type="button" className="btn danger" onClick={onDelete}>Supprimer</button>}
          <span className="espace" />
          <button type="button" className="btn" onClick={onClose}>Annuler</button>
          <button className="btn primary" disabled={busy}>{action}</button>
        </div>
      </form>
    </div>
  )
}
