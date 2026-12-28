import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAdmin } from '../context/AdminContext'
import { dbReady } from '../lib/supabase'
import { IcCalendar, IcHome, IcLock, IcNote, IcPlay, IcUnlock } from '../lib/icons'

export default function Layout() {
  const { admin, ouvrir, quitter } = useAdmin()
  const { pathname } = useLocation()
  const plein = pathname.startsWith('/chanson/') // la nav laisse la place au solfa

  const onglet = ['/', '/programme', '/chansons', '/sorties'].indexOf(pathname)

  return (
    <>
      {!plein && (
        <header className="app-header">
          <b className="marque">Mikalo</b>
          <button className="btn small" onClick={admin ? quitter : ouvrir}
            title={admin ? 'Repasser en lecture seule' : 'Entrer le code du groupe'}>
            {admin ? <><IcUnlock size={16} /> Modification</> : <><IcLock size={16} /> Lecture seule</>}
          </button>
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
          <NavLink to="/" end aria-label="Accueil" title="Accueil"><IcHome size={23} /></NavLink>
          <NavLink to="/programme" aria-label="Programme" title="Programme"><IcCalendar size={23} /></NavLink>
          <NavLink to="/chansons" aria-label="Chansons" title="Chansons"><IcNote size={23} /></NavLink>
          <NavLink to="/sorties" aria-label="Sorties" title="Sorties"><IcPlay size={23} /></NavLink>
        </nav>
      )}
    </>
  )
}
