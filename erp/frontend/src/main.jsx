import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { companyBranding } from './companyBranding.js'

document.title = `${companyBranding.name} – ERP`
document.querySelector("link[rel='icon']").href = companyBranding.faviconUrl

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
