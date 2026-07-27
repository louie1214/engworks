import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import { applyTheme, getInitialTheme } from './theme'

// Apply the persisted theme before first paint to avoid a flash of the wrong mode.
applyTheme(getInitialTheme())

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
