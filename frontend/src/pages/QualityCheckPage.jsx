import { useState, useEffect } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import Navbar from '../components/common/Navbar'
import Footer from '../components/common/Footer'
import ReticleOverlay from '../components/common/ReticleOverlay'
import ExtractedInfoView from '../components/analyze/ExtractedInfoView'
import { useAnalysis } from '../context/AnalysisContext'
import { checkImageQuality, extractOcrText, extractProductInfo } from '../services/api'


/**
 * QualityCheckPage — Screen S-3
 * Route: /quality-check
 *
 * Phase 3: Connects to real backend quality check + OCR.
 *
 * State machine:
 *   CHECKING_QUALITY → quality check running
 *   QUALITY_FAILED   → quality audit found issues
 *   QUALITY_PASSED   → ready to extract text
 *   RUNNING_OCR      → OCR in progress
 *   OCR_DONE         → text extracted, ready to proceed
 *   ERROR            → backend/network failure
 */

const SCREEN = {
  CHECKING_QUALITY: 'checking_quality',
  QUALITY_FAILED:   'quality_failed',
  QUALITY_WARNING:  'quality_warning',
  QUALITY_PASSED:   'quality_passed',
  RUNNING_OCR:      'running_ocr',
  OCR_DONE:         'ocr_done',
  ERROR:            'error',
}

// ── Reusable quality check row ────────────────────────────────────────────────
function CheckRow({ label, detail, passed, status, failMessage }) {
  const isWarning = status === 'WARNING';
  const isFailed  = status === 'FAILED' || (!passed && !isWarning);
  const isPassed  = status === 'PASSED' || (passed && !isWarning);

  let rowBg = 'bg-emerald-50/50 border-emerald-100';
  let iconBg = 'bg-emerald-100 text-emerald-700';
  let badgeStyle = 'bg-emerald-100 text-emerald-800';
  let badgeLabel = 'Passed';

  if (isWarning) {
    rowBg = 'bg-amber-50/50 border-amber-200';
    iconBg = 'bg-amber-100 text-amber-800';
    badgeStyle = 'bg-amber-100 text-amber-800 border border-amber-300';
    badgeLabel = 'Advisory';
  } else if (isFailed) {
    rowBg = 'bg-red-50/50 border-red-100';
    iconBg = 'bg-red-100 text-red-600';
    badgeStyle = 'bg-red-100 text-red-700';
    badgeLabel = 'Failed';
  }

  return (
    <div className={`flex items-start gap-4 p-4 rounded-2xl border transition-all ${rowBg}`}>
      <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${iconBg}`}>
        {isPassed && (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
            <path d="M4.5 12.75l6 6 9-13.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
        {isWarning && (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
        {isFailed && (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path d="M6 18L18 6M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-slate-800">{label}</p>
        <p className="text-xs text-slate-500 mt-0.5">{detail}</p>
        {(isFailed || isWarning) && failMessage && (
          <p className={`text-xs font-medium mt-1.5 leading-relaxed ${isWarning ? 'text-amber-800' : 'text-red-600'}`}>
            {failMessage}
          </p>
        )}
      </div>
      <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full shrink-0 self-start mt-0.5 ${badgeStyle}`}>
        {badgeLabel}
      </span>
    </div>
  )
}

// ── Loading spinner with label ─────────────────────────────────────────────────
function LoadingSpinner({ label, sub }) {
  return (
    <div className="flex flex-col items-center justify-center py-10 gap-4">
      <div className="relative w-12 h-12">
        <div className="absolute inset-0 rounded-full border-4 border-brand-100" />
        <div className="absolute inset-0 rounded-full border-4 border-t-brand-600 animate-spin" />
      </div>
      <div className="text-center">
        <p className="text-sm font-semibold text-slate-700">{label}</p>
        {sub && <p className="text-xs text-slate-400 mt-1">{sub}</p>}
      </div>
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────
function QualityCheckPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const directExtraction = location.state?.directExtraction

  const { uploadedImage, uploadedImages, imagePreviewUrl, setQualityResult, setOcrResult, setExtractionResult } = useAnalysis()
  const activeImages = (uploadedImages && uploadedImages.length > 0)
    ? uploadedImages
    : (uploadedImage ? [{ id: 'single', file: uploadedImage, previewUrl: imagePreviewUrl }] : [])

  const [activePreviewIdx, setActivePreviewIdx] = useState(0)
  const [screen, setScreen]         = useState(SCREEN.CHECKING_QUALITY)
  const [qualityData, setQualityData] = useState(null)
  const [ocrData, setOcrData]       = useState(null)
  const [extractionData, setExtractionData] = useState(null)
  const [isExtracting, setIsExtracting]     = useState(false)
  const [errorMsg, setErrorMsg]     = useState('')
  const [ocrError, setOcrError]     = useState('')  // error shown on quality-passed screen

  // ── On mount: check for direct extraction or redirect if no image ────────────
  useEffect(() => {
    if (directExtraction) {
      setScreen(SCREEN.OCR_DONE)
      setOcrData({
        success: true,
        rawText: directExtraction.rawText || '',
        wordCount: (directExtraction.rawText || '').split(/\s+/).filter(Boolean).length,
        charCount: (directExtraction.rawText || '').length,
        avgConfidence: directExtraction.extractionMetadata?.ocrConfidence || 100
      })
      setExtractionData(directExtraction)
      setExtractionResult(directExtraction)
      return
    }

    if (activeImages.length === 0) {
      navigate('/analyze', { replace: true })
      return
    }
    doQualityCheck()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Quality check (supports 1 to 4 images) ─────────────────────────────────
  async function doQualityCheck() {
    setScreen(SCREEN.CHECKING_QUALITY)
    setQualityData(null)
    setOcrData(null)
    setExtractionData(null)
    setErrorMsg('')
    setOcrError('')

    try {
      if (activeImages.length <= 1) {
        const result = await checkImageQuality(activeImages[0].file)
        setQualityData(result)
        setQualityResult(result)

        if (result.overallStatus === 'WARNING' || result.hasWarning) {
          setScreen(SCREEN.QUALITY_WARNING)
        } else if (result.passed) {
          setScreen(SCREEN.QUALITY_PASSED)
        } else {
          setScreen(SCREEN.QUALITY_FAILED)
        }
        return
      }

      // Multi-image quality check: evaluate each photo, aggregate worst status
      const results = []
      for (const img of activeImages) {
        results.push(await checkImageQuality(img.file))
      }
      const anyFailed = results.some(r => !r.passed && r.overallStatus !== 'WARNING' && !r.hasWarning)
      const anyWarning = results.some(r => r.overallStatus === 'WARNING' || r.hasWarning)
      const avgScore = Math.round(results.reduce((s, r) => s + (r.qualityScore || 0), 0) / results.length)
      const primary = results.find(r => !r.passed) || results[0]
      const aggregated = {
        ...primary,
        qualityScore: avgScore,
        passed: !anyFailed,
        hasWarning: anyWarning,
        overallStatus: anyFailed ? 'FAILED' : anyWarning ? 'WARNING' : 'PASSED',
        perImageResults: results,
      }
      setQualityData(aggregated)
      setQualityResult(aggregated)

      if (anyFailed) {
        setScreen(SCREEN.QUALITY_FAILED)
      } else if (anyWarning) {
        setScreen(SCREEN.QUALITY_WARNING)
      } else {
        setScreen(SCREEN.QUALITY_PASSED)
      }
    } catch (err) {
      console.error('[QualityCheckPage] quality check error:', err)
      setErrorMsg(friendlyNetworkError(err))
      setScreen(SCREEN.ERROR)
    }
  }

  // ── OCR & Phase 4 Extraction (supports 1 to 4 images) ──────────────────────
  async function doOcr() {
    setScreen(SCREEN.RUNNING_OCR)
    setOcrError('')
    setExtractionData(null)
    setExtractionResult(null)

    try {
      if (activeImages.length <= 1) {
        const result = await extractOcrText(activeImages[0].file)
        setOcrData(result)
        setOcrResult(result)

        if (result && result.success) {
          setIsExtracting(true)
          try {
            const extractedResponse = await extractProductInfo(result)
            if (extractedResponse?.success && extractedResponse?.data) {
              setExtractionData(extractedResponse.data)
              setExtractionResult(extractedResponse.data)
            } else {
              setOcrError('Could not extract structured product and ingredient details. Please retry or enter ingredients manually.')
              setScreen(SCREEN.QUALITY_PASSED)
              return
            }
          } catch (extractErr) {
            console.error('[QualityCheckPage] Extraction service error:', extractErr)
            setOcrError(friendlyNetworkError(extractErr))
            setScreen(SCREEN.QUALITY_PASSED)
            return
          } finally {
            setIsExtracting(false)
          }
        }

        setScreen(SCREEN.OCR_DONE)
        return
      }

      // Multi-image OCR: extract text from each photo, then merge via backend
      const ocrResults = []
      for (const img of activeImages) {
        try {
          ocrResults.push(await extractOcrText(img.file))
        } catch (imgErr) {
          console.warn('[QualityCheckPage] OCR failed for one image:', imgErr?.message)
          ocrResults.push({ success: false, rawText: '', wordCount: 0, charCount: 0, avgConfidence: 0 })
        }
      }

      const anySuccess = ocrResults.some(r => r && r.success && r.rawText)
      const combinedRawText = ocrResults
        .map((r, i) => (r?.rawText ? `--- Photo ${i + 1} ---\n${r.rawText}` : ''))
        .filter(Boolean)
        .join('\n\n')
      const validConf = ocrResults.filter(r => typeof r?.avgConfidence === 'number' && r.avgConfidence > 0)
      const avgConf = validConf.length > 0
        ? Math.round(validConf.reduce((s, r) => s + r.avgConfidence, 0) / validConf.length)
        : 0

      const combinedOcr = {
        success: anySuccess,
        rawText: combinedRawText,
        wordCount: ocrResults.reduce((s, r) => s + (r?.wordCount || 0), 0),
        charCount: combinedRawText.length,
        avgConfidence: avgConf,
      }
      setOcrData(combinedOcr)
      setOcrResult(combinedOcr)

      if (anySuccess) {
        setIsExtracting(true)
        try {
          const extractedResponse = await extractProductInfo(ocrResults)
          if (extractedResponse?.success && extractedResponse?.data) {
            setExtractionData(extractedResponse.data)
            setExtractionResult(extractedResponse.data)
          } else {
            setOcrError('Could not combine extracted product and ingredient details. Please retry or enter ingredients manually.')
            setScreen(SCREEN.QUALITY_PASSED)
            return
          }
        } catch (extractErr) {
          console.error('[QualityCheckPage] Multi-extraction service error:', extractErr)
          setOcrError(friendlyNetworkError(extractErr))
          setScreen(SCREEN.QUALITY_PASSED)
          return
        } finally {
          setIsExtracting(false)
        }
      }

      setScreen(SCREEN.OCR_DONE)
    } catch (err) {
      console.error('[QualityCheckPage] OCR error:', err)
      setOcrError(friendlyNetworkError(err))
      setScreen(SCREEN.QUALITY_PASSED)
    }
  }


  // ── Error message helper ───────────────────────────────────────────────────
  function friendlyNetworkError(err) {
    if (err?.code === 'ERR_NETWORK' || err?.response?.status === 503) {
      return 'Could not reach the server. Make sure the backend is running and try again.'
    }
    if (err?.code === 'ECONNABORTED' || err?.message?.includes('timeout')) {
      return 'The request timed out. Try a smaller image or check your connection.'
    }
    const serverMsg = err?.response?.data?.message
    return serverMsg || 'An unexpected error occurred. Please try again.'
  }

  // ── Build quality check rows from backend result ───────────────────────────
  function getCheckRows(data) {
    if (!data?.metrics) return []
    const m = data.metrics
    return [
      {
        id:          'clarity',
        label:       'Image Clarity',
        passed:      m.textClarity?.passed ?? false,
        status:      m.textClarity?.status || (m.textClarity?.passed ? 'PASSED' : 'FAILED'),
        detail:      m.textClarity?.laplacianScore != null
          ? `Sharpness score: ${m.textClarity.laplacianScore.toFixed(1)} (min: 80)`
          : 'Sharpness check',
        failMessage: m.textClarity?.message,
      },
      {
        id:          'lighting',
        label:       'Lighting & Contrast',
        passed:      m.lightingContrast?.passed ?? false,
        status:      m.lightingContrast?.status || (m.lightingContrast?.passed ? 'PASSED' : 'FAILED'),
        detail:      m.lightingContrast?.meanBrightness != null
          ? `Brightness: ${m.lightingContrast.meanBrightness} · Contrast: ${m.lightingContrast.stdDev}`
          : 'Brightness check',
        failMessage: m.lightingContrast?.message,
      },
      {
        id:          'framing',
        label:       'Image Size & Framing',
        passed:      m.labelFraming?.passed ?? false,
        status:      m.labelFraming?.status || (m.labelFraming?.passed ? 'PASSED' : 'FAILED'),
        detail:      m.labelFraming?.width != null
          ? `Image: ${m.labelFraming.width}×${m.labelFraming.height}px`
          : 'Dimension check',
        failMessage: m.labelFraming?.message,
      },
    ]
  }

  const checkRows  = getCheckRows(qualityData)
  const previewUrl = activeImages[activePreviewIdx]?.previewUrl || imagePreviewUrl
  const activeFile = activeImages[activePreviewIdx]?.file || uploadedImage

  // ── Status chip on image ───────────────────────────────────────────────────
  function ImageChip() {
    const chips = {
      [SCREEN.CHECKING_QUALITY]: { label: 'ANALYZING…',     color: 'bg-amber-700/90',  pulse: true  },
      [SCREEN.QUALITY_FAILED]:   { label: 'QUALITY ISSUES', color: 'bg-red-700/90',    pulse: false },
      [SCREEN.QUALITY_WARNING]:  { label: 'QUALITY ADVISORY', color: 'bg-amber-700/90',  pulse: false },
      [SCREEN.QUALITY_PASSED]:   { label: 'LABEL DETECTED', color: 'bg-brand-900/90',  pulse: true  },
      [SCREEN.RUNNING_OCR]:      { label: 'READING TEXT…',  color: 'bg-brand-700/90',  pulse: true  },
      [SCREEN.OCR_DONE]:         { label: 'TEXT EXTRACTED', color: 'bg-brand-900/90',  pulse: false },
      [SCREEN.ERROR]:            { label: 'ERROR',           color: 'bg-slate-700/90',  pulse: false },
    }
    const c = chips[screen] || chips[SCREEN.ERROR]
    return (
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 pointer-events-none">
        <div className={`${c.color} backdrop-blur-md px-4 py-1.5 rounded-full text-xs text-white font-bold shadow-lg flex items-center gap-1.5`}>
          <span className={`w-1.5 h-1.5 rounded-full bg-white/80 ${c.pulse ? 'animate-pulse' : ''}`} />
          {c.label}
        </div>
      </div>
    )
  }

  // ── Page heading ───────────────────────────────────────────────────────────
  const headings = {
    [SCREEN.CHECKING_QUALITY]: { step: 'Step 2 of 3: Quality Verification',   title: 'Review Your Product Image',       sub: 'Make sure the label is clear enough for PARAKH to read and analyze accurately.' },
    [SCREEN.QUALITY_FAILED]:   { step: 'Step 2 of 3: Quality Verification',   title: 'Image Quality Issues Found',      sub: 'Your image has issues that may affect accuracy. See details below.' },
    [SCREEN.QUALITY_WARNING]:  { step: 'Step 2 of 3: Quality Verification',   title: 'Quality Advisory',                sub: 'Some quality concerns detected. You may still proceed, but results may vary.' },
    [SCREEN.QUALITY_PASSED]:   { step: 'Step 2 of 3: Quality Verification',   title: 'Review Your Product Image',       sub: 'All quality checks passed. Click "Extract Text" to read your product label.' },
    [SCREEN.RUNNING_OCR]:      { step: 'Step 3 of 3: Text Extraction',        title: 'Reading Label Text…',             sub: 'Reading your product label. Please wait…' },
    [SCREEN.OCR_DONE]:         { step: 'Step 3 of 3: Text Extraction',        title: 'Text Extraction Complete',        sub: 'Label text read successfully. Review the ingredients below, then proceed.' },
    [SCREEN.ERROR]:            { step: 'Error',                               title: 'Something Went Wrong',            sub: 'Could not reach the server. Please check your connection and try again.' },
  }
  const heading = headings[screen] || headings[SCREEN.ERROR]

  return (
    <div className="min-h-screen flex flex-col page-glow">
      <Navbar />

      <main className="flex-grow w-full max-w-5xl mx-auto px-4 sm:px-6 py-10">

        {/* Back link */}
        <Link
          to="/analyze"
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-500 hover:text-brand-800 transition-colors mb-6"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Back to Upload
        </Link>

        {/* Page heading */}
        <div className={`text-center animate-slide-up ${screen === SCREEN.OCR_DONE && extractionData ? 'mb-6' : 'mb-10'}`}>
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#ECFDF5] border border-emerald-200 text-[#047857] text-xs font-semibold uppercase tracking-widest mb-4">
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
            {heading.step}
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight mb-2">
            {heading.title}
          </h1>
          <p className="text-slate-500 text-sm max-w-md mx-auto">
            {heading.sub || (
              <>
                {screen === SCREEN.CHECKING_QUALITY && 'Evaluating sharpness, lighting, and label visibility…'}
                {screen === SCREEN.QUALITY_FAILED   && 'Your image has issues that may affect accuracy. See details below.'}
                {screen === SCREEN.RUNNING_OCR      && 'Reading your product label. Please wait…'}
                {screen === SCREEN.OCR_DONE         && (ocrData?.success ? 'Label text read successfully. Review the ingredients below, then proceed.' : 'Could not find readable text. Try a clearer image or enter ingredients manually.')}
                {screen === SCREEN.ERROR            && 'Could not reach the server. Please check your connection and try again.'}
              </>
            )}
          </p>
        </div>

        {/* Full-width Ingredient Review when extraction is ready (no 50/50 split) */}
        {screen === SCREEN.OCR_DONE && extractionData ? (
          <ExtractedInfoView
            data={extractionData}
            imagePreviewUrl={previewUrl}
            qualityData={qualityData}
            onProceed={(updated) => {
              if (updated) {
                setExtractionData(updated)
                setExtractionResult(updated)
              }
              navigate('/analyzing')
            }}
            onStartOver={() => navigate('/analyze')}
            onManualEntry={() => navigate('/analyze', { state: { tab: 'paste' } })}
          />
        ) : (
        /* Two-column layout for quality audit & reading stage */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">

          {/* ── Left: Image Preview ── */}
          <div className="space-y-3 animate-slide-up">
            <div className="relative aspect-[4/5] rounded-3xl overflow-hidden bg-slate-100 shadow-card border-2 border-white">
              {previewUrl ? (
                <img src={previewUrl} alt="Product label" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-brand-50">
                  <div className="text-center"><div className="text-5xl mb-2">🧴</div><p className="text-xs text-brand-600 font-medium">Product Label</p></div>
                </div>
              )}
              <ReticleOverlay size="lg" />
              <ImageChip />
            </div>

            {/* Multi-image selector strip */}
            {activeImages.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {activeImages.map((img, idx) => (
                  <button
                    key={img.id || idx}
                    type="button"
                    onClick={() => setActivePreviewIdx(idx)}
                    className={`w-14 h-14 rounded-xl overflow-hidden border-2 shrink-0 transition-all ${
                      activePreviewIdx === idx
                        ? 'border-brand-700 ring-2 ring-brand-500/30'
                        : 'border-slate-200 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img src={img.previewUrl} alt={`Photo ${idx + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            {/* File info */}
            {activeFile && (
              <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-500">
                <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="font-medium text-slate-700 truncate">{activeFile.name}</span>
                <span className="ml-auto shrink-0 text-slate-400">{(activeFile.size / 1024).toFixed(0)} KB</span>
              </div>
            )}
          </div>

          {/* ── Right: Dynamic panel ── */}
          <div className="space-y-4 animate-slide-up">

            {/* ── CHECKING QUALITY ── */}
            {screen === SCREEN.CHECKING_QUALITY && (
              <div className="bg-white rounded-3xl border border-slate-100 shadow-card p-6">
                <LoadingSpinner
                  label="Running quality checks…"
                  sub="Sharpness · Lighting · Contrast · Framing"
                />
              </div>
            )}

            {/* ── ERROR ── */}
            {screen === SCREEN.ERROR && (
              <div className="bg-white rounded-3xl border border-red-100 shadow-card p-6 space-y-4">
                <div className="flex items-start gap-3 p-4 rounded-2xl bg-red-50 border border-red-200">
                  <div className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 bg-red-100 text-red-600 mt-0.5">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                  <div>
                    <p className="font-bold text-sm text-red-900">Service Unavailable</p>
                    <p className="text-xs text-red-700 mt-1 leading-relaxed">{errorMsg}</p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <Link to="/analyze" className="btn-secondary text-sm py-3 flex-1 text-center">← Change Image</Link>
                  <button onClick={doQualityCheck} className="btn-primary text-sm py-3 flex-1">Retry</button>
                </div>
              </div>
            )}

            {/* ── QUALITY FAILED ── */}
            {screen === SCREEN.QUALITY_FAILED && qualityData && (
              <div className="bg-white rounded-3xl border border-slate-100 shadow-card p-6 space-y-5">
                {/* Overall badge */}
                <div className="flex items-center gap-3 p-4 rounded-2xl bg-red-50 border border-red-200">
                  <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-red-500 text-white">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path d="M6 18L18 6M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                  <div>
                    <p className="font-bold text-sm text-red-900">Quality Score: {qualityData.qualityScore}% — Issues Detected</p>
                    <p className="text-xs text-red-700 mt-0.5">Image quality is low. You can retake the photo, try OCR anyway, or type ingredients manually.</p>
                  </div>
                </div>

                {/* Checklist */}
                <div className="space-y-2.5">
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Quality Checklist</p>
                  {checkRows.map(r => <CheckRow key={r.id} {...r} />)}
                </div>

                <div className="flex flex-col gap-2 pt-1">
                  <div className="flex gap-3">
                    <Link to="/analyze" className="btn-primary text-sm py-3 flex-1 text-center">
                      ← Retake Photo
                    </Link>
                    <button onClick={doOcr} className="btn-secondary text-sm py-3 flex-1">
                      Attempt OCR Anyway
                    </button>
                  </div>
                  <button
                    onClick={() => navigate('/analyze', { state: { tab: 'paste' } })}
                    className="w-full py-2.5 px-4 text-xs font-semibold text-brand-700 bg-brand-50 hover:bg-brand-100 rounded-xl border border-brand-200 transition-colors flex items-center justify-center gap-2"
                  >
                    <span>✍️</span> Type or Paste Ingredients Manually
                  </button>
                </div>
                <p className="disclaimer-banner">⚕️ PARAKH provides general product information only — not medical advice.</p>
              </div>
            )}

            {/* ── QUALITY WARNING ── */}
            {screen === SCREEN.QUALITY_WARNING && qualityData && (
              <div className="bg-white rounded-3xl border border-amber-200 shadow-card p-6 space-y-5">
                {/* Overall badge */}
                <div className="flex items-center gap-3 p-4 rounded-2xl bg-amber-50 border border-amber-200">
                  <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-amber-500 text-white">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                  <div>
                    <p className="font-bold text-sm text-amber-900">Quality Score: {qualityData.qualityScore}% — Minor Quality Warning</p>
                    <p className="text-xs text-amber-700 mt-0.5">Image quality is acceptable for OCR, but minor issues were detected. You may proceed or adjust.</p>
                  </div>
                </div>

                {/* Checklist */}
                <div className="space-y-2.5">
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Quality Checklist</p>
                  {checkRows.map(r => <CheckRow key={r.id} {...r} />)}
                </div>

                {/* Suggestions if any */}
                {qualityData.suggestions && qualityData.suggestions.length > 0 && (
                  <div className="p-3 bg-amber-50/50 rounded-xl border border-amber-200/60 text-xs text-amber-800 space-y-1">
                    <p className="font-semibold text-amber-900">Suggestions:</p>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {qualityData.suggestions.map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex flex-col gap-2 pt-1">
                  <div className="flex gap-3">
                    <Link to="/analyze" className="btn-secondary text-sm py-3 flex-1 text-center">
                      ← Retake Photo
                    </Link>
                    <button onClick={doOcr} className="btn-primary text-sm py-3 flex-1">
                      Extract Text
                      <svg className="w-4 h-4 inline-block ml-1" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                        <path d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </button>
                  </div>
                  <button
                    onClick={() => navigate('/analyze', { state: { tab: 'paste' } })}
                    className="w-full py-2.5 px-4 text-xs font-semibold text-brand-700 bg-brand-50 hover:bg-brand-100 rounded-xl border border-brand-200 transition-colors flex items-center justify-center gap-2"
                  >
                    <span>✍️</span> Type or Paste Ingredients Manually
                  </button>
                </div>
                <p className="disclaimer-banner">⚕️ PARAKH provides general product information only — not medical advice.</p>
              </div>
            )}

            {/* ── QUALITY PASSED ── */}
            {screen === SCREEN.QUALITY_PASSED && qualityData && (
              <div className="bg-white rounded-3xl border border-slate-100 shadow-card p-6 space-y-5">
                {/* Overall badge */}
                <div className="flex items-center gap-3 p-4 rounded-2xl bg-brand-50 border border-brand-200">
                  <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-brand-500 text-white">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                      <path d="M4.5 12.75l6 6 9-13.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                  <div>
                    <p className="font-bold text-sm text-brand-900">Quality Score: {qualityData.qualityScore}% — Good to Go</p>
                    <p className="text-xs text-brand-700 mt-0.5">All checks passed. Ready for text extraction.</p>
                  </div>
                </div>

                {/* Checklist */}
                <div className="space-y-2.5">
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Quality Checklist</p>
                  {checkRows.map(r => <CheckRow key={r.id} {...r} />)}
                </div>

                {/* OCR error (if previous attempt failed) */}
                {ocrError && (
                  <div className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 border border-red-100 text-xs text-red-700">
                    <svg className="w-4 h-4 shrink-0 mt-0.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <span>{ocrError}</span>
                  </div>
                )}

                <div className="flex gap-3 pt-1">
                  <Link to="/analyze" className="btn-secondary text-sm py-3 flex-1 text-center">← Change Image</Link>
                  <button onClick={doOcr} className="btn-primary text-sm py-3 flex-1">
                    Extract Text
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                      <path d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                </div>
                <p className="disclaimer-banner">⚕️ PARAKH provides general product information only — not medical advice.</p>
              </div>
            )}

            {/* ── RUNNING OCR ── */}
            {screen === SCREEN.RUNNING_OCR && (
              <div className="bg-white rounded-3xl border border-slate-100 shadow-card p-6">
                <LoadingSpinner
                  label="Reading your product label…"
                  sub="Identifying product details and ingredients"
                />
              </div>
            )}

            {/* ── OCR DONE & PHASE 4 EXTRACTION VIEW ── */}
            {screen === SCREEN.OCR_DONE && ocrData && (
              <div className="space-y-6">
                {extractionData ? (
                  <ExtractedInfoView
                    data={extractionData}
                    onProceed={(updated) => {
                      if (updated) {
                        setExtractionData(updated)
                        setExtractionResult(updated)
                      }
                      navigate('/analyzing')
                    }}
                    onStartOver={() => navigate('/analyze')}
                    onManualEntry={() => navigate('/analyze', { state: { tab: 'paste' } })}
                  />
                ) : (
                  <div className="bg-white rounded-3xl border border-slate-100 shadow-card p-6 space-y-5">
                    {/* OCR result badge */}
                    {ocrData.success ? (
                      <div className="flex items-center gap-3 p-4 rounded-2xl bg-brand-50 border border-brand-200">
                        <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-brand-500 text-white">
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                            <path d="M4.5 12.75l6 6 9-13.5" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </div>
                        <div>
                          <p className="font-bold text-sm text-brand-900">Text Extracted Successfully</p>
                          <p className="text-xs text-brand-700 mt-0.5">
                            {ocrData.wordCount} words · {ocrData.charCount} characters · Confidence: {ocrData.avgConfidence}%
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start gap-3 p-4 rounded-2xl bg-amber-50 border border-amber-200">
                        <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-amber-100 text-amber-700 mt-0.5">
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                            <path d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </div>
                        <div>
                          <p className="font-bold text-sm text-amber-900">No Readable Text Found</p>
                          <p className="text-xs text-amber-700 mt-0.5">
                            {ocrData.error || 'Try a clearer, higher-resolution photo of the label.'}
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Extracted text preview */}
                    {ocrData.success && ocrData.rawText && (
                      <div>
                        <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">Raw OCR Text Preview</p>
                        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 max-h-44 overflow-y-auto">
                          <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap break-words font-mono">
                            {ocrData.rawText}
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Actions — never allow premature navigation to /analyzing without valid extractionData */}
                    <div className="flex flex-col gap-2 pt-1">
                      <div className="flex gap-3">
                        <Link to="/analyze" className="btn-secondary text-sm py-3 flex-1 text-center">← Start Over</Link>
                        <button onClick={doOcr} className="btn-primary text-sm py-3 flex-1">
                          {ocrData.success ? 'Retry Extraction' : 'Try OCR Again'}
                        </button>
                      </div>
                      <button
                        onClick={() => navigate('/analyze', { state: { tab: 'paste' } })}
                        className="w-full py-2.5 px-3 text-xs font-semibold text-brand-700 bg-brand-50 hover:bg-brand-100 rounded-xl border border-brand-200 transition-colors"
                      >
                        ✍️ Type Ingredients Manually
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}


          </div>
        </div>
        )}
      </main>

      <Footer />
    </div>
  )
}

export default QualityCheckPage
