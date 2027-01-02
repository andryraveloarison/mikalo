import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAdmin } from '../context/AdminContext'
import { dbReady } from '../lib/supabase'
import { IcCalendar, IcEdit, IcHome, IcLock, IcNote, IcPlay, IcSortir } from '../lib/icons'

const ONGLETS = [
  { vers: '/', nom: 'Accueil', Icone: IcHome },
  { vers: '/programme', nom: 'Programme', Icone: IcCalendar, membres: true },
  { vers: '/chansons', nom: 'Chansons', Icone: IcNote, membres: true },
  { vers: '/sorties', nom: 'Sorties', Icone: IcPlay },
]

export default function Layout() {
  const { membre, admin, ouvrir, modifier, quitter } = useAdmin()
  const { pathname } = useLocation()
  const plein = pathname.startsWith('/chanson/') // la nav laisse la place au solfa

  const onglets = ONGLETS.filter((o) => membre || !o.membres)
  const onglet = onglets.findIndex((o) => o.vers === pathname)

  return (
    <>
      {!plein && (
        <header className="app-header">
          <b className="marque">Mikalo</b>
          {!membre ? (
            <button className="btn small" onClick={ouvrir}><IcLock size={16} /> Membre</button>
          ) : (
            <span className="actions">
              <button className={`btn small ${admin ? 'primary' : ''}`} aria-pressed={admin} onClick={() => modifier(!admin)}>
                {admin ? 'Terminer' : <><IcEdit size={16} /> Modifier</>}
              </button>
              <button className="btn small" aria-label="Se déconnecter" title="Se déconnecter" onClick={quitter}><IcSortir size={18} /></button>
            </span>
          )}
        </header>
      )}
      <main className="container">
        {!dbReady && (
          <div className="banner">Base non configurée : copie <code>.env.example</code> en <code>.env</code>.</div>
        )}
        <div className="page" key={pathname}><Outlet /></div>
      </main>
      {!plein && (
        <nav className="bottom-nav">
          {onglet >= 0 && <span className="curseur" style={{ transform: `translateX(${onglet * 68}px)` }} />}
          {onglets.map(({ vers, nom, Icone }) => (
            <NavLink key={vers} to={vers} end={vers === '/'} aria-label={nom} title={nom}><Icone size={23} /></NavLink>
          ))}
        </nav>
      )}
    </>
  )
}
