import { Navigate, type RouteObject } from 'react-router-dom'
import Layout from './components/Layout'
import AccueilPage from './pages/AccueilPage'
import ProgrammePage from './pages/ProgrammePage'
import ChansonsPage from './pages/ChansonsPage'
import ChansonPage from './pages/ChansonPage'
import SortiesPage from './pages/SortiesPage'
import EditeurSolfaPage from './pages/EditeurSolfaPage'

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      { path: '/', element: <AccueilPage /> },
      { path: '/programme', element: <ProgrammePage /> },
      { path: '/chansons', element: <ChansonsPage /> },
      { path: '/sorties', element: <SortiesPage /> },
      { path: '/chanson/:id', element: <ChansonPage /> },
      { path: '/chanson/:id/solfa', element: <EditeurSolfaPage /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]
