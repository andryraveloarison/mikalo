import { createContext, useContext, useState, type ReactNode } from 'react'
import Modal from '../components/Modal'
import { IcCacher, IcVoir } from '../lib/icons'
import { connecterCode, lireCode, messageErreur, oublierCode } from '../lib/supabase'

interface Ctx { admin: boolean; ouvrir: () => void; quitter: () => void }
const AdminCtx = createContext<Ctx>(null!)
export const useAdmin = () => useContext(AdminCtx)

// Tout le monde lit ; le code du groupe débloque les modifications.
export function AdminProvider({ children }: { children: ReactNode }) {
  const [admin, setAdmin] = useState(() => !!lireCode())
  const [visible, setVisible] = useState(false)
  const [code, setCode] = useState('')
  const [lisible, setLisible] = useState(false)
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
      ouvrir: () => { setErreur(''); setLisible(false); setVisible(true) },
      quitter: () => { oublierCode(); setAdmin(false) },
    }}>
      {children}
      {visible && (
        <Modal titre="Code du groupe" action="Déverrouiller" onClose={() => setVisible(false)}
          onSubmit={async () => { setErreur(''); await valider() }} erreur={erreur}>
          <p className="muted">Il permet d'ajouter et de modifier les chansons et le programme.</p>
          <div className="field">
            <label htmlFor="code-groupe">Code</label>
            <div className="champ-code">
              <input id="code-groupe" type={lisible ? 'text' : 'password'} autoFocus autoCapitalize="none" autoCorrect="off"
                spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} />
              <button type="button" className="mini" aria-label={lisible ? 'Cacher le code' : 'Voir le code'}
                title={lisible ? 'Cacher le code' : 'Voir le code'} onClick={() => setLisible(!lisible)}>
                {lisible ? <IcCacher size={20} /> : <IcVoir size={20} />}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </AdminCtx.Provider>
  )
}
