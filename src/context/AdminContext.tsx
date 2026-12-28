import { createContext, useContext, useState, type ReactNode } from 'react'
import Modal from '../components/Modal'
import { connecterCode, lireCode, messageErreur, oublierCode } from '../lib/supabase'

interface Ctx { admin: boolean; ouvrir: () => void; quitter: () => void }
const AdminCtx = createContext<Ctx>(null!)
export const useAdmin = () => useContext(AdminCtx)

// Tout le monde lit ; le code du groupe débloque les modifications.
export function AdminProvider({ children }: { children: ReactNode }) {
  const [admin, setAdmin] = useState(() => !!lireCode())
  const [visible, setVisible] = useState(false)
  const [code, setCode] = useState('')
  const [erreur, setErreur] = useState('')

  async function valider() {
    if (!(await connecterCode(code).catch((e) => { setErreur(messageErreur(e)); return null }))) {
      setErreur((e) => e || 'Code incorrect.')
      return
    }
    setAdmin(true)
    setVisible(false)
    setCode('')
  }

  return (
    <AdminCtx.Provider value={{
      admin,
      ouvrir: () => { setErreur(''); setVisible(true) },
      quitter: () => { oublierCode(); setAdmin(false) },
    }}>
      {children}
      {visible && (
        <Modal titre="Code du groupe" action="Déverrouiller" onClose={() => setVisible(false)}
          onSubmit={async () => { setErreur(''); await valider() }} erreur={erreur}>
          <p className="muted">Il permet d'ajouter et de modifier les chansons et le programme.</p>
          <label className="field">Code
            <input type="password" autoFocus value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
        </Modal>
      )}
    </AdminCtx.Provider>
  )
}
