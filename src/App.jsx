import { useState, useEffect, useRef } from "react";

const STORAGE_KEY = "dispensa_smart_inventory";
const SHOPPING_KEY = "dispensa_smart_shopping";
const GEMINI_KEY_STORAGE = "dispensa_smart_gemini_key";
const GEMINI_MODEL = "gemini-2.0-flash-lite";
const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

// ============================================================
// GEMINI API HELPERS
// ============================================================
async function geminiText(apiKey, prompt) {
  const res = await fetch(`${GEMINI_BASE}/${GEMINI_MODEL}:generateContent?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.7, maxOutputTokens: 2048 },
    }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  return data.candidates?.[0]?.content?.parts?.[0]?.text || "";
}

async function geminiVision(apiKey, base64Image, prompt) {
  const res = await fetch(`${GEMINI_BASE}/${GEMINI_MODEL}:generateContent?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [
        { inline_data: { mime_type: "image/jpeg", data: base64Image } },
        { text: prompt },
      ]}],
      generationConfig: { temperature: 0.3, maxOutputTokens: 1024 },
    }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  return data.candidates?.[0]?.content?.parts?.[0]?.text || "";
}

async function testGeminiKey(apiKey) {
  const text = await geminiText(apiKey, "Rispondi solo con: OK");
  return text.includes("OK");
}

// ============================================================
// STORAGE
// ============================================================
const Storage = {
  async getAll() { try { const r = await window.storage.get(STORAGE_KEY); return r ? JSON.parse(r.value) : []; } catch { return []; } },
  async saveAll(items) { await window.storage.set(STORAGE_KEY, JSON.stringify(items)); },
  async getShopping() { try { const r = await window.storage.get(SHOPPING_KEY); return r ? JSON.parse(r.value) : []; } catch { return []; } },
  async saveShopping(items) { await window.storage.set(SHOPPING_KEY, JSON.stringify(items)); },
  async getGeminiKey() { try { const r = await window.storage.get(GEMINI_KEY_STORAGE); return r ? r.value : null; } catch { return null; } },
  async saveGeminiKey(key) { await window.storage.set(GEMINI_KEY_STORAGE, key); },
};

const CATEGORIES = [
  { id: "frutta", label: "Frutta", icon: "🍎", color: "#E74C3C" },
  { id: "verdura", label: "Verdura", icon: "🥦", color: "#27AE60" },
  { id: "latticini", label: "Latticini", icon: "🧀", color: "#F39C12" },
  { id: "carne", label: "Carne", icon: "🥩", color: "#C0392B" },
  { id: "pesce", label: "Pesce", icon: "🐟", color: "#2980B9" },
  { id: "pasta_riso", label: "Pasta & Riso", icon: "🍝", color: "#E67E22" },
  { id: "pane", label: "Pane & Forno", icon: "🍞", color: "#D4A574" },
  { id: "surgelati", label: "Surgelati", icon: "🧊", color: "#85C1E9" },
  { id: "bevande", label: "Bevande", icon: "🥤", color: "#8E44AD" },
  { id: "condimenti", label: "Condimenti", icon: "🫒", color: "#7D8B3E" },
  { id: "snack", label: "Snack & Dolci", icon: "🍪", color: "#AF7AC5" },
  { id: "altro", label: "Altro", icon: "📦", color: "#95A5A6" },
];

const LOCATIONS = [
  { id: "frigo", label: "Frigo", icon: "❄️" },
  { id: "freezer", label: "Freezer", icon: "🧊" },
  { id: "dispensa", label: "Dispensa", icon: "🏠" },
];

const UNITS = ["pz", "g", "kg", "ml", "L", "conf", "bottiglia"];

const LEVELS = [
  { label: "Finito", fraction: 0, color: "#E74C3C", bg: "#FDECEA" },
  { label: "Poco", fraction: 0.25, color: "#E67E22", bg: "#FEF3E7" },
  { label: "Metà", fraction: 0.5, color: "#F39C12", bg: "#FEF9E7" },
  { label: "Molto", fraction: 0.75, color: "#27AE60", bg: "#EAF7EF" },
  { label: "Pieno", fraction: 1, color: "#2980B9", bg: "#EEF6FF" },
];

const LOCAL_BARCODE_DB = {
  "8000500310427": { name: "Nutella", brand: "Ferrero", category: "snack", image: "🍫", quantity: "400g", unit: "g", defaultQty: 400 },
  "8076809513388": { name: "Spaghetti n.5", brand: "Barilla", category: "pasta_riso", image: "🍝", quantity: "500g", unit: "g", defaultQty: 500 },
  "8014873895687": { name: "Fusilli", brand: "De Cecco", category: "pasta_riso", image: "🍝", quantity: "500g", unit: "g", defaultQty: 500 },
  "8000300400501": { name: "Acqua Naturale", brand: "San Pellegrino", category: "bevande", image: "💧", quantity: "1L", unit: "L", defaultQty: 1 },
  "8002590010000": { name: "Parmigiano Reggiano", brand: "Grana Padano", category: "latticini", image: "🧀", quantity: "200g", unit: "g", defaultQty: 200 },
  "8000735896011": { name: "Passata di Pomodoro", brand: "Mutti", category: "condimenti", image: "🍅", quantity: "700g", unit: "g", defaultQty: 700 },
  "8003865000124": { name: "Olio Extra Vergine", brand: "Filippo Berio", category: "condimenti", image: "🫒", quantity: "750ml", unit: "ml", defaultQty: 750 },
  "8001253012020": { name: "Latte Intero", brand: "Granarolo", category: "latticini", image: "🥛", quantity: "1L", unit: "L", defaultQty: 1 },
  "8001040031605": { name: "Biscotti Oro", brand: "Mulino Bianco", category: "snack", image: "🍪", quantity: "400g", unit: "g", defaultQty: 400 },
  "8050705009018": { name: "Petto di Pollo", brand: "AIA", category: "carne", image: "🍗", quantity: "600g", unit: "g", defaultQty: 600 },
  "8007430011103": { name: "Mozzarella", brand: "Galbani", category: "latticini", image: "🧀", quantity: "125g", unit: "g", defaultQty: 125 },
  "8076800105752": { name: "Penne Rigate", brand: "Barilla", category: "pasta_riso", image: "🍝", quantity: "500g", unit: "g", defaultQty: 500 },
  "8003085008100": { name: "Riso Carnaroli", brand: "Scotti", category: "pasta_riso", image: "🍚", quantity: "1kg", unit: "kg", defaultQty: 1 },
  "8003845020057": { name: "Caffè", brand: "Lavazza", category: "bevande", image: "☕", quantity: "250g", unit: "g", defaultQty: 250 },
  "8001060911220": { name: "Prosciutto Cotto", brand: "Rovagnati", category: "carne", image: "🥩", quantity: "200g", unit: "g", defaultQty: 200 },
  "8007830000305": { name: "Tonno al Naturale", brand: "Rio Mare", category: "pesce", image: "🐟", quantity: "160g", unit: "g", defaultQty: 160 },
  "8001140026458": { name: "Pan Carré", brand: "Bimbo", category: "pane", image: "🍞", quantity: "400g", unit: "g", defaultQty: 400 },
  "8003010008003": { name: "Yogurt Bianco", brand: "Danone", category: "latticini", image: "🥛", quantity: "125g", unit: "g", defaultQty: 125 },
  "8001120904560": { name: "Uova Fresche", brand: "Amadori", category: "altro", image: "🥚", quantity: "6 pz", unit: "pz", defaultQty: 6 },
  "8008698001256": { name: "Piselli", brand: "Bonduelle", category: "verdura", image: "🫛", quantity: "400g", unit: "g", defaultQty: 400 },
  "8001505005529": { name: "Burro", brand: "Lurpak", category: "latticini", image: "🧈", quantity: "250g", unit: "g", defaultQty: 250 },
  "8000125005017": { name: "Cracker", brand: "Tuc", category: "snack", image: "🍪", quantity: "200g", unit: "g", defaultQty: 200 },
  "8004583000016": { name: "Mortadella", brand: "Felsineo", category: "carne", image: "🥩", quantity: "200g", unit: "g", defaultQty: 200 },
};

const EXAMPLE_BARCODES = [
  { code: "8000500310427" }, { code: "8076809513388" },
  { code: "8000300400501" }, { code: "8007430011103" },
  { code: "8003845020057" }, { code: "8007830000305" },
];

const generateId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const daysUntilExpiry = (d) => { if (!d) return Infinity; return Math.ceil((new Date(d) - new Date()) / 86400000); };
const expiryStatus = (d) => {
  const days = daysUntilExpiry(d);
  if (days < 0) return { label: "Scaduto!", color: "#E74C3C", bg: "#FDECEA" };
  if (days <= 2) return { label: `Scade tra ${days}gg`, color: "#E67E22", bg: "#FEF3E7" };
  if (days <= 7) return { label: `Scade tra ${days}gg`, color: "#F39C12", bg: "#FEF9E7" };
  return null;
};
const getCat = (id) => CATEGORIES.find(c => c.id === id) || CATEGORIES[CATEGORIES.length - 1];
const getLoc = (id) => LOCATIONS.find(l => l.id === id) || LOCATIONS[0];

const C = {
  bg: "#F5F0EB", dark: "#2D2A26", muted: "#8B8580",
  green: "#27AE60", red: "#E74C3C", orange: "#E67E22", yellow: "#F39C12",
  border: "#E8E2DB", card: "#FFFFFF", info: "#3498DB", purple: "#8E44AD",
  gemini: "#4285F4",
};

const css = {
  screen: { maxWidth: 480, margin: "0 auto", minHeight: "100vh", background: C.bg, display: "flex", flexDirection: "column" },
  header: { background: "linear-gradient(135deg, #2D2A26 0%, #4A4540 100%)", color: "#FFF", padding: "16px 16px 0" },
  tab: (a) => ({ flex: 1, padding: "12px 4px 10px", fontSize: 11, fontWeight: a ? 700 : 500, color: a ? "#FFF" : "rgba(255,255,255,0.5)", background: "none", border: "none", borderBottom: a ? "3px solid #27AE60" : "3px solid transparent", cursor: "pointer" }),
  content: { flex: 1, overflowY: "auto", padding: 12 },
  card: { background: C.card, borderRadius: 14, border: `1px solid ${C.border}`, padding: "12px 14px", marginBottom: 10 },
  input: { width: "100%", padding: "10px 12px", borderRadius: 14, border: `1px solid ${C.border}`, background: "#FFF", fontSize: 14, color: C.dark, outline: "none", fontFamily: "inherit" },
  label: { fontSize: 12, color: C.muted, marginBottom: 4, display: "block" },
  btn: (col, bg) => ({ background: bg || col, color: bg ? col : "#FFF", border: bg ? `1px solid ${col}` : "none", borderRadius: 10, padding: "8px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }),
  toast: { position: "fixed", bottom: 90, left: "50%", transform: "translateX(-50%)", background: C.dark, color: "#FFF", padding: "10px 20px", borderRadius: 20, fontSize: 13, zIndex: 999, whiteSpace: "nowrap" },
};

function Toast({ msg }) { if (!msg) return null; return <div style={css.toast}>{msg}</div>; }

// ============================================================
// ONBOARDING — Setup Gemini Key
// ============================================================
function OnboardingScreen({ onKeySet }) {
  const [key, setKey] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async () => {
    if (!key.trim()) { setError("Inserisci la tua API key"); return; }
    setLoading(true); setError("");
    try {
      const ok = await testGeminiKey(key.trim());
      if (ok) { await Storage.saveGeminiKey(key.trim()); onKeySet(key.trim()); }
      else { setError("Chiave non valida. Controlla e riprova."); }
    } catch (e) { setError(`Errore: ${e.message}`); }
    setLoading(false);
  };

  return (
    <div style={{ maxWidth: 480, margin: "0 auto", minHeight: "100vh", background: C.bg, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 24 }}>
      {/* Logo */}
      <div style={{ fontSize: 56, marginBottom: 12 }}>🥦</div>
      <div style={{ fontSize: 24, fontWeight: 700, marginBottom: 4, color: C.dark }}>Dispensa Smart</div>
      <div style={{ fontSize: 14, color: C.muted, marginBottom: 36, textAlign: "center" }}>Il tuo magazzino intelligente</div>

      {/* Card setup */}
      <div style={{ background: "#FFF", borderRadius: 20, padding: 24, width: "100%", border: `1px solid ${C.border}` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, background: "#4285F420", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22 }}>G</div>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700 }}>Connetti Gemini AI</div>
            <div style={{ fontSize: 12, color: C.muted }}>Gratuito · Google AI Studio</div>
          </div>
        </div>

        {/* Istruzioni */}
        <div style={{ background: "#F5F9FF", borderRadius: 12, padding: "12px 14px", marginBottom: 16 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: C.info, marginBottom: 8 }}>Come ottenere la tua chiave gratuita:</div>
          {[
            { n: "1", text: "Vai su aistudio.google.com" },
            { n: "2", text: "Accedi con il tuo account Google" },
            { n: "3", text: 'Clicca "Get API key" → "Create API key"' },
            { n: "4", text: "Copia la chiave e incollala qui sotto" },
          ].map(step => (
            <div key={step.n} style={{ display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 6 }}>
              <div style={{ width: 20, height: 20, borderRadius: "50%", background: C.info, color: "#FFF", fontSize: 11, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{step.n}</div>
              <div style={{ fontSize: 13, color: C.dark, lineHeight: 1.4 }}>{step.text}</div>
            </div>
          ))}
        </div>

        <label style={css.label}>La tua API key Gemini</label>
        <input
          style={{ ...css.input, marginBottom: 6, fontFamily: "monospace", fontSize: 12 }}
          placeholder="AIza..."
          value={key}
          onChange={e => setKey(e.target.value)}
          onKeyDown={e => e.key === "Enter" && handleSubmit()}
          type="password"
        />
        <div style={{ fontSize: 11, color: C.muted, marginBottom: 16 }}>
          La chiave viene salvata solo sul tuo dispositivo. Non viene mai inviata a server terzi.
        </div>

        {error && <div style={{ fontSize: 13, color: C.red, marginBottom: 12, background: "#FDECEA", padding: "8px 12px", borderRadius: 8 }}>{error}</div>}

        <button style={{ ...css.btn(C.gemini), width: "100%", padding: 14, fontSize: 15, borderRadius: 12, opacity: loading ? 0.75 : 1 }} onClick={handleSubmit} disabled={loading}>
          {loading ? "⏳ Verifico la chiave..." : "Inizia a usare l'app"}
        </button>

        <div style={{ fontSize: 11, color: C.muted, marginTop: 12, textAlign: "center" }}>
          Gemini 1.5 Flash è gratuito fino a 1500 richieste/giorno
        </div>
      </div>
    </div>
  );
}

// ============================================================
// MODAL AGGIUNGI
// ============================================================
function AddModal({ onAdd, showToast, onClose, apiKey }) {
  const [subMode, setSubMode] = useState("barcode");
  const [barcodeCode, setBarcodeCode] = useState("");
  const [barcodeResult, setBarcodeResult] = useState(null);
  const [barcodeNotFound, setBarcodeNotFound] = useState(false);
  const [barcodeLoading, setBarcodeLoading] = useState(false);
  const [barcodeForm, setBarcodeForm] = useState(false);
  const [photoImage, setPhotoImage] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [photoRecognized, setPhotoRecognized] = useState([]);
  const [photoSelected, setPhotoSelected] = useState({});
  const [photoLocation, setPhotoLocation] = useState("dispensa");
  const [photoDone, setPhotoDone] = useState(false);
  const fileRef = useRef();

  const barcodeLookup = (code) => {
    const clean = code.trim(); if (!clean) return;
    setBarcodeLoading(true); setBarcodeResult(null); setBarcodeNotFound(false);
    setTimeout(() => {
      const p = LOCAL_BARCODE_DB[clean]; setBarcodeLoading(false);
      if (p) { setBarcodeResult({ ...p, barcode: clean }); showToast("Trovato!"); }
      else setBarcodeNotFound(true);
    }, 400);
  };

  const analyzePhoto = async () => {
    if (!photoImage) return;
    setPhotoLoading(true); setPhotoError(""); setPhotoRecognized([]);
    try {
      const text = await geminiVision(apiKey, photoImage,
        `Analizza questa foto di frigo o dispensa. Identifica prodotti alimentari visibili.
Per ogni prodotto: name (italiano), category (frutta/verdura/latticini/carne/pesce/pasta_riso/pane/surgelati/bevande/condimenti/snack/altro), quantity (numero), unit (pz/g/kg/ml/L/conf/bottiglia), confidence (alta/media/bassa).
Rispondi SOLO con JSON array senza markdown: [{"name":"Latte","category":"latticini","quantity":1,"unit":"L","confidence":"alta"}]`
      );
      const match = text.match(/\[[\s\S]*\]/);
      if (!match) { setPhotoError("Nessun prodotto riconosciuto. Prova con una foto più nitida."); setPhotoLoading(false); return; }
      const prods = JSON.parse(match[0]);
      if (!prods.length) { setPhotoError("Nessun prodotto riconosciuto."); setPhotoLoading(false); return; }
      const withIds = prods.map(p => ({ ...p, id: generateId() }));
      setPhotoRecognized(withIds);
      const sel = {}; withIds.forEach(p => { sel[p.id] = p.confidence !== "bassa"; }); setPhotoSelected(sel);
      showToast(`${withIds.length} prodotti riconosciuti!`);
    } catch (e) { setPhotoError(e.message); }
    setPhotoLoading(false);
  };

  const handlePhotoAdd = () => {
    const toAdd = photoRecognized.filter(p => photoSelected[p.id]).map(p => ({
      id: generateId(), name: p.name, category: p.category, location: photoLocation,
      quantity: p.quantity, unit: p.unit, expiryDate: "", minStock: 0, notes: "", barcode: "", image: null,
      createdAt: new Date().toISOString(),
    }));
    if (!toAdd.length) { showToast("Seleziona almeno un prodotto"); return; }
    toAdd.forEach(p => onAdd(p));
    showToast(`${toAdd.length} prodotti aggiunti!`);
    setPhotoDone(true);
  };

  const confStyle = (c) => ({ alta: { color: C.green, label: "Alta" }, media: { color: C.orange, label: "Media" }, bassa: { color: C.red, label: "Bassa" } }[c] || { color: C.muted, label: c });

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 300, display: "flex", alignItems: "flex-end", justifyContent: "center" }} onClick={onClose}>
      <div style={{ background: "#FFF", borderRadius: "20px 20px 0 0", width: "100%", maxWidth: 480, maxHeight: "90vh", overflowY: "auto", padding: "20px 16px 32px" }} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <div style={{ fontSize: 16, fontWeight: 700 }}>Aggiungi prodotti</div>
          <button style={{ fontSize: 22, background: "none", border: "none", color: C.muted, cursor: "pointer" }} onClick={onClose}>x</button>
        </div>
        <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
          {[{ id: "barcode", label: "📷 Barcode" }, { id: "photo", label: "📸 Foto AI" }].map(t => (
            <button key={t.id} style={{ flex: 1, padding: "10px 8px", borderRadius: 12, fontSize: 13, fontWeight: 700, background: subMode === t.id ? C.dark : "#F5F0EB", color: subMode === t.id ? "#FFF" : C.muted, border: "none", cursor: "pointer" }} onClick={() => setSubMode(t.id)}>
              {t.label}
            </button>
          ))}
        </div>

        {subMode === "barcode" && (
          <>
            <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
              <input style={{ ...css.input, flex: 1 }} placeholder="Codice barcode..." value={barcodeCode} onChange={e => setBarcodeCode(e.target.value)} onKeyDown={e => e.key === "Enter" && barcodeLookup(barcodeCode)} autoFocus />
              <button style={{ ...css.btn(C.green), padding: "10px 14px" }} onClick={() => barcodeLookup(barcodeCode)}>{barcodeLoading ? "⏳" : "🔍"}</button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginBottom: 12 }}>
              {EXAMPLE_BARCODES.map(ex => { const p = LOCAL_BARCODE_DB[ex.code]; return (
                <button key={ex.code} style={{ background: "#F5F0EB", border: `1px solid ${C.border}`, borderRadius: 10, padding: "8px 10px", cursor: "pointer", textAlign: "left", display: "flex", alignItems: "center", gap: 8 }} onClick={() => { setBarcodeCode(ex.code); barcodeLookup(ex.code); }}>
                  <span style={{ fontSize: 18 }}>{p?.image}</span>
                  <div><div style={{ fontSize: 12, fontWeight: 600 }}>{p?.name}</div><div style={{ fontSize: 10, color: C.muted }}>{p?.brand}</div></div>
                </button>
              ); })}
            </div>
            {barcodeResult && !barcodeForm && (
              <div style={{ border: `2px solid ${C.green}`, borderRadius: 12, padding: 12, marginBottom: 10 }}>
                <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 10 }}>
                  <span style={{ fontSize: 36 }}>{barcodeResult.image}</span>
                  <div><div style={{ fontSize: 15, fontWeight: 700 }}>{barcodeResult.name}</div><div style={{ fontSize: 12, color: C.muted }}>{barcodeResult.brand}</div></div>
                </div>
                <button style={{ ...css.btn(C.green), width: "100%", padding: 10 }} onClick={() => setBarcodeForm(true)}>+ Aggiungi alla dispensa</button>
              </div>
            )}
            {barcodeForm && <ProductForm prefill={barcodeResult} onSave={(form) => { onAdd({ ...form, barcode: barcodeResult.barcode, id: generateId(), createdAt: new Date().toISOString() }); setBarcodeResult(null); setBarcodeCode(""); setBarcodeForm(false); showToast("Aggiunto!"); onClose(); }} onCancel={() => setBarcodeForm(false)} />}
            {barcodeNotFound && <div style={{ background: "#FEF9E7", border: `1px solid ${C.yellow}`, borderRadius: 10, padding: 12, fontSize: 13, color: C.orange }}>Codice non trovato nel database locale.</div>}
          </>
        )}

        {subMode === "photo" && (
          photoDone ? (
            <div style={{ textAlign: "center", padding: "20px 0" }}>
              <div style={{ fontSize: 48, marginBottom: 8 }}>✅</div>
              <div style={{ fontWeight: 700, marginBottom: 12 }}>Prodotti aggiunti!</div>
              <button style={{ ...css.btn(C.green), padding: "10px 24px" }} onClick={onClose}>Chiudi</button>
            </div>
          ) : !photoPreview ? (
            <div style={{ textAlign: "center", padding: "20px 0", cursor: "pointer" }} onClick={() => fileRef.current?.click()}>
              <div style={{ fontSize: 48, marginBottom: 8 }}>📷</div>
              <div style={{ fontSize: 13, color: C.muted, marginBottom: 14 }}>Scatta o carica una foto del frigo o della dispensa</div>
              <button style={{ ...css.btn(C.info), padding: "10px 24px" }}>Scegli foto</button>
              <input ref={fileRef} type="file" accept="image/*" capture="environment" style={{ display: "none" }} onChange={e => {
                const f = e.target.files[0]; if (!f) return;
                const r = new FileReader(); r.onload = ev => { setPhotoImage(ev.target.result.split(",")[1]); setPhotoPreview(ev.target.result); }; r.readAsDataURL(f);
              }} />
            </div>
          ) : (
            <>
              <img src={photoPreview} style={{ width: "100%", borderRadius: 12, maxHeight: 200, objectFit: "cover", marginBottom: 10 }} alt="preview" />
              {!photoRecognized.length && (
                <button style={{ ...css.btn(photoLoading ? C.muted : C.info), width: "100%", padding: 12, opacity: photoLoading ? 0.75 : 1 }} onClick={analyzePhoto} disabled={photoLoading}>
                  {photoLoading ? "⏳ Gemini sta analizzando..." : "🔍 Analizza con Gemini AI"}
                </button>
              )}
              {photoError && <div style={{ fontSize: 13, color: C.red, marginTop: 8 }}>{photoError}</div>}
              {photoRecognized.length > 0 && (
                <>
                  <div style={{ fontSize: 13, fontWeight: 700, marginTop: 12, marginBottom: 8 }}>{photoRecognized.length} prodotti riconosciuti</div>
                  <div style={{ marginBottom: 10 }}>
                    <label style={css.label}>Dove li metti?</label>
                    <div style={{ display: "flex", gap: 6 }}>
                      {LOCATIONS.map(l => <button key={l.id} style={{ flex: 1, padding: "7px 4px", borderRadius: 8, fontSize: 11, fontWeight: 600, background: photoLocation === l.id ? C.dark : "#FFF", color: photoLocation === l.id ? "#FFF" : C.muted, border: `1px solid ${photoLocation === l.id ? C.dark : C.border}`, cursor: "pointer" }} onClick={() => setPhotoLocation(l.id)}>{l.icon} {l.label}</button>)}
                    </div>
                  </div>
                  {photoRecognized.map(p => {
                    const cat = getCat(p.category); const isSel = photoSelected[p.id]; const conf = confStyle(p.confidence);
                    return (
                      <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 0", borderBottom: `1px solid ${C.border}`, opacity: isSel ? 1 : 0.4 }}>
                        <button style={{ width: 24, height: 24, borderRadius: 6, border: `2px solid ${isSel ? C.green : C.border}`, background: isSel ? C.green : "#FFF", cursor: "pointer", fontSize: 12, color: "#FFF", flexShrink: 0 }} onClick={() => setPhotoSelected(s => ({ ...s, [p.id]: !s[p.id] }))}>{isSel ? "✓" : ""}</button>
                        <span style={{ fontSize: 18 }}>{cat.icon}</span>
                        <div style={{ flex: 1 }}><div style={{ fontSize: 13, fontWeight: 600 }}>{p.name}</div><div style={{ fontSize: 11, color: C.muted }}>{p.quantity} {p.unit}</div></div>
                        <span style={{ fontSize: 10, color: conf.color, fontWeight: 600 }}>{conf.label}</span>
                      </div>
                    );
                  })}
                  <button style={{ ...css.btn(C.green), width: "100%", padding: 12, marginTop: 12 }} onClick={handlePhotoAdd}>
                    Aggiungi {Object.values(photoSelected).filter(Boolean).length} prodotti
                  </button>
                </>
              )}
            </>
          )
        )}
      </div>
    </div>
  );
}

// ============================================================
// MODAL TOGLI
// ============================================================
function RemoveModal({ items, onSetLevel, onDelete, showToast, onClose }) {
  const [search, setSearch] = useState("");
  const [levelItem, setLevelItem] = useState(null);
  const filtered = search ? items.filter(i => i.name.toLowerCase().includes(search.toLowerCase())) : items;

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 300, display: "flex", alignItems: "flex-end", justifyContent: "center" }} onClick={onClose}>
      <div style={{ background: "#FFF", borderRadius: "20px 20px 0 0", width: "100%", maxWidth: 480, maxHeight: "85vh", overflowY: "auto", padding: "20px 16px 32px" }} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <div style={{ fontSize: 16, fontWeight: 700 }}>Aggiorna quantità</div>
          <button style={{ fontSize: 22, background: "none", border: "none", color: C.muted, cursor: "pointer" }} onClick={onClose}>x</button>
        </div>
        {levelItem ? (
          <>
            <button style={{ fontSize: 13, color: C.info, background: "none", border: "none", cursor: "pointer", marginBottom: 12 }} onClick={() => setLevelItem(null)}>← Torna alla lista</button>
            <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 2 }}>{levelItem.name}</div>
            <div style={{ fontSize: 13, color: C.muted, marginBottom: 16 }}>Attuale: {levelItem.quantity} {levelItem.unit}</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {[...LEVELS].reverse().map(lv => (
                <button key={lv.label} style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 16px", borderRadius: 12, border: `1px solid ${C.border}`, background: "#FFF", cursor: "pointer" }}
                  onClick={() => { if (lv.fraction === 0) { onDelete(levelItem.id); showToast("Rimosso!"); } else { onSetLevel(levelItem, lv.fraction); showToast("Aggiornato!"); } setLevelItem(null); onClose(); }}>
                  <div style={{ width: 52, height: 10, borderRadius: 5, background: "#EEE", overflow: "hidden", flexShrink: 0 }}>
                    <div style={{ height: "100%", width: `${lv.fraction * 100}%`, background: lv.color, borderRadius: 5 }} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <span style={{ fontSize: 14, fontWeight: 700, color: lv.color }}>{lv.label}</span>
                    <span style={{ fontSize: 12, color: C.muted, marginLeft: 8 }}>
                      {lv.fraction === 0 ? "Elimina dalla dispensa" : `→ ${Math.round(levelItem.quantity * lv.fraction * 10) / 10} ${levelItem.unit}`}
                    </span>
                  </div>
                  <span style={{ fontSize: 12, color: C.muted }}>{lv.fraction === 1 ? "4/4" : lv.fraction === 0.75 ? "3/4" : lv.fraction === 0.5 ? "2/4" : lv.fraction === 0.25 ? "1/4" : "0"}</span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <div style={{ fontSize: 13, color: C.muted, marginBottom: 12 }}>Seleziona un prodotto e indica quanto ne è rimasto.</div>
            <input style={{ ...css.input, marginBottom: 12 }} placeholder="🔍 Cerca..." value={search} onChange={e => setSearch(e.target.value)} autoFocus />
            {filtered.length === 0 ? (
              <div style={{ textAlign: "center", color: C.muted, padding: "20px 0" }}>Nessun prodotto trovato</div>
            ) : filtered.map(item => {
              const cat = getCat(item.category);
              return (
                <button key={item.id} style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", background: "#FFF", border: `1px solid ${C.border}`, borderRadius: 12, cursor: "pointer", marginBottom: 6, textAlign: "left" }} onClick={() => setLevelItem(item)}>
                  <div style={{ width: 36, height: 36, borderRadius: 8, background: cat.color + "20", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20, flexShrink: 0 }}>{cat.icon}</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{item.name}</div>
                    <div style={{ fontSize: 12, color: C.muted }}>{item.quantity} {item.unit}</div>
                  </div>
                  <span style={{ fontSize: 16, color: C.muted }}>›</span>
                </button>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
}

// ============================================================
// PRODUCT FORM
// ============================================================
function ProductForm({ initial = {}, prefill = null, onSave, onCancel }) {
  const [f, setF] = useState({
    name: initial.name || prefill?.name || "",
    category: initial.category || prefill?.category || "altro",
    location: initial.location || "dispensa",
    quantity: initial.quantity ?? prefill?.defaultQty ?? 1,
    unit: initial.unit || prefill?.unit || "pz",
    expiryDate: initial.expiryDate || "",
    minStock: initial.minStock ?? 0,
    notes: initial.notes || "",
    barcode: initial.barcode || prefill?.barcode || "",
  });
  const set = (k, v) => setF(p => ({ ...p, [k]: v }));
  return (
    <div>
      {prefill?.name && (
        <div style={{ background: "#EAF7EF", border: "1px solid #A8DCBE", borderRadius: 10, padding: "8px 12px", marginBottom: 12, fontSize: 13, color: "#1E8449", display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 22 }}>{prefill.image}</span>
          <div><strong>Riconosciuto!</strong><div style={{ opacity: 0.8 }}>{prefill.brand} · {prefill.quantity}</div></div>
        </div>
      )}
      <label style={css.label}>Nome</label>
      <input style={{ ...css.input, marginBottom: 10 }} value={f.name} onChange={e => set("name", e.target.value)} placeholder="es. Latte, Pasta..." autoFocus />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
        <div><label style={css.label}>Categoria</label>
          <select style={css.input} value={f.category} onChange={e => set("category", e.target.value)}>
            {CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.icon} {c.label}</option>)}
          </select></div>
        <div><label style={css.label}>Posizione</label>
          <select style={css.input} value={f.location} onChange={e => set("location", e.target.value)}>
            {LOCATIONS.map(l => <option key={l.id} value={l.id}>{l.icon} {l.label}</option>)}
          </select></div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 10, marginBottom: 10 }}>
        <div><label style={css.label}>Quantità</label>
          <input style={css.input} type="number" min="0" value={f.quantity} onChange={e => set("quantity", parseFloat(e.target.value) || 0)} /></div>
        <div><label style={css.label}>Unità</label>
          <select style={css.input} value={f.unit} onChange={e => set("unit", e.target.value)}>
            {UNITS.map(u => <option key={u}>{u}</option>)}
          </select></div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 14 }}>
        <div><label style={css.label}>Scadenza</label>
          <input style={css.input} type="date" value={f.expiryDate} onChange={e => set("expiryDate", e.target.value)} /></div>
        <div><label style={css.label}>Scorta minima</label>
          <input style={css.input} type="number" min="0" value={f.minStock} onChange={e => set("minStock", parseFloat(e.target.value) || 0)} /></div>
      </div>
      <div style={{ display: "flex", gap: 10 }}>
        <button style={{ ...css.btn(C.green), flex: 1, padding: 12 }} onClick={() => onSave(f)}>{initial.id ? "Salva" : "Aggiungi"}</button>
        <button style={{ ...css.btn(C.muted, "#F0EBE5"), flex: 1, padding: 12 }} onClick={onCancel}>Annulla</button>
      </div>
    </div>
  );
}

// ============================================================
// DISPENSA TAB
// ============================================================
function DispensaTab({ items, onAdd, onEdit, onDelete, onSetLevel, showToast, apiKey }) {
  const [showAdd, setShowAdd] = useState(false);
  const [showRemove, setShowRemove] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [expandedCats, setExpandedCats] = useState({});
  const [search, setSearch] = useState("");

  const filtered = search ? items.filter(i => i.name.toLowerCase().includes(search.toLowerCase())) : items;
  const byCategory = CATEGORIES.map(cat => ({ ...cat, items: filtered.filter(i => i.category === cat.id) })).filter(cat => cat.items.length > 0);
  const toggleCat = (id) => setExpandedCats(p => ({ ...p, [id]: !p[id] }));

  const lowStock = items.filter(i => i.quantity <= i.minStock && i.minStock > 0).length;
  const expiringSoon = items.filter(i => { const d = daysUntilExpiry(i.expiryDate); return d >= 0 && d <= 7; }).length;

  return (
    <div style={css.content}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 14 }}>
        {[{ label: "Prodotti", val: items.length, color: C.info }, { label: "In scadenza", val: expiringSoon, color: expiringSoon > 0 ? C.orange : C.green }, { label: "Scorte basse", val: lowStock, color: lowStock > 0 ? C.red : C.green }].map(s => (
          <div key={s.label} style={{ background: "#FFF", borderRadius: 12, padding: "10px 8px", textAlign: "center", border: `1px solid ${C.border}` }}>
            <div style={{ fontSize: 22, fontWeight: 700, color: s.color }}>{s.val}</div>
            <div style={{ fontSize: 11, color: C.muted }}>{s.label}</div>
          </div>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 14 }}>
        <button style={{ background: C.green, color: "#FFF", border: "none", borderRadius: 14, padding: "14px 8px", fontSize: 15, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }} onClick={() => setShowAdd(true)}>
          <span>+</span> Aggiungi
        </button>
        <button style={{ background: "#FFF", color: C.dark, border: `2px solid ${C.border}`, borderRadius: 14, padding: "14px 8px", fontSize: 15, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }} onClick={() => setShowRemove(true)}>
          <span>−</span> Togli
        </button>
      </div>

      {editItem && (
        <div style={css.card}>
          <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>Modifica prodotto</div>
          <ProductForm initial={editItem} onSave={(form) => { onEdit({ ...editItem, ...form, updatedAt: new Date().toISOString() }); setEditItem(null); showToast("Aggiornato!"); }} onCancel={() => setEditItem(null)} />
        </div>
      )}

      <input style={{ ...css.input, marginBottom: 12 }} placeholder="🔍 Cerca prodotto..." value={search} onChange={e => setSearch(e.target.value)} />

      {byCategory.length === 0 ? (
        <div style={{ textAlign: "center", color: C.muted, marginTop: 40 }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>🥦</div>
          <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>Dispensa vuota!</div>
          <div style={{ fontSize: 13 }}>Premi Aggiungi per iniziare</div>
        </div>
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 10 }}>
            {byCategory.map(cat => {
              const isOpen = expandedCats[cat.id];
              const hasAlert = cat.items.some(i => { const d = daysUntilExpiry(i.expiryDate); return (d >= 0 && d <= 3) || (i.minStock > 0 && i.quantity <= i.minStock); });
              return (
                <button key={cat.id} onClick={() => toggleCat(cat.id)}
                  style={{ aspectRatio: "1", background: isOpen ? cat.color + "18" : "#FFF", border: isOpen ? `2px solid ${cat.color}` : `1px solid ${C.border}`, borderRadius: 16, cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, padding: 8, position: "relative" }}>
                  {hasAlert && <div style={{ position: "absolute", top: 6, right: 6, width: 8, height: 8, borderRadius: "50%", background: C.orange }} />}
                  <span style={{ fontSize: 28 }}>{cat.icon}</span>
                  <div style={{ fontSize: 11, fontWeight: 700, color: isOpen ? cat.color : C.dark, textAlign: "center", lineHeight: 1.2 }}>{cat.label}</div>
                  <div style={{ fontSize: 10, color: C.muted }}>{cat.items.length} prod.</div>
                </button>
              );
            })}
          </div>

          {byCategory.filter(cat => expandedCats[cat.id]).map(cat => (
            <div key={cat.id} style={{ ...css.card, padding: 0, overflow: "hidden", marginBottom: 10, border: `2px solid ${cat.color}40` }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", background: cat.color + "12", borderBottom: `1px solid ${cat.color}25` }}>
                <span style={{ fontSize: 20 }}>{cat.icon}</span>
                <div style={{ fontSize: 14, fontWeight: 700, color: cat.color, flex: 1 }}>{cat.label}</div>
                <button style={{ fontSize: 20, background: "none", border: "none", color: C.muted, cursor: "pointer" }} onClick={() => toggleCat(cat.id)}>x</button>
              </div>
              {cat.items.map(item => {
                const loc = getLoc(item.location);
                const exp = expiryStatus(item.expiryDate);
                const isLow = item.minStock > 0 && item.quantity <= item.minStock;
                return (
                  <div key={item.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderBottom: `1px solid ${C.border}` }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>{item.name}</div>
                      <div style={{ fontSize: 11, color: C.muted }}>{loc.icon} {loc.label} · {item.quantity} {item.unit}</div>
                      <div style={{ display: "flex", gap: 4, marginTop: 3, flexWrap: "wrap" }}>
                        {exp && <span style={{ fontSize: 10, fontWeight: 600, color: exp.color, background: exp.bg, padding: "1px 6px", borderRadius: 10 }}>{exp.label}</span>}
                        {isLow && <span style={{ fontSize: 10, fontWeight: 600, color: C.red, background: "#FDECEA", padding: "1px 6px", borderRadius: 10 }}>Scorta bassa</span>}
                      </div>
                    </div>
                    <button style={{ fontSize: 11, padding: "5px 10px", borderRadius: 8, background: C.info + "15", border: "none", color: C.info, cursor: "pointer" }} onClick={() => setEditItem(item)}>✏️</button>
                    <button style={{ fontSize: 11, padding: "5px 10px", borderRadius: 8, background: "#FDECEA", border: "none", color: C.red, cursor: "pointer" }} onClick={() => { onDelete(item.id); showToast("Eliminato!"); }}>🗑</button>
                  </div>
                );
              })}
            </div>
          ))}
        </>
      )}

      {showAdd && <AddModal onAdd={onAdd} showToast={showToast} onClose={() => setShowAdd(false)} apiKey={apiKey} />}
      {showRemove && <RemoveModal items={items} onSetLevel={onSetLevel} onDelete={onDelete} showToast={showToast} onClose={() => setShowRemove(false)} />}
    </div>
  );
}

// ============================================================
// COSA MANGIAMO TAB
// ============================================================
const RECIPE_MODES = [
  { id: "full", label: "Ho tutto", icon: "✅", desc: "Solo ingredienti già disponibili", color: "#27AE60" },
  { id: "almost", label: "Quasi pronto", icon: "🛒", desc: "Mancano max 1-2 ingredienti", color: "#E67E22" },
  { id: "free", label: "Cosa voglio", icon: "✨", desc: "Dimmi cosa hai voglia di mangiare", color: "#3498DB" },
];

function RecipeCard({ recipe, items, onCook, onAddToShopping }) {
  const [open, setOpen] = useState(false);
  const getStatus = (name) => {
    const found = items.find(i => i.name.toLowerCase().includes(name.toLowerCase()) || name.toLowerCase().includes(i.name.toLowerCase()));
    if (!found) return "missing";
    if (found.quantity <= found.minStock && found.minStock > 0) return "low";
    return "ok";
  };
  const hasMissing = recipe.ingredienti_mancanti?.length > 0;
  return (
    <div style={{ ...css.card, borderLeft: `4px solid ${hasMissing ? C.orange : C.green}` }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12, cursor: "pointer" }} onClick={() => setOpen(o => !o)}>
        <div style={{ fontSize: 40, flexShrink: 0 }}>{recipe.emoji}</div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 15, fontWeight: 700 }}>{recipe.nome}</div>
          <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>⏱ {recipe.tempo} · {recipe.porzioni} porz. · {recipe.difficolta}</div>
          <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: C.green, background: "#EAF7EF", padding: "3px 10px", borderRadius: 20 }}>✅ {recipe.ingredienti_usati?.length || 0} ho già</span>
            {hasMissing && <span style={{ fontSize: 11, fontWeight: 600, color: C.orange, background: "#FEF3E7", padding: "3px 10px", borderRadius: 20 }}>🛒 {recipe.ingredienti_mancanti.length} mancanti</span>}
          </div>
        </div>
        <span style={{ fontSize: 16, color: C.muted, marginTop: 4 }}>{open ? "▲" : "▼"}</span>
      </div>
      {open && (
        <div style={{ marginTop: 14, borderTop: `1px solid ${C.border}`, paddingTop: 14 }}>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Ingredienti</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 14 }}>
            {recipe.ingredienti_usati?.map(ing => { const st = getStatus(ing); return <div key={ing} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}><span>{st === "ok" ? "✅" : st === "low" ? "⚠️" : "❌"}</span><span style={{ color: st === "missing" ? C.red : st === "low" ? C.orange : C.dark }}>{ing}</span></div>; })}
            {recipe.ingredienti_mancanti?.map(ing => <div key={ing} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}><span>🛒</span><span style={{ color: C.muted }}>{ing}</span><span style={{ fontSize: 11, color: C.muted }}>(da comprare)</span></div>)}
          </div>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Procedimento</div>
          <ol style={{ paddingLeft: 18, margin: "0 0 14px", display: "flex", flexDirection: "column", gap: 8 }}>
            {recipe.procedimento?.map((step, i) => <li key={i} style={{ fontSize: 13, color: C.dark, lineHeight: 1.6 }}>{step}</li>)}
          </ol>
          <div style={{ display: "flex", gap: 8 }}>
            <button style={{ ...css.btn(C.green), flex: 1, padding: 12 }} onClick={() => onCook(recipe)}>👨‍🍳 Prepara ora</button>
            {hasMissing && <button style={{ ...css.btn(C.orange, "#FEF3E7"), flex: 1, padding: 12 }} onClick={() => onAddToShopping(recipe.ingredienti_mancanti)}>🛒 Lista spesa</button>}
          </div>
        </div>
      )}
    </div>
  );
}

function CosaMangiamo({ items, onConsumeIngredients, showToast, onAddToShopping, setTab, apiKey }) {
  const [mode, setMode] = useState("full");
  const [freeText, setFreeText] = useState("");
  const [recipes, setRecipes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const buildPrompt = () => {
    const ingredienti = items.filter(i => i.quantity > 0).map(i => `${i.name} (${i.quantity}${i.unit})`).join(", ");
    const modeMap = {
      full: "Solo 3 ricette con ESATTAMENTE questi ingredienti (sale/pepe/acqua ok).",
      almost: "3 ricette con questi ingredienti, max 2 extra comuni per ricetta.",
      free: freeText ? `L'utente vuole: "${freeText}". Usa gli ingredienti disponibili.` : "3 ricette varie con questi ingredienti.",
    };
    return `Sei uno chef italiano. Ingredienti disponibili: ${ingredienti}. ${modeMap[mode]}
IMPORTANTE: non combinare ingredienti dolci con salati. Ogni ricetta deve essere culinariamente sensata.
Rispondi SOLO con JSON array senza markdown:
[{"nome":"Pasta al pomodoro","emoji":"🍝","tempo":"20 min","porzioni":2,"difficolta":"facile","ingredienti_usati":["pasta","pomodoro"],"ingredienti_mancanti":[],"procedimento":["Cuoci la pasta.","Scalda il sugo.","Unisci e servi."]}]
3 ricette, max 3 passi brevi. JSON completo e valido.`;
  };

  const fetchRecipes = async () => {
    if (items.filter(i => i.quantity > 0).length === 0) { showToast("Aggiungi prima qualche prodotto!"); return; }
    setLoading(true); setError(""); setRecipes([]);
    try {
      const text = await geminiText(apiKey, buildPrompt());
      const match = text.match(/\[[\s\S]*\]/);
      if (!match) { setError("Risposta non valida, riprova."); setLoading(false); return; }
      setRecipes(JSON.parse(match[0]));
    } catch (e) { setError(e.message); }
    setLoading(false);
  };

  const handleCook = (recipe) => {
    const newItems = items.map(item => {
      const hit = (recipe.ingredienti_usati || []).find(n => item.name.toLowerCase().includes(n.toLowerCase()) || n.toLowerCase().includes(item.name.toLowerCase()));
      return hit ? { ...item, quantity: Math.max(0, item.quantity - 1) } : item;
    });
    onConsumeIngredients(newItems);
    showToast(`"${recipe.nome}" preparato! ✓`);
  };

  const handleAddToShopping = (mancanti) => { onAddToShopping(mancanti); showToast(`${mancanti.length} ingredienti aggiunti!`); setTimeout(() => setTab("shopping"), 600); };

  return (
    <div style={css.content}>
      <div style={{ background: "linear-gradient(135deg, #27AE60, #2ECC71)", borderRadius: 16, padding: "20px 16px", marginBottom: 16, color: "#FFF" }}>
        <div style={{ fontSize: 28, marginBottom: 4 }}>🍳</div>
        <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>Cosa mangiamo oggi?</div>
        <div style={{ fontSize: 13, opacity: 0.85 }}>Hai <strong>{items.filter(i => i.quantity > 0).length}</strong> ingredienti in dispensa.</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 14 }}>
        {RECIPE_MODES.map(m => (
          <button key={m.id} style={{ background: mode === m.id ? m.color + "15" : "#FFF", border: mode === m.id ? `2px solid ${m.color}` : `1px solid ${C.border}`, borderRadius: 14, padding: "12px 14px", cursor: "pointer", textAlign: "left", display: "flex", alignItems: "center", gap: 12 }} onClick={() => setMode(m.id)}>
            <span style={{ fontSize: 24 }}>{m.icon}</span>
            <div style={{ flex: 1 }}><div style={{ fontSize: 14, fontWeight: 700, color: mode === m.id ? m.color : C.dark }}>{m.label}</div><div style={{ fontSize: 12, color: C.muted }}>{m.desc}</div></div>
            {mode === m.id && <div style={{ width: 10, height: 10, borderRadius: "50%", background: m.color }} />}
          </button>
        ))}
      </div>
      {mode === "free" && <input style={{ ...css.input, marginBottom: 12 }} placeholder="Es. qualcosa di veloce, pasta al forno..." value={freeText} onChange={e => setFreeText(e.target.value)} />}
      <button style={{ ...css.btn(loading ? C.muted : C.green), width: "100%", padding: 16, fontSize: 16, marginBottom: 16, opacity: loading ? 0.75 : 1, borderRadius: 14 }} onClick={fetchRecipes} disabled={loading}>
        {loading ? "⏳ Gemini sta pensando..." : "✨ Trova ricette"}
      </button>
      {error && <div style={{ ...css.card, background: "#FDECEA", border: `1px solid ${C.red}`, marginBottom: 10 }}><div style={{ fontSize: 12, color: C.red }}>{error}</div></div>}
      {loading && [1,2,3].map(i => <div key={i} style={{ ...css.card, height: 100, marginBottom: 10 }}><div style={{ width: "60%", height: 16, background: "#EEE", borderRadius: 8, marginBottom: 10 }} /><div style={{ width: "40%", height: 12, background: "#F5F5F5", borderRadius: 8 }} /></div>)}
      {recipes.length > 0 && !loading && (
        <>
          <div style={{ fontSize: 12, color: C.muted, marginBottom: 10, textAlign: "center" }}>{recipes.length} ricette · tocca per espandere</div>
          {recipes.map((r, i) => <RecipeCard key={i} recipe={r} items={items} onCook={handleCook} onAddToShopping={handleAddToShopping} />)}
        </>
      )}
    </div>
  );
}

// ============================================================
// LISTA SPESA TAB
// ============================================================
function VoiceInput({ onTranscript, showToast, apiKey }) {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [processing, setProcessing] = useState(false);
  const [preview, setPreview] = useState([]);
  const recRef = useRef(null);
  const transcriptRef = useRef("");

  const supported = typeof window !== "undefined" && ("SpeechRecognition" in window || "webkitSpeechRecognition" in window);

  const startListening = () => {
    if (!supported) { showToast("Usa Chrome o Safari per il microfono"); return; }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new SR();
    rec.lang = "it-IT"; rec.continuous = false; rec.interimResults = true;
    rec.onstart = () => setListening(true);
    rec.onresult = (e) => { const t = Array.from(e.results).map(r => r[0].transcript).join(" "); setTranscript(t); transcriptRef.current = t; };
    rec.onend = () => { setListening(false); if (transcriptRef.current) parseWithGemini(transcriptRef.current); };
    rec.onerror = (e) => { setListening(false); showToast(e.error === "not-allowed" ? "Permesso microfono negato" : `Errore: ${e.error}`); };
    recRef.current = rec; rec.start();
  };

  const stopListening = () => { recRef.current?.stop(); setListening(false); };

  const parseWithGemini = async (text) => {
    if (!text.trim()) return;
    setProcessing(true);
    try {
      const result = await geminiText(apiKey,
        `Estrai prodotti da questa lista della spesa in italiano: "${text}"
Per ogni prodotto: name, category (frutta/verdura/latticini/carne/pesce/pasta_riso/pane/surgelati/bevande/condimenti/snack/altro), quantity (numero, default 1), unit (pz/g/kg/ml/L/conf/bottiglia, default pz).
Rispondi SOLO con JSON array senza markdown: [{"name":"Latte","category":"latticini","quantity":2,"unit":"L"}]`
      );
      const match = result.match(/\[[\s\S]*\]/);
      if (match) setPreview(JSON.parse(match[0]).map(i => ({ ...i, id: generateId() })));
    } catch (e) { showToast("Errore nell'interpretazione"); }
    setProcessing(false);
  };

  const confirm = () => { onTranscript(preview); setPreview([]); setTranscript(""); transcriptRef.current = ""; };

  return (
    <div>
      <div style={{ textAlign: "center", padding: "20px 16px 16px" }}>
        <button onClick={listening ? stopListening : startListening} style={{ width: 88, height: 88, borderRadius: "50%", border: "none", cursor: "pointer", background: listening ? C.red : C.purple, fontSize: 36, marginBottom: 12, boxShadow: listening ? `0 0 0 12px ${C.red}25, 0 0 0 24px ${C.red}10` : `0 4px 20px ${C.purple}40`, transition: "all 0.3s", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
          {listening ? "⏹" : "🎤"}
        </button>
        <div style={{ fontSize: 14, fontWeight: 600, color: listening ? C.red : processing ? C.orange : C.muted }}>
          {listening ? "In ascolto... parla ora" : processing ? "⏳ Gemini interpreta..." : "Tocca e parla"}
        </div>
        {!listening && !transcript && !processing && (
          <div style={{ fontSize: 12, color: C.muted, marginTop: 8, background: "#F5F0EB", borderRadius: 10, padding: "6px 14px", display: "inline-block" }}>
            Es: "latte, due chili di pasta, olio, parmigiano"
          </div>
        )}
        {transcript && <div style={{ marginTop: 12, background: "#F5F0EB", borderRadius: 12, padding: "10px 14px", fontSize: 13, color: C.dark, textAlign: "left" }}>"{transcript}"</div>}
        {!supported && <div style={{ fontSize: 12, color: C.orange, marginTop: 8 }}>Microfono non disponibile su questo browser.</div>}
      </div>
      {preview.length > 0 && (
        <div style={{ ...css.card, border: `2px solid ${C.purple}`, margin: "0 0 10px" }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: C.purple, marginBottom: 10 }}>🎤 {preview.length} prodotti riconosciuti</div>
          {preview.map(p => { const cat = getCat(p.category); return (
            <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderBottom: `1px solid ${C.border}` }}>
              <span style={{ fontSize: 20 }}>{cat.icon}</span>
              <div style={{ flex: 1 }}><div style={{ fontSize: 13, fontWeight: 600 }}>{p.name}</div><div style={{ fontSize: 11, color: C.muted }}>{cat.label} · {p.quantity} {p.unit}</div></div>
              <button style={{ fontSize: 18, background: "none", border: "none", color: C.muted, cursor: "pointer" }} onClick={() => setPreview(prev => prev.filter(i => i.id !== p.id))}>x</button>
            </div>
          ); })}
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <button style={{ ...css.btn(C.purple), flex: 1, padding: 10 }} onClick={confirm}>✓ Aggiungi tutti</button>
            <button style={{ ...css.btn(C.muted, "#F0EBE5"), flex: 1, padding: 10 }} onClick={() => { setPreview([]); setTranscript(""); transcriptRef.current = ""; }}>Annulla</button>
          </div>
        </div>
      )}
    </div>
  );
}

function ListaSpesa({ inventoryItems, shoppingList, onSave, showToast, apiKey }) {
  const [newName, setNewName] = useState("");
  const [newCat, setNewCat] = useState("altro");
  const [newQty, setNewQty] = useState(1);
  const [newUnit, setNewUnit] = useState("pz");
  const [showManual, setShowManual] = useState(false);
  const [groupBy, setGroupBy] = useState("category");

  const pending = shoppingList.filter(i => !i.checked);
  const done = shoppingList.filter(i => i.checked);
  const suggestions = inventoryItems.filter(i => i.minStock > 0 && i.quantity <= i.minStock && !shoppingList.find(s => s.name.toLowerCase() === i.name.toLowerCase()));

  const addItem = () => {
    if (!newName.trim()) { showToast("Inserisci un nome"); return; }
    onSave([...shoppingList, { id: generateId(), name: newName.trim(), category: newCat, quantity: newQty, unit: newUnit, checked: false, source: "manual", addedAt: new Date().toISOString() }]);
    setNewName(""); setNewQty(1); setNewUnit("pz"); setShowManual(false); showToast("Aggiunto!");
  };

  const addFromVoice = (voiceItems) => {
    const toAdd = voiceItems.filter(v => !shoppingList.find(s => s.name.toLowerCase() === v.name.toLowerCase())).map(v => ({ id: generateId(), name: v.name, category: v.category, quantity: v.quantity, unit: v.unit, checked: false, source: "voice", addedAt: new Date().toISOString() }));
    onSave([...shoppingList, ...toAdd]); showToast(`${toAdd.length} prodotti aggiunti!`);
  };

  const toggleCheck = (id) => onSave(shoppingList.map(i => i.id === id ? { ...i, checked: !i.checked } : i));
  const removeItem = (id) => onSave(shoppingList.filter(i => i.id !== id));
  const loadChecked = () => {
    const checked = shoppingList.filter(i => i.checked);
    if (!checked.length) { showToast("Nessun prodotto spuntato"); return; }
    const newInv = checked.map(s => ({ id: generateId(), name: s.name, category: s.category, location: "dispensa", quantity: s.quantity, unit: s.unit, expiryDate: "", minStock: 0, notes: "", barcode: "", image: null, createdAt: new Date().toISOString() }));
    onSave(shoppingList.filter(i => !i.checked), newInv); showToast(`${checked.length} prodotti in dispensa! ✓`);
  };

  const grouped = {};
  pending.forEach(item => { const key = groupBy === "category" ? item.category : "tutto"; if (!grouped[key]) grouped[key] = []; grouped[key].push(item); });

  return (
    <div style={css.content}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 14 }}>
        {[{ label: "Da comprare", val: pending.length, color: C.orange }, { label: "Nel carrello", val: done.length, color: C.green }, { label: "Suggeriti", val: suggestions.length, color: C.info }].map(s => (
          <div key={s.label} style={{ background: "#FFF", borderRadius: 12, padding: "10px 8px", textAlign: "center", border: `1px solid ${C.border}` }}>
            <div style={{ fontSize: 22, fontWeight: 700, color: s.color }}>{s.val}</div>
            <div style={{ fontSize: 11, color: C.muted }}>{s.label}</div>
          </div>
        ))}
      </div>

      <VoiceInput onTranscript={addFromVoice} showToast={showToast} apiKey={apiKey} />

      <button style={{ ...css.btn(C.green), width: "100%", padding: 12, fontSize: 14, marginBottom: 10 }} onClick={() => setShowManual(m => !m)}>
        {showManual ? "✕ Chiudi" : "+ Aggiungi manualmente"}
      </button>
      {showManual && (
        <div style={css.card}>
          <input style={{ ...css.input, marginBottom: 8 }} placeholder="Nome prodotto..." value={newName} onChange={e => setNewName(e.target.value)} onKeyDown={e => e.key === "Enter" && addItem()} autoFocus />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 8 }}>
            <select style={css.input} value={newCat} onChange={e => setNewCat(e.target.value)}>
              {CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.icon} {c.label}</option>)}
            </select>
            <div style={{ display: "flex", gap: 6 }}>
              <input style={{ ...css.input, width: 60 }} type="number" min="1" value={newQty} onChange={e => setNewQty(parseFloat(e.target.value) || 1)} />
              <select style={{ ...css.input, flex: 1 }} value={newUnit} onChange={e => setNewUnit(e.target.value)}>
                {UNITS.map(u => <option key={u}>{u}</option>)}
              </select>
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button style={{ ...css.btn(C.green), flex: 1, padding: 10 }} onClick={addItem}>Aggiungi</button>
            <button style={{ ...css.btn(C.muted, "#F0EBE5"), flex: 1, padding: 10 }} onClick={() => setShowManual(false)}>Annulla</button>
          </div>
        </div>
      )}

      {suggestions.length > 0 && (
        <div style={{ ...css.card, background: "#EEF6FF", border: `1px solid #BDD8F5`, marginBottom: 10 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: C.info, marginBottom: 8 }}>💡 Scorte basse</div>
          {suggestions.slice(0, 4).map(item => {
            const cat = getCat(item.category);
            return (
              <div key={item.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <span style={{ fontSize: 13 }}>{cat.icon} {item.name} <span style={{ color: C.muted, fontSize: 11 }}>({item.quantity}/{item.minStock} {item.unit})</span></span>
                <button style={{ fontSize: 12, padding: "4px 10px", borderRadius: 8, background: C.info, color: "#FFF", border: "none", cursor: "pointer" }}
                  onClick={() => {
                    if (shoppingList.find(s => s.name.toLowerCase() === item.name.toLowerCase())) { showToast("Già in lista!"); return; }
                    onSave([...shoppingList, { id: generateId(), name: item.name, category: item.category, quantity: item.minStock, unit: item.unit, checked: false, source: "auto_stock", addedAt: new Date().toISOString() }]);
                    showToast(`${item.name} aggiunto!`);
                  }}>+ Add</button>
              </div>
            );
          })}
        </div>
      )}

      {pending.length > 0 && (
        <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
          {[{ id: "category", label: "Per categoria" }, { id: "all", label: "Lista unica" }].map(g => (
            <button key={g.id} style={{ padding: "5px 12px", borderRadius: 20, fontSize: 12, fontWeight: 600, background: groupBy === g.id ? C.dark : "#FFF", color: groupBy === g.id ? "#FFF" : C.muted, border: `1px solid ${groupBy === g.id ? C.dark : C.border}`, cursor: "pointer" }} onClick={() => setGroupBy(g.id)}>{g.label}</button>
          ))}
        </div>
      )}

      {pending.length === 0 && done.length === 0 && (
        <div style={{ textAlign: "center", color: C.muted, marginTop: 20, fontSize: 14 }}>
          <div style={{ fontSize: 36, marginBottom: 8 }}>🛒</div>
          Lista vuota! Usa il microfono o aggiungi manualmente.
        </div>
      )}

      {Object.entries(grouped).map(([catId, catItems]) => {
        const cat = getCat(catId);
        return (
          <div key={catId}>
            {groupBy === "category" && <div style={{ fontSize: 12, fontWeight: 700, color: C.muted, padding: "6px 2px", display: "flex", alignItems: "center", gap: 6 }}><span>{cat.icon}</span> {cat.label.toUpperCase()}</div>}
            {catItems.map(item => (
              <div key={item.id} style={{ ...css.card, marginBottom: 6, display: "flex", alignItems: "center", gap: 10 }}>
                <button style={{ width: 28, height: 28, borderRadius: "50%", border: `2px solid ${C.green}`, background: "none", cursor: "pointer", fontSize: 14, color: C.green, flexShrink: 0 }} onClick={() => toggleCheck(item.id)}></button>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{item.name}</div>
                  <div style={{ fontSize: 11, color: C.muted }}>{item.quantity} {item.unit}{item.source === "voice" ? " · 🎤" : item.source === "recipe" ? " · 🍳" : item.source === "auto_stock" ? " · 📉" : ""}</div>
                </div>
                <button style={{ fontSize: 20, background: "none", border: "none", color: C.muted, cursor: "pointer" }} onClick={() => removeItem(item.id)}>x</button>
              </div>
            ))}
          </div>
        );
      })}

      {done.length > 0 && (
        <>
          <div style={{ fontSize: 12, fontWeight: 700, color: C.green, padding: "10px 2px 6px" }}>✅ NEL CARRELLO ({done.length})</div>
          {done.map(item => (
            <div key={item.id} style={{ ...css.card, marginBottom: 6, display: "flex", alignItems: "center", gap: 10, opacity: 0.6 }}>
              <button style={{ width: 28, height: 28, borderRadius: "50%", border: "none", background: C.green, cursor: "pointer", fontSize: 14, color: "#FFF", flexShrink: 0 }} onClick={() => toggleCheck(item.id)}>✓</button>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 600, textDecoration: "line-through", color: C.muted }}>{item.name}</div>
                <div style={{ fontSize: 11, color: C.muted }}>{item.quantity} {item.unit}</div>
              </div>
              <button style={{ fontSize: 20, background: "none", border: "none", color: C.muted, cursor: "pointer" }} onClick={() => removeItem(item.id)}>x</button>
            </div>
          ))}
          <div style={{ display: "flex", gap: 8, marginTop: 8, marginBottom: 20 }}>
            <button style={{ ...css.btn(C.green), flex: 1, padding: 12 }} onClick={loadChecked}>📦 Carica in dispensa ({done.length})</button>
            <button style={{ ...css.btn(C.muted, "#F0EBE5"), padding: "12px 14px", fontSize: 18 }} onClick={() => onSave(shoppingList.filter(i => !i.checked))}>🗑</button>
          </div>
        </>
      )}
    </div>
  );
}

// ============================================================
// APP ROOT
// ============================================================
export default function App() {
  const [apiKey, setApiKey] = useState(null);
  const [tab, setTab] = useState("dispensa");
  const [items, setItems] = useState([]);
  const [shoppingList, setShoppingList] = useState([]);
  const [toast, setToast] = useState("");
  const toastTimer = useRef(null);

  useEffect(() => {
    Storage.getGeminiKey().then(k => { if (k) setApiKey(k); });
    Storage.getAll().then(setItems);
    Storage.getShopping().then(setShoppingList);
  }, []);

  const showToast = (msg) => { setToast(msg); clearTimeout(toastTimer.current); toastTimer.current = setTimeout(() => setToast(""), 2800); };

  const saveInventory = async (newItems) => { setItems(newItems); await Storage.saveAll(newItems); };
  const saveShopping = async (newList, newInventoryItems) => {
    setShoppingList(newList); await Storage.saveShopping(newList);
    if (newInventoryItems?.length) { const merged = [...items, ...newInventoryItems]; setItems(merged); await Storage.saveAll(merged); }
  };

  const addToShopping = (names) => {
    const toAdd = names.filter(n => !shoppingList.find(s => s.name.toLowerCase() === n.toLowerCase())).map(n => ({ id: generateId(), name: n, category: "altro", quantity: 1, unit: "pz", checked: false, source: "recipe", addedAt: new Date().toISOString() }));
    if (toAdd.length) { const nl = [...shoppingList, ...toAdd]; setShoppingList(nl); Storage.saveShopping(nl); }
  };

  if (!apiKey) return <OnboardingScreen onKeySet={setApiKey} />;

  const shoppingBadge = shoppingList.filter(i => !i.checked).length;
  const TABS = [
    { id: "dispensa", label: "🥦 Dispensa" },
    { id: "ricette", label: "🍳 Cosa mangiamo?" },
    { id: "shopping", label: shoppingBadge > 0 ? `🛒 Spesa (${shoppingBadge})` : "🛒 Spesa" },
  ];

  return (
    <div style={css.screen}>
      <div style={css.header}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <div style={{ fontSize: 20, fontWeight: 700, letterSpacing: "-0.5px" }}>🥦 Dispensa Smart</div>
            <div style={{ fontSize: 12, opacity: 0.6, marginTop: 2 }}>Il tuo magazzino intelligente</div>
          </div>
          {/* Indicatore Gemini */}
          <div style={{ fontSize: 11, background: "rgba(255,255,255,0.15)", padding: "4px 10px", borderRadius: 20, color: "rgba(255,255,255,0.8)" }}>
            G Gemini
          </div>
        </div>
        <div style={{ display: "flex", marginTop: 12 }}>
          {TABS.map(t => <button key={t.id} style={css.tab(tab === t.id)} onClick={() => setTab(t.id)}>{t.label}</button>)}
        </div>
      </div>

      {tab === "dispensa" && (
        <DispensaTab
          items={items}
          onAdd={i => saveInventory([...items, i])}
          onEdit={u => saveInventory(items.map(i => i.id === u.id ? u : i))}
          onDelete={id => saveInventory(items.filter(i => i.id !== id))}
          onSetLevel={(item, fraction) => saveInventory(items.map(i => i.id === item.id ? { ...i, quantity: Math.round(i.quantity * fraction * 10) / 10 } : i))}
          showToast={showToast}
          apiKey={apiKey}
        />
      )}
      {tab === "ricette" && <CosaMangiamo items={items} onConsumeIngredients={saveInventory} showToast={showToast} onAddToShopping={addToShopping} setTab={setTab} apiKey={apiKey} />}
      {tab === "shopping" && <ListaSpesa inventoryItems={items} shoppingList={shoppingList} onSave={saveShopping} showToast={showToast} apiKey={apiKey} />}

      <Toast msg={toast} />
    </div>
  );
}
