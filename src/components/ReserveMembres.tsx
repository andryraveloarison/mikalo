import { Outlet } from 'react-router-dom'
import { useAdmin } from '../context/AdminContext'
import { IcLock } from '../lib/icons'

/** Chansons et calendrier : seulement avec le code du groupe. */
export default function ReserveMembres() {
  const { membre, ouvrir } = useAdmin()
  if (membre) return <Outlet />
  return (
    <div className="vide">
      <p>Cette page est réservée aux membres du groupe.</p>
      <button className="btn primary" onClick={ouvrir}><IcLock size={16} /> Membre</button>
    </div>
  )
}
