import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'

// Polyfill window.storage con localStorage per uso fuori da Claude
if (!window.storage) {
  window.storage = {
    async get(key) {
      const value = localStorage.getItem(key)
      if (value === null) throw new Error(`Key not found: ${key}`)
      return { key, value }
    },
    async set(key, value) {
      localStorage.setItem(key, value)
      return { key, value }
    },
    async delete(key) {
      localStorage.removeItem(key)
      return { key, deleted: true }
    },
    async list(prefix = '') {
      const keys = Object.keys(localStorage).filter(k => k.startsWith(prefix))
      return { keys }
    }
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
