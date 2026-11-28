import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import Navbar from '../components/common/Navbar'
import Footer from '../components/common/Footer'
import { useAnalysis } from '../context/AnalysisContext'
import { usePreferences } from '../context/PreferenceContext'
import { runAiAnalysis } from '../services/api'

/**
 * The 5 real analysis stages that mirror the actual Phase 7 backend pipeline.
 * Each stage corresponds to a step in the AI analysis flow.
 */
const STAGES = [
  { id: 'image',       label: 'Checking your product image'       },
  { id: 'label',       label: 'Reading the product label'         },
  { id: 'ingredients', label: 'Identifying ingredients'           },
  { id: 'benefits',    label: 'Understanding ingredient benefits' },
  { id: 'prefs',       label: 'Checking your preferences'         },
  { id: 'report',      label: 'Preparing your personalized report'},
]

// Status types for each stage
const STATUS = { PENDING: 'pending', ACTIVE: 'active', DONE: 'done', ERROR: 'error' }

/**
 * AnalyzingPage — Screen S-4
 * Route: /analyzing
 *
 * Phase 7: Calls the real AI analysis pipeline on the backend.
 * Advances stage indicators as each step completes.
 * On success, stores result in AnalysisContext and navigates to /report/demo.
 * On error, shows an informative error state with a retry option.
 */
function AnalyzingPage() {
  const navigate  = useNavigate()
  const { uploadedImage, imagePreviewUrl, extractionResult, setCurrentReport } = useAnalysis()
  const { preferences } = usePreferences()

  const [currentStage, setCurrentStage] = useState(0)
  const [elapsed,      setElapsed]      = useState(0)
  const [errorState,   setErrorState]   = useState(null)   // { message, code, suggestion }
  const isProcessingRef = useRef(false)

  function getStatus(index) {
    if (errorState && index === currentStage) return STATUS.ERROR
    if (index < currentStage) return STATUS.DONE
    if (index === currentStage) return STATUS.ACTIVE
    return STATUS.PENDING
  }

  const progressPercent = Math.min(Math.round((currentStage / STAGES.length) * 100), 100)

  /* ── Elapsed timer ── */
  useEffect(() => {
    const timer = setInterval(() => setElapsed(e => e + 1), 1000)
    return () => clearInterval(timer)
  }, [])

  /* ── Real AI analysis pipeline ── */
  const runPipeline = useCallback(async () => {
    if (isProcessingRef.current) return
    isProcessingRef.current = true
    setErrorState(null)
    setCurrentStage(0)

    try {
      // Stage 0 — Validate: check that extraction result exists
      setCurrentStage(0)
      if (!extractionResult) {
        // No extraction in context — navigate back so user can re-scan
        setErrorState({
          message: 'No product extraction found. Please go back and scan a product label first.',
          code: 'ERR_NO_EXTRACTION',
          suggestion: 'Go back to scan a new product label.'
        })
        isProcessingRef.current = false
        return
      }

      // Check if ingredients were detected on the label
      const ingredients = Array.isArray(extractionResult.ingredients) ? extractionResult.ingredients : []
      if (ingredients.length === 0 || extractionResult.extractionMetadata?.ingredientsDetected === false) {
        setErrorState({
          message: 'No ingredient list was detected on this label. Most products list ingredients on the back or side panel under "Ingredients:" or "Composition:".',
          code: 'ERR_NO_INGREDIENTS_DETECTED',
          suggestion: 'Please photograph the ingredient list panel or enter ingredients manually.'
        })
        isProcessingRef.current = false
        return
      }

      // Stage 1 — RAG: evidence retrieval starts on the backend
      setCurrentStage(1)

      // Build full preferences payload from PreferenceContext state
      const preferencesPayload = {
        skin_type:           preferences?.skin_type || '',
        skin_concerns:       Array.isArray(preferences?.skin_concerns) ? preferences.skin_concerns : [],
        sensitivities:       Array.isArray(preferences?.sensitivities_list) ? preferences.sensitivities_list : [],
        dietary_preferences: Array.isArray(preferences?.dietary_preferences) ? preferences.dietary_preferences : [],
        allergies:           Array.isArray(preferences?.allergies) ? preferences.allergies : [],
        avoidIngredients:    Array.isArray(preferences?.avoid_ingredients) ? preferences.avoid_ingredients : [],
        activeTags:          Array.isArray(preferences?.activeTags) ? preferences.activeTags : [],
      }

      // Advance stages smoothly while backend processes
      setCurrentStage(2)
      const stageTimer = setInterval(() => {
        setCurrentStage(prev => (prev < 4 ? prev + 1 : prev))
      }, 2200)

      // 75-second timeout safeguard (aligned above backend 45s AI timeout)
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => {
          const timeoutErr = new Error('Analysis timed out. Please try again.')
          timeoutErr.code = 'ERR_TIMEOUT'
          reject(timeoutErr)
        }, 75000)
      )

      let result
      try {
        result = await Promise.race([
          runAiAnalysis(extractionResult, preferencesPayload),
          timeoutPromise
        ])
      } finally {
        clearInterval(stageTimer)
      }

      // Stage 5 — Preparing personalized report
      setCurrentStage(5)

      if (!result || !result.success) {
        throw Object.assign(
          new Error(result?.message || 'AI analysis did not return a successful result.'),
          { code: result?.code || 'ERR_AI_ANALYSIS_FAILED' }
        )
      }

      // Store result in context for the Report page
      setCurrentReport(result)

      // Done
      setCurrentStage(6)
      setTimeout(() => navigate('/report/demo'), 600)

    } catch (err) {
      console.error('[AnalyzingPage] Pipeline error:', err)
      const errCode = err.code || err?.response?.data?.code || 'ERR_UNKNOWN'
      const errMsg  = err?.response?.data?.message || err.message || 'An unexpected error occurred during analysis.'

      setErrorState({
        message: errMsg,
        code:    errCode,
        suggestion: errCode === 'ERR_AI_BUSY' || errCode === '503'
          ? 'The AI model is experiencing a momentary demand surge. Please click Retry below.'
          : errCode === 'ERR_TIMEOUT'
          ? 'The connection timed out. Please click Retry.'
          : errCode === 'ERR_GEMINI_NOT_CONFIGURED'
          ? 'The AI service is not configured. Please contact support or try again later.'
          : errCode === 'ERR_NO_EXTRACTION'
          ? 'Go back and scan a product label first.'
          : 'Please click Retry Analysis below. Your product data has been preserved.'
      })
    } finally {
      isProcessingRef.current = false
    }
  }, [extractionResult, preferences, setCurrentReport, navigate])

  /* ── Start pipeline once on mount ── */
  useEffect(() => {
    runPipeline()
  }, [runPipeline])

  // Preview URL from context
  const previewUrl = imagePreviewUrl

  return (
    <div className="min-h-screen flex flex-col page-glow">
      <Navbar />

      <main className="flex-grow flex flex-col items-center justify-center px-4 py-12">
        <div className="w-full max-w-2xl flex flex-col items-center animate-slide-up">

          {/* Step badge */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-50 border border-brand-200 text-brand-800 text-xs font-semibold tracking-wide mb-5 shadow-subtle">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-500 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-brand-600" />
            </span>
            <span className="uppercase tracking-wider">Step 3 of 3: Personalizing Your Report</span>
          </div>

          {/* Heading */}
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight text-center leading-tight mb-2">
            Preparing Your Report
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm text-center max-w-md mb-6 leading-relaxed">
            PARAKH is reviewing the ingredients against your personal profile.
          </p>

          {/* ── Main Processing Card ── */}
          <div className="w-full card p-6 sm:p-8 relative overflow-hidden">

            {/* Top shimmer progress bar */}
            <div className="absolute top-0 left-0 right-0 h-1 bg-brand-50 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-brand-400 via-brand-600 to-brand-500 rounded-r-full shimmer-bar transition-all duration-700 ease-out"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            <div className="flex flex-col items-center">

              {/* Product thumbnail with scan animation */}
              <div className="relative mb-8">
                {/* Ambient glow */}
                <div className="absolute -inset-3 bg-gradient-to-tr from-brand-100/50 to-brand-200/30 rounded-2xl blur-md -z-10" />

                <div className="w-24 h-24 rounded-2xl bg-brand-50/70 border-2 border-brand-200/80 shadow-subtle relative overflow-hidden flex items-center justify-center">
                  {previewUrl ? (
                    <img src={previewUrl} alt="Product label" className="w-full h-full object-cover rounded-xl" />
                  ) : (
                    <div className="text-4xl">🧴</div>
                  )}
                  {/* Scan beam */}
                  <div
                    className="absolute inset-x-0 h-0.5 bg-gradient-to-r from-transparent via-brand-500 to-transparent shadow-[0_0_8px_rgba(16,185,129,0.8)] animate-scan-line pointer-events-none"
                    style={{ top: 0 }}
                  />
                  {/* Corner marks */}
                  {[
                    'top-2 left-2 border-t-2 border-l-2',
                    'top-2 right-2 border-t-2 border-r-2',
                    'bottom-2 left-2 border-b-2 border-l-2',
                    'bottom-2 right-2 border-b-2 border-r-2',
                  ].map((cls, i) => (
                    <div key={i} className={`absolute w-2.5 h-2.5 border-brand-400 pointer-events-none ${cls}`} />
                  ))}
                </div>

                {/* Product name pill */}
                <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 bg-white px-3 py-1 rounded-full border border-brand-200 shadow-subtle flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-brand-500" />
                  <span className="text-[11px] font-semibold text-brand-900">
                    {uploadedImage?.name?.split('.')[0] || 'Product Label'}
                  </span>
                </div>
              </div>

              {/* Progress label */}
              <div className="w-full max-w-sm mb-6 mt-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500 mb-2 px-1">
                  <span className="text-brand-800 font-bold">Analysis Pipeline</span>
                  <span className="text-brand-700 bg-brand-50 px-2 py-0.5 rounded-full border border-brand-100 font-bold">
                    Step {Math.min(currentStage + 1, STAGES.length)} of {STAGES.length}
                  </span>
                </div>
                {/* Track bar */}
                <div className="w-full h-2 rounded-full bg-brand-50 border border-brand-100 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-brand-600 to-brand-500 rounded-full shimmer-bar transition-all duration-700 ease-out"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>

              {/* ── Stage Steps List ── */}
              <div className="w-full max-w-sm space-y-2.5 mb-7">
                {STAGES.map((stage, index) => {
                  const status = getStatus(index)
                  return (
                    <div
                      key={stage.id}
                      className={`flex items-center justify-between p-3.5 rounded-2xl transition-all duration-300 ${
                        status === STATUS.DONE    ? 'bg-brand-50/40 border border-brand-100/70' :
                        status === STATUS.ACTIVE  ? 'bg-brand-50/90 border border-brand-300 shadow-subtle ring-2 ring-brand-500/15' :
                        'bg-slate-50/50 border border-slate-200/60 opacity-60'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        {/* Status icon */}
                        {status === STATUS.DONE ? (
                          <div className="w-7 h-7 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                              <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          </div>
                        ) : status === STATUS.ACTIVE ? (
                          <div className="relative flex items-center justify-center w-7 h-7">
                            <span className="absolute inset-0 rounded-full bg-brand-400 opacity-60 animate-pulse-ring" />
                            <span className="w-3.5 h-3.5 rounded-full bg-brand-900 flex items-center justify-center">
                              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                            </span>
                          </div>
                        ) : (
                          <div className="w-7 h-7 rounded-full border-2 border-slate-300 flex items-center justify-center">
                            <span className="w-2 h-2 rounded-full bg-slate-300" />
                          </div>
                        )}
                        <span className={`text-sm font-${status === STATUS.ACTIVE ? 'bold text-brand-900' : status === STATUS.DONE ? 'semibold text-slate-700' : 'medium text-slate-500'}`}>
                          {stage.label}
                        </span>
                      </div>

                      {/* Right status pill */}
                      {status === STATUS.DONE && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 bg-brand-100/80 px-2.5 py-1 rounded-full">
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24">
                            <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                          Done
                        </span>
                      )}
                      {status === STATUS.ACTIVE && (
                        <div className="flex items-center gap-1.5 text-xs font-bold text-brand-900 bg-white border border-brand-200 px-3 py-1 rounded-full shadow-subtle">
                          <svg className="w-3.5 h-3.5 text-brand-600 animate-spin" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                          </svg>
                          Processing...
                        </div>
                      )}
                      {status === STATUS.ERROR && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-red-700 bg-red-50 px-2.5 py-1 rounded-full border border-red-200">
                          ✕ Failed
                        </span>
                      )}
                      {status === STATUS.PENDING && (
                        <span className="text-xs font-medium text-slate-400 px-2 py-0.5">Queued</span>
                      )}
                    </div>
                  )
                })}
              </div>

              {/* ── Error State ── */}
              {errorState && (
                <div className="w-full max-w-sm mb-5 p-4 rounded-2xl bg-red-50 border border-red-200 text-left">
                  <p className="text-sm font-bold text-red-800 mb-1">Analysis failed</p>
                  <p className="text-xs text-red-700 leading-relaxed mb-3">{errorState.message}</p>
                  <p className="text-xs text-slate-500 italic mb-4">{errorState.suggestion}</p>
                  <div className="flex flex-wrap gap-2">
                    {errorState.code === 'ERR_NO_INGREDIENTS_DETECTED' ? (
                      <>
                        <button
                          onClick={() => navigate('/analyze')}
                          className="text-xs font-semibold px-4 py-1.5 rounded-full bg-brand-600 text-white hover:bg-brand-700 transition-colors"
                        >
                          📸 Scan Ingredient Label
                        </button>
                        <button
                          onClick={() => navigate('/analyze', { state: { tab: 'paste' } })}
                          className="text-xs font-semibold px-4 py-1.5 rounded-full bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
                        >
                          ✍️ Enter Manually
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => runPipeline()}
                          className="text-xs font-semibold px-4 py-1.5 rounded-full bg-brand-600 text-white hover:bg-brand-700 transition-colors"
                        >
                          Retry Analysis
                        </button>
                        <button
                          onClick={() => navigate(-1)}
                          className="text-xs font-semibold px-4 py-1.5 rounded-full bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
                        >
                          Go Back
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Elapsed time notice */}
              <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-50 border border-slate-200/70 px-4 py-2 rounded-full mb-4">
                <svg className="w-4 h-4 text-brand-600 animate-pulse" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>Elapsed: {elapsed}s — This usually takes under 10 seconds.</span>
              </div>

              {/* Divider */}
              <div className="w-full border-t border-brand-900/5 my-2" />

              {/* Bottom assurance note */}
              <div className="pt-4 flex items-center gap-2.5 text-center text-xs text-slate-500 max-w-sm">
                <div className="w-5 h-5 rounded-full bg-brand-100 text-brand-800 flex items-center justify-center shrink-0">
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <span className="leading-relaxed">
                  Your results will include ingredient insights, evidence sources, and a confidence score.
                </span>
              </div>
            </div>
          </div>

          {/* Trust signals */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-6 text-xs text-slate-500 font-medium">
            {[
              { icon: '📚', label: 'Verified Public Guidelines' },
              { icon: '🔒', label: 'Encrypted & Private' },
              { icon: '🎯', label: 'Personalized to Your Profile' },
            ].map(({ icon, label }) => (
              <div key={label} className="flex items-center gap-1.5">
                <span>{icon}</span>
                <span>{label}</span>
              </div>
            ))}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  )
}

export default AnalyzingPage
