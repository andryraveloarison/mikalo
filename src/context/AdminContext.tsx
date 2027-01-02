import { createContext, useContext, useState, type ReactNode } from 'react'
import Modal from '../components/Modal'
import { IcCacher, IcVoir } from '../lib/icons'
import { connecterCode, lireCode, messageErreur, oublierCode } from '../lib/supabase'

interface Ctx {
  membre: boolean // a entré le code : voit les chansons et le calendrier
  admin: boolean  // membre qui a touché « Modifier »
  ouvrir: () => void
  modifier: (oui: boolean) => void
  quitter: () => void
}
const AdminCtx = createContext<Ctx>(null!)
export const useAdmin = () => useContext(AdminCtx)

// Visiteur : accueil et sorties. Le code du groupe ouvre le reste, et permet de modifier.
export function AdminProvider({ children }: { children: ReactNode }) {
  const [membre, setMembre] = useState(() => !!lireCode())
  const [edition, setEdition] = useState(false)
  const [visible, setVisible] = useState(false)
  const [code, setCode] = useState('')
  const [lisible, setLisible] = useState(false)
  const [erreur, setErreur] = useState('')

  async function valider() {
    if (!(await connecterCode(code).catch((e) => { setErreur(messageErreur(e)); return null }))) {
      setErreur((e) => e || 'Code incorrect.')
      return
    }
    setMembre(true)
    setVisible(false)
    setCode('')
  }

  return (
    <AdminCtx.Provider value={{
      membre,
      admin: membre && edition,
      modifier: setEdition,
      ouvrir: () => { setErreur(''); setLisible(false); setVisible(true) },
      quitter: () => { oublierCode(); setMembre(false); setEdition(false) },
    }}>
      {children}
      {visible && (
        <Modal titre="Espace membre" action="Entrer" onClose={() => setVisible(false)}
          onSubmit={async () => { setErreur(''); await valider() }} erreur={erreur}>
          <p className="muted">Entre le code du groupe pour voir les chansons et le calendrier.</p>
          <div className="field">
            <label htmlFor="code-groupe">Code du groupe</label>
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
