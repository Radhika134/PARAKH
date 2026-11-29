import { useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import Navbar from '../components/common/Navbar'
import Footer from '../components/common/Footer'
import ReticleOverlay from '../components/common/ReticleOverlay'
import { useAnalysis } from '../context/AnalysisContext'
import { extractProductInfo } from '../services/api'

const WHY_PARAKH = [
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
      </svg>
    ),
    title: 'Ingredient Intelligence',
    desc: 'Understand complex ingredients in simple language.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
      </svg>
    ),
    title: 'Evidence-backed',
    desc: 'Get insights supported by trusted sources.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
      </svg>
    ),
    title: 'Personalized',
    desc: 'Check products against your preferences.',
  },
]

const PREVIEW_INGREDIENTS = [
  { name: 'Niacinamide', role: 'Active ingredient', status: 'verified' },
  { name: 'Fragrance', role: 'Potential concern', status: 'attention' },
  { name: 'Centella Asiatica', role: 'Botanical ingredient', status: 'verified' },
]

function LandingPage() {
  const navigate = useNavigate()
  const { setImageInput, setExtractionResult } = useAnalysis()
  const fileInputRef = useRef(null)

  const [quickTab, setQuickTab] = useState('upload') // 'upload' | 'paste' | 'camera'
  const [pasteText, setPasteText] = useState('')
  const [quickError, setQuickError] = useState('')
  const [processingPaste, setProcessingPaste] = useState(false)

  function handleQuickFile(file) {
    if (!file) return
    setQuickError('')
    const accepted = ['image/jpeg', 'image/png', 'image/webp']
    if (!accepted.includes(file.type)) {
      setQuickError('Please choose a JPG, PNG, or WEBP image.')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setQuickError('Image must be under 10 MB.')
      return
    }
    const url = URL.createObjectURL(file)
    setImageInput(file, url)
    navigate('/quality-check')
  }

  async function handleQuickPaste() {
    if (!pasteText.trim() || processingPaste) {
      setQuickError('Please paste an ingredient list first.')
      return
    }
    setQuickError('')
    setProcessingPaste(true)
    try {
      const res = await extractProductInfo({ rawText: pasteText.trim() })
      if (res?.success && res?.data) {
        setExtractionResult(res.data)
        navigate('/quality-check', { state: { directExtraction: res.data } })
      } else {
        setQuickError('Could not detect recognizable ingredients. Please check the text.')
      }
    } catch {
      setQuickError('Failed to process ingredient text. Please try again.')
    } finally {
      setProcessingPaste(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col page-glow overflow-x-clip">
      <Navbar />

      <main className="flex-grow w-full max-w-[1200px] mx-auto px-4 sm:px-6 pt-6 pb-16 space-y-14">

        {/* ══════════════════════════════════════════
            SECTION 1 — HERO (Reference Layout)
        ════════════════════════════════════════════ */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center pt-4 lg:pt-8">

          {/* Left: Copy + CTAs + Trust Row */}
          <div className="lg:col-span-6 space-y-6 animate-slide-up">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-50 border border-brand-200/80 text-xs font-semibold text-brand-900">
              <span className="w-2 h-2 rounded-full bg-brand-500" />
              AI-Powered Product Intelligence
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-extrabold tracking-tight text-slate-900 leading-[1.06]">
              Scan. Understand.<br />
              <span className="text-brand-900">Decide.</span>
            </h1>

            <p className="text-base lg:text-[17px] text-slate-600 leading-relaxed max-w-[460px]">
              Understand product labels, ingredients and potential concerns with AI-powered,
              evidence-backed insights.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <button
                onClick={() => navigate('/analyze')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#064E3B] to-[#047857] hover:from-[#047857] hover:to-[#065F46] text-white font-semibold text-sm shadow-green transition-all duration-200 active:scale-[0.98]"
              >
                Analyze Product
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.3" viewBox="0 0 24 24">
                  <path d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <a
                href="#why-parakh"
                className="inline-flex items-center justify-center px-6 py-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-sm transition-all duration-200"
              >
                How It Works
              </a>
            </div>

            {/* Trust indicators */}
            <div className="pt-4 grid grid-cols-3 gap-3 max-w-[460px]">
              {[
                { icon: '🌿', label: 'Safer Choices', sub: 'Everyday' },
                { icon: '🛡️', label: 'Trusted', sub: 'Information' },
                { icon: '💚', label: 'Healthier', sub: 'You' },
              ].map(t => (
                <div key={t.label} className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-full bg-brand-50 border border-brand-100 flex items-center justify-center text-xs shrink-0">
                    {t.icon}
                  </span>
                  <div className="leading-tight">
                    <p className="text-[11px] font-bold text-slate-800">{t.label}</p>
                    <p className="text-[10px] text-slate-500">{t.sub}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Realistic Product Scanner Frame + Floating Cards + Handwriting */}
          <div className="lg:col-span-6 relative flex justify-center items-center py-6">
            <div className="relative w-full max-w-[340px] sm:max-w-[390px] aspect-[4/4.3] rounded-3xl overflow-hidden shadow-float border-4 border-white bg-stone-100">
              <img
                src="/verdant-serum.jpg"
                alt="Verdant Botanicals Radiance Serum bottle"
                className="w-full h-full object-cover"
              />

              {/* Green scanning corners */}
              <ReticleOverlay size="lg" />

              {/* Center dashed detection box + LABEL DETECTED pill */}
              <div className="absolute inset-x-14 top-[30%] bottom-[22%] border-2 border-dashed border-[#10B981] rounded-xl pointer-events-none flex flex-col items-center">
                <div className="-mt-3.5 bg-[#064E3B] px-3 py-1 rounded-full text-[10px] tracking-wider text-white font-bold shadow">
                  LABEL DETECTED
                </div>
              </div>
            </div>

            {/* Top-right floating badge */}
            <div className="absolute top-2 right-2 sm:right-6 bg-white/95 backdrop-blur-sm border border-brand-100 rounded-2xl px-3.5 py-2.5 shadow-float flex items-center gap-2.5 z-10">
              <div className="w-8 h-8 rounded-full bg-brand-500 flex items-center justify-center text-white shrink-0">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path d="M4.5 12.75l6 6 9-13.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <div className="leading-tight">
                <p className="text-xs font-bold text-slate-900">Ingredients Detected</p>
                <p className="text-[11px] text-slate-500">Sample label scan</p>
              </div>
            </div>

            {/* Bottom-left floating badge */}
            <div className="absolute bottom-2 left-2 sm:left-6 bg-white/95 backdrop-blur-sm border border-brand-100 rounded-2xl px-3.5 py-2.5 shadow-float flex items-center gap-2.5 z-10">
              <div className="w-8 h-8 rounded-full bg-brand-50 flex items-center justify-center text-brand-700 shrink-0">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                  <path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <div className="leading-tight">
                <p className="text-xs font-bold text-slate-900">Illustrative Preview</p>
                <p className="text-[11px] text-slate-500">Evidence Grounded</p>
              </div>
            </div>

            {/* Handwritten annotation */}
            <div className="hidden lg:block absolute right-0 xl:-right-4 top-20 pointer-events-none select-none z-20">
              <div className="font-handwriting text-xl -rotate-6 text-slate-500 leading-tight flex flex-col items-center">
                <span>Smarter</span>
                <span>Choices</span>
                <span>Brighter</span>
                <span>Tomorrows</span>
                <svg className="w-10 h-10 mt-1 text-slate-400" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 48 48">
                  <path d="M34 8C30 22 22 30 10 34" strokeLinecap="round" />
                  <path d="M16 30L10 34L14 39" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
            </div>
          </div>
        </section>

        {/* ══════════════════════════════════════════
            SECTION 2 — ANALYZE A PRODUCT CARD
        ════════════════════════════════════════════ */}
        <section id="analyze-card" className="bg-white rounded-3xl border border-slate-200/80 shadow-card p-6 sm:p-8 space-y-5">
          <div className="text-center space-y-1">
            <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">Analyze a Product</h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Upload a label photo, paste ingredients, or capture with your camera.
            </p>
          </div>

          {/* Compact horizontal selector */}
          <div className="flex justify-center">
            <div className="inline-flex flex-wrap justify-center bg-slate-50 border border-slate-200/80 rounded-xl p-1 gap-1">
              {[
                { id: 'upload', label: 'Upload Label Photo', icon: '📷' },
                { id: 'paste', label: 'Paste Ingredient Text', icon: '📝' },
                { id: 'camera', label: 'Use Live Camera', icon: '🎥' },
              ].map(t => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => { setQuickTab(t.id); setQuickError('') }}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                    quickTab === t.id
                      ? 'bg-[#ECFDF5] text-[#047857] border border-emerald-200 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>{t.icon}</span>
                  <span>{t.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Body */}
          {quickTab === 'upload' && (
            <div
              onDragOver={e => e.preventDefault()}
              onDrop={e => { e.preventDefault(); handleQuickFile(e.dataTransfer.files?.[0]) }}
              className="rounded-2xl border-2 border-dashed border-slate-300 bg-[#F8FAF9] px-6 py-10 text-center space-y-3"
            >
              <div className="w-11 h-11 rounded-xl bg-emerald-100 text-[#047857] flex items-center justify-center mx-auto">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900">Drop product label photo here</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Supports JPG, PNG, or WEBP photos of the back ingredient panel (max 10 MB)
                </p>
              </div>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp"
                  className="hidden"
                  onChange={e => handleQuickFile(e.target.files?.[0])}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#064E3B] to-[#047857] text-white text-xs font-semibold shadow-sm hover:opacity-95 transition-opacity"
                >
                  Analyze Product →
                </button>
              </div>
              <p className="text-[11px] text-slate-400">
                Supports food, cosmetics, supplements and personal-care products.
              </p>
            </div>
          )}

          {quickTab === 'paste' && (
            <div className="rounded-2xl border border-slate-200 bg-[#F8FAF9] p-5 space-y-3">
              <textarea
                value={pasteText}
                onChange={e => { setPasteText(e.target.value); setQuickError('') }}
                rows={4}
                placeholder="Paste ingredients here (e.g., Aqua, Glycerin, Niacinamide, Fragrance)..."
                className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={processingPaste}
                  onClick={handleQuickPaste}
                  className="btn-primary text-xs py-2.5 px-5"
                >
                  {processingPaste ? 'Reading…' : 'Analyze Product →'}
                </button>
              </div>
            </div>
          )}

          {quickTab === 'camera' && (
            <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-[#F8FAF9] px-6 py-10 text-center space-y-3">
              <p className="text-sm font-bold text-slate-900">Capture Label with Live Camera</p>
              <p className="text-xs text-slate-500">Point your camera at the ingredient list on the back panel.</p>
              <button
                type="button"
                onClick={() => navigate('/analyze', { state: { tab: 'camera' } })}
                className="btn-primary text-xs py-2.5 px-5"
              >
                Open Camera Scanner →
              </button>
            </div>
          )}

          {quickError && (
            <p className="text-xs text-red-600 text-center font-medium">{quickError}</p>
          )}
        </section>

        {/* ══════════════════════════════════════════
            SECTION 3 — WHY PARAKH
        ════════════════════════════════════════════ */}
        <section id="why-parakh" className="space-y-6">
          <div className="text-center space-y-1">
            <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">Why PARAKH</h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Clarity and confidence in every consumer product decision.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {WHY_PARAKH.map(f => (
              <div key={f.title} className="bg-white rounded-2xl border border-slate-200/80 shadow-subtle p-6 flex items-start gap-4">
                <div className="w-11 h-11 rounded-full bg-[#ECFDF5] text-[#047857] flex items-center justify-center shrink-0">
                  {f.icon}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{f.title}</h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ══════════════════════════════════════════
            SECTION 4 — ILLUSTRATIVE ANALYSIS PREVIEW
        ════════════════════════════════════════════ */}
        <section id="preview" className="bg-white rounded-3xl border border-slate-200/80 shadow-card p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-1.5">
            <span className="inline-block px-3 py-0.5 rounded-full bg-[#ECFDF5] border border-emerald-200 text-[#047857] text-[10px] font-bold uppercase tracking-wider">
              Illustrative Preview
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Product Analysis Preview
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Left product summary */}
            <div className="lg:col-span-5 flex items-center gap-4">
              <img
                src="/verdant-serum.jpg"
                alt="Verdant Botanicals Serum sample"
                className="w-24 h-24 rounded-2xl object-cover border border-slate-200 shrink-0"
              />
              <div className="space-y-1.5 min-w-0">
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#047857] text-[10px] font-bold">
                  Dermatological Skincare
                </span>
                <h3 className="text-base font-extrabold text-slate-900 leading-tight">
                  Verdant Botanicals Serum
                </h3>
                <p className="text-xs text-slate-400">Sample Illustration</p>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-700">
                  <span className="w-2 h-2 rounded-full bg-brand-500" />
                  Evidence Grounded
                </span>
              </div>
            </div>

            {/* Right ingredient preview rows */}
            <div className="lg:col-span-7 space-y-2.5">
              {PREVIEW_INGREDIENTS.map(item => (
                <div
                  key={item.name}
                  className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border ${
                    item.status === 'attention'
                      ? 'bg-amber-50/60 border-amber-200'
                      : 'bg-slate-50/70 border-slate-200/80'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                        item.status === 'attention'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-[#ECFDF5] text-[#047857]'
                      }`}
                    >
                      {item.status === 'attention' ? '⚠ Attention' : '✓ Verified'}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">{item.name}</p>
                      <p className={`text-[11px] ${item.status === 'attention' ? 'text-amber-700' : 'text-slate-500'}`}>
                        {item.role}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                      item.status === 'attention'
                        ? 'bg-amber-400 text-white'
                        : 'bg-brand-500 text-white'
                    }`}
                  >
                    {item.status === 'attention' ? '!' : '✓'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

      </main>

      <Footer />
    </div>
  )
}

export default LandingPage
