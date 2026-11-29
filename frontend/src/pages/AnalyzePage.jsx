import { useState, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import Navbar from '../components/common/Navbar'
import Footer from '../components/common/Footer'
import Dropzone from '../components/analyze/Dropzone'
import CameraScanner from '../components/analyze/CameraScanner'
import { useAnalysis } from '../context/AnalysisContext'
import { extractProductInfo } from '../services/api'

function AnalyzePage() {
  const navigate = useNavigate()
  const location = useLocation()
  const {
    setImageInput,
    uploadedImage,
    uploadedImages,
    addImageInputs,
    removeImageInput,
    clearImageInput,
    setExtractionResult,
  } = useAnalysis()

  const [activeTab, setActiveTab] = useState(location.state?.tab || 'upload')
  useEffect(() => {
    if (location.state?.tab) setActiveTab(location.state.tab)
  }, [location.state?.tab])

  const [pasteText, setPasteText] = useState('')
  const [isProcessingPaste, setIsProcessingPaste] = useState(false)
  const [ctaError, setCtaError] = useState('')

  function handleFileSelected(file, previewUrl) { setCtaError(''); setImageInput(file, previewUrl) }
  function handleFileRemove() { clearImageInput() }
  function handleCameraCapture(file, previewUrl) { setCtaError(''); setImageInput(file, previewUrl); setActiveTab('upload') }
  function handleCameraCancel() {}
  function handleTabChange(tabId) { setActiveTab(tabId); setCtaError('') }

  async function handleAnalyze() {
    setCtaError('')
    if (activeTab === 'upload' || activeTab === 'camera') {
      if (!uploadedImage) { setCtaError('Please select or capture a product label image first.'); return }
      navigate('/quality-check'); return
    }
    if (activeTab === 'paste') {
      if (!pasteText.trim()) { setCtaError('Please paste the ingredient list before continuing.'); return }
      setIsProcessingPaste(true)
      try {
        const res = await extractProductInfo({ rawText: pasteText.trim() })
        if (res?.success && res?.data) {
          setExtractionResult(res.data)
          navigate('/quality-check', { state: { directExtraction: res.data } })
        } else {
          setCtaError('No recognizable ingredients could be extracted. Please check the text and try again.')
        }
      } catch {
        setCtaError('Failed to parse ingredients. Make sure the text contains a valid ingredient list.')
      } finally { setIsProcessingPaste(false) }
    }
  }

  const TABS = [
    {
      id: 'upload', label: 'Upload Label Photo',
      icon: (
        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ),
    },
    {
      id: 'camera', label: 'Scan with Camera',
      icon: (
        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ),
    },
    {
      id: 'paste', label: 'Paste Text',
      icon: (
        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ),
    },
  ]

  const isCtaDisabled =
    (activeTab === 'upload' && !uploadedImage) ||
    (activeTab === 'camera' && !uploadedImage) ||
    (activeTab === 'paste' && !pasteText.trim())

  return (
    <div className="min-h-screen flex flex-col page-glow">
      <Navbar />

      <main className="flex-grow w-full max-w-[860px] mx-auto px-4 sm:px-6 py-14">

        {/* ── Page Hero ── */}
        <div className="text-center mb-10 animate-slide-up">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#ECFDF5] border border-emerald-200 text-[#047857] text-xs font-semibold uppercase tracking-widest mb-5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
            AI-Powered Product Intelligence
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold text-slate-900 tracking-tight mb-3">
            Analyze a Product
          </h1>
          <p className="text-slate-500 text-base max-w-lg mx-auto">
            Upload a product label and let PARAKH turn it into clear, evidence-backed insights.
          </p>
        </div>

        {/* ── Main Card ── */}
        <div className="card p-8 sm:p-10 animate-slide-up" style={{ animationDelay: '60ms' }}>

          {/* ── Tab Switcher ── */}
          <div className="flex justify-center mb-8">
            <div className="inline-flex bg-slate-100 p-1 rounded-2xl border border-slate-200 gap-1">
              {TABS.map(tab => (
                <button
                  key={tab.id}
                  onClick={() => handleTabChange(tab.id)}
                  className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150 ${
                    activeTab === tab.id
                      ? 'bg-white text-[#047857] shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* ── Upload Tab ── */}
          {activeTab === 'upload' && (
            <Dropzone
              selectedFiles={uploadedImages}
              onFilesAdded={items => { setCtaError(''); addImageInputs(items) }}
              onRemoveFile={idOrIdx => removeImageInput(idOrIdx)}
              onClearAll={clearImageInput}
              maxFiles={4}
            />
          )}

          {/* ── Camera Tab ── */}
          {activeTab === 'camera' && (
            <CameraScanner
              onCapture={handleCameraCapture}
              onCancel={handleCameraCancel}
              onManualEntry={() => setActiveTab('paste')}
            />
          )}

          {/* ── Paste Tab ── */}
          {activeTab === 'paste' && (
            <div className="space-y-5">
              <p className="text-center text-xs font-semibold text-slate-400 uppercase tracking-widest">
                Or Paste Ingredient Text
              </p>
              <textarea
                value={pasteText}
                onChange={e => { setPasteText(e.target.value); setCtaError('') }}
                placeholder="Paste raw ingredients text here (e.g., Aqua, Glycerin, Niacinamide, Centella Asiatica, Phenoxyethanol...)"
                rows={6}
                className="w-full rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-sm text-slate-900 placeholder-slate-400 resize-none focus:outline-none focus:ring-2 focus:ring-[#10B981] transition-shadow"
              />
              <div className="flex items-center justify-between">
                <p className="text-[11px] text-slate-400">
                  Tip: Paste the complete ingredient list including all preservatives and additives.
                </p>
                <span className={`text-[11px] font-medium ${pasteText.length > 50 ? 'text-brand-600' : 'text-slate-400'}`}>
                  {pasteText.length} chars
                </span>
              </div>
            </div>
          )}

          {/* ── CTA error ── */}
          {ctaError && (
            <div className="mt-5 flex items-start gap-2.5 text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-4 py-3">
              <svg className="w-4 h-4 shrink-0 mt-0.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {ctaError}
            </div>
          )}

          {/* ── Analyze CTA ── */}
          {activeTab !== 'camera' && (
            <>
              <button
                onClick={handleAnalyze}
                disabled={isCtaDisabled || isProcessingPaste}
                className="mt-7 w-full btn-primary py-4 text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100 flex items-center justify-center gap-2"
              >
                {isProcessingPaste ? (
                  <>
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Extracting Ingredients...
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    Analyze {uploadedImages.length > 1 ? `${uploadedImages.length} Photos` : 'Product'}
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                      <path d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </>
                )}
              </button>
              <p className="text-center text-xs text-slate-400 mt-3">
                Your label will be analyzed using PARAKH's AI-powered product intelligence system.
              </p>
            </>
          )}

          {activeTab === 'camera' && uploadedImage && (
            <button onClick={handleAnalyze} className="mt-7 w-full btn-primary py-4 text-sm font-bold flex items-center justify-center gap-2">
              Analyze Captured Photo
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
        </div>

        {/* ── Tips section ── */}
        <div className="mt-8 text-center animate-slide-up" style={{ animationDelay: '120ms' }}>
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-4">Tips for a Better Scan</p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {['Keep the label clearly visible', 'Avoid blur and glare', 'Include the ingredient section'].map(tip => (
              <span key={tip} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-slate-200 bg-white text-xs text-slate-600 font-medium shadow-sm">
                <svg className="w-3 h-3 text-[#10B981]" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path d="M4.5 12.75l6 6 9-13.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {tip}
              </span>
            ))}
          </div>
          <p className="text-xs text-slate-400 mt-4">Supports food, cosmetics, supplements and personal-care products.</p>
        </div>

      </main>

      <Footer />
    </div>
  )
}

export default AnalyzePage
