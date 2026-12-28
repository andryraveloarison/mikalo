import React from 'react'
import ReactDOM from 'react-dom/client'
import { createHashRouter, RouterProvider } from 'react-router-dom'
import { routes } from './App'
import { AdminProvider } from './context/AdminContext'
import './index.css'

// Routeur « data » : nécessaire pour bloquer la sortie de l'éditeur non enregistré.
const router = createHashRouter(routes)

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AdminProvider>
      <RouterProvider router={router} />
    </AdminProvider>
  </React.StrictMode>,
)
