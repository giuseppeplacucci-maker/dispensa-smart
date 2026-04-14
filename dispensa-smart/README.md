# 🥦 Dispensa Smart

App mobile-first per gestire la dispensa di casa con AI.

## Funzionalità
- 📦 Inventario per categoria con griglia visiva
- 📷 Aggiunta prodotti via barcode o foto AI
- 🍳 Suggerimento ricette con Gemini AI
- 🛒 Lista della spesa con input vocale
- 🎤 Riconoscimento vocale per aggiungere prodotti

## Setup locale

```bash
npm install
npm run dev
```

Apri http://localhost:5173

## Deploy su Vercel

### Metodo 1 — Vercel CLI (più veloce)
```bash
npm install -g vercel
vercel
```

### Metodo 2 — GitHub + Vercel (consigliato per aggiornamenti)

1. Crea un repo su GitHub e carica questi file
2. Vai su vercel.com → "New Project"
3. Importa il repo GitHub
4. Lascia tutte le impostazioni di default
5. Clicca "Deploy"

Vercel rileva automaticamente Vite e configura tutto.

## Come funziona per gli utenti

Al primo accesso l'app chiede una API key Gemini gratuita:
1. Vai su https://aistudio.google.com
2. Accedi con Google
3. Clicca "Get API key" → "Create API key"
4. Copia e incolla nell'app

La chiave viene salvata solo sul dispositivo dell'utente (localStorage).
Zero costi per il developer, zero costi per l'utente (fino a 1500 req/giorno gratis).

## Stack
- React 18 + Vite
- Gemini 1.5 Flash API
- Web Speech API (riconoscimento vocale)
- localStorage per persistenza dati
