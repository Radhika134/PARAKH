import { useState, useEffect, useCallback, useMemo } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Navbar from '../components/common/Navbar'
import Footer from '../components/common/Footer'
import { useAnalysis } from '../context/AnalysisContext'
import { usePreferences } from '../context/PreferenceContext'
import { saveReport, getReport } from '../services/api'

function getEvidenceCfg(status) {
  if (status === 'SUPPORTED') {
    return {
      badge: 'bg-brand-50 text-brand-700 border-brand-200',
      label: 'Reference Supported',
    }
  }
  if (status === 'FLAG' || status === 'CAUTION') {
    return {
      badge: 'bg-amber-50 text-amber-800 border-amber-200',
      label: 'Caution',
    }
  }
  return {
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
    label: 'Limited Evidence',
  }
}

const CAT_EMOJI = { food: '🍽️', skincare: '🧴', supplements: '💊' }
function categoryEmoji(cat) { return CAT_EMOJI[(cat || '').toLowerCase()] || '📦' }

function fmtDate(iso) {
  if (!iso) return new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  try {
    return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  } catch { return '' }
}

function ReportPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { currentReport, imagePreviewUrl, setSelectedIngredient } = useAnalysis()
  const { preferences } = usePreferences()

  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [saveError, setSaveError] = useState(null)

  const [activeTab, setActiveTab] = useState('overview') // 'overview' | 'ingredients' | 'evidence'
  const [expandedIdx, setExpandedIdx] = useState(null)
  const [showAllIngredients, setShowAllIngredients] = useState(false)
  const [ingSearch, setIngSearch] = useState('')
  const [ingFilter, setIngFilter] = useState('all') // 'all' | 'conflicts' | 'supported' | 'limited'
  const [visibleLimit, setVisibleLimit] = useState(12)

  const loadReport = useCallback(async () => {
    setLoading(true)
    setError(null)

    if (id === 'demo') {
      if (!currentReport) {
        setError('No active analysis found. Please scan or enter a product first.')
        setLoading(false)
        return
      }
      setReport(currentReport)
      setLoading(false)
      return
    }

    try {
      const res = await getReport(id)
      if (res?.data) {
        setReport({ success: true, analysis: res.data, metadata: res.data.metadata || {} })
        setSaved(true)
      } else {
        setError('Report not found.')
      }
    } catch (err) {
      const msg = err?.response?.data?.message || err.message || 'Failed to load report.'
      setError(msg)
    } finally {
      setLoading(false)
    }
  }, [id, currentReport])

  useEffect(() => { loadReport() }, [loadReport])

  async function handleSave() {
    if (saving || saved) return
    setSaving(true)
    setSaveError(null)
    try {
      const result = await saveReport(report)
      if (result?.success) {
        setSaved(true)
        if (result.report_id && result.report_id !== id) {
          navigate(`/report/${result.report_id}`, { replace: true })
        }
      } else {
        setSaveError('Could not save report. Please try again.')
      }
    } catch (err) {
      const code = err?.response?.data?.code
      const msg = code === 'ERR_DATABASE_UNAVAILABLE'
        ? 'Unable to save right now. Please try again later.'
        : err?.response?.data?.message || err.message || 'Save failed. Please try again.'
      setSaveError(msg)
    } finally {
      setSaving(false)
    }
  }

  function handlePrintPdf() {
    window.print()
  }

  const analysis = report?.analysis || report || {}
  const prodSummary = analysis.product_summary || {}
  const assessment = analysis.personalized_assessment || {}
  const qualityInd = analysis.analysis_quality_indicator || {}
  const allIngr = useMemo(() => analysis.ingredient_breakdown?.all_ingredients || [], [analysis])
  const insights = analysis.personalized_insights || []
  const citations = analysis.evidence_citations || []
  const warnings = insights.filter(i => i.type === 'WARNING' || i.type === 'CAUTION')
  const infoItems = insights.filter(i => i.type === 'INFO' || i.type === 'SUCCESS')
  const qualScore = typeof qualityInd.score === 'number' ? qualityInd.score : (analysis.confidence_score || 0)
  const isDemo = id === 'demo'

  // Prioritize highlights: (1) Allergy/Avoidance conflicts, (2) Sensitivity/Dietary matches, (3) Profile-aligned ingredients, (4) Concerns & Supported evidence
  const highlightedIngredients = useMemo(() => {
    const scoreIng = (ing) => {
      const rel = (ing.preference_relation || '').toLowerCase()
      const hasFlags = Array.isArray(ing.preferenceFlags) && ing.preferenceFlags.length > 0
      if (rel.includes('allergy') || rel.includes('avoid')) return 5
      if (hasFlags) return 4
      if (rel) return 3
      if (ing.concerns) return 2
      if (ing.evidenceStatus === 'SUPPORTED') return 1
      return 0
    }
    const sorted = [...allIngr].sort((a, b) => scoreIng(b) - scoreIng(a))
    const conflictCount = sorted.filter(i => scoreIng(i) >= 4).length
    const limit = Math.max(6, conflictCount)
    return sorted.slice(0, limit)
  }, [allIngr])

  const filteredAllIngredients = useMemo(() => {
    return allIngr.filter(item => {
      const nameMatch = (item.name || '').toLowerCase().includes(ingSearch.toLowerCase())
      if (!nameMatch) return false
      if (ingFilter === 'conflicts') return (item.preferenceFlags?.length > 0) || Boolean(item.concerns)
      if (ingFilter === 'supported') return item.evidenceStatus === 'SUPPORTED'
      if (ingFilter === 'limited') return item.evidenceStatus !== 'SUPPORTED'
      return true
    })
  }, [allIngr, ingSearch, ingFilter])

  if (loading) return (
    <div className="min-h-screen flex flex-col page-glow">
      <Navbar />
      <main className="flex-grow w-full max-w-[1040px] mx-auto px-4 sm:px-6 py-16 flex flex-col items-center justify-center gap-4">
        <div className="w-10 h-10 rounded-full border-4 border-brand-100 border-t-brand-700 animate-spin" />
        <p className="text-sm font-medium text-slate-500">Loading your report…</p>
      </main>
      <Footer />
    </div>
  )

  if (error) return (
    <div className="min-h-screen flex flex-col page-glow">
      <Navbar />
      <main className="flex-grow w-full max-w-[1040px] mx-auto px-4 sm:px-6 py-16 flex flex-col items-center justify-center gap-4 text-center">
        <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-2xl">
          ⚠️
        </div>
        <h2 className="text-xl font-bold text-slate-900">Report Unavailable</h2>
        <p className="text-sm text-slate-500 max-w-sm">{error}</p>
        <div className="flex flex-wrap items-center justify-center gap-3 mt-2">
          <button onClick={() => navigate(-1)} className="btn-secondary text-sm">← Go Back</button>
          <Link to="/history" className="btn-secondary text-sm">View History</Link>
          <Link to="/analyze" className="btn-primary text-sm">Analyze a Product</Link>
        </div>
      </main>
      <Footer />
    </div>
  )

  const productName = prodSummary.product_name || analysis.product_name || 'Unidentified Product'
  const brand = prodSummary.brand || analysis.brand || null
  const category = prodSummary.category || analysis.category || 'unknown'
  const totalIngr = prodSummary.total_ingredients || allIngr.length
  const identityUnconfirmed = prodSummary.identity_confirmed === false || /^Unidentified\b/i.test(productName)
  const preferencesConsidered = Array.isArray(assessment.preferences_considered) ? assessment.preferences_considered : []

  const alignCfg = {
    ALIGNED:         { border: 'border-emerald-200', bg: 'bg-brand-50/80', badge: 'bg-brand-900 text-white', label: 'Appears Suitable for You', icon: '✅' },
    CAUTION:         { border: 'border-amber-200', bg: 'bg-amber-50/80', badge: 'bg-amber-600 text-white', label: 'Suitable with Caution', icon: '⚠️' },
    NOT_RECOMMENDED: { border: 'border-red-200', bg: 'bg-red-50/80', badge: 'bg-red-600 text-white', label: 'Not Recommended for Your Preferences', icon: '🚫' },
    GENERAL:         { border: 'border-brand-900/10', bg: 'bg-white', badge: 'bg-brand-900 text-white', label: 'General Assessment — Personalization Unavailable', icon: '🌿' },
  }[assessment.alignment_status] || { border: 'border-brand-900/10', bg: 'bg-white', badge: 'bg-brand-900 text-white', label: 'General Assessment — Personalization Unavailable', icon: '🌿' }

  const renderIngredientCard = (ingr, idx, keyPrefix = 'ing') => {
    const name = ingr.name || ingr.originalText || `Ingredient ${idx + 1}`
    const cfg = getEvidenceCfg(ingr.evidenceStatus)
    const hasFlags = Array.isArray(ingr.preferenceFlags) && ingr.preferenceFlags.length > 0
    const slug = encodeURIComponent(name.toLowerCase().replace(/\s+/g, '-'))
    const cardKey = `${keyPrefix}-${idx}`
    const isExpanded = expandedIdx === cardKey

    return (
      <div
        key={`${cardKey}-${name}`}
        className={`rounded-2xl border transition-all print-break-inside-avoid ${
          hasFlags
            ? 'border-amber-300 bg-amber-50/40'
            : 'border-slate-200/90 bg-white hover:border-brand-200'
        }`}
      >
        <button
          type="button"
          onClick={() => setExpandedIdx(isExpanded ? null : cardKey)}
          className="w-full text-left p-4 sm:p-5 flex items-start justify-between gap-3"
        >
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm font-bold text-slate-900">{name}</h4>
              {ingr.role && (
                <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200/70">
                  {ingr.role}
                </span>
              )}
              <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${cfg.badge}`}>
                {cfg.label}
              </span>
              {hasFlags && ingr.preferenceFlags.map(flag => (
                <span key={flag} className="badge-caution text-[10px]">
                  ⚠ {flag}
                </span>
              ))}
            </div>
            {ingr.explanation && (
              <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed">{ingr.explanation}</p>
            )}
          </div>
          <span className="no-print text-xs font-semibold text-brand-700 hover:text-brand-900 shrink-0 mt-0.5 inline-flex items-center gap-1">
            {isExpanded ? 'Hide ▲' : 'Details ▼'}
          </span>
        </button>

        {isExpanded && (
          <div className="px-4 sm:px-5 pb-4 pt-3 border-t border-slate-100 space-y-2 text-xs text-slate-700 leading-relaxed">
            {ingr.benefits && <p><strong className="text-brand-800">Benefits:</strong> {ingr.benefits}</p>}
            {ingr.concerns && <p><strong className="text-amber-700">Concerns:</strong> {ingr.concerns}</p>}
            {ingr.preference_relation && <p><strong className="text-slate-900">Personal Relevance:</strong> {ingr.preference_relation}</p>}
            {Array.isArray(ingr.uncertainties) && ingr.uncertainties.length > 0 && (
              <p className="text-[11px] text-slate-500 italic">Note: {ingr.uncertainties.join('; ')}</p>
            )}
            <div className="pt-1 no-print">
              <Link
                to={`/ingredient/${slug}?reportId=${encodeURIComponent(id || '')}`}
                onClick={() => setSelectedIngredient(ingr)}
                className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:text-brand-900 hover:underline"
              >
                View full ingredient profile →
              </Link>
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col page-glow">
      <Navbar />

      <main className="flex-grow w-full max-w-[1040px] mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">

        {/* Print-only Branding Header */}
        <div className="hidden print-only border-b border-slate-300 pb-3 mb-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-lg font-extrabold text-brand-900">PARAKH — Personalized Product Report</h1>
              <p className="text-xs text-slate-500">Know what goes into your life.</p>
            </div>
            <div className="text-right text-xs text-slate-500">
              <p>Date: {fmtDate(analysis.analysis_timestamp)}</p>
              {preferences?.skin_type && <p>Skin Type: {preferences.skin_type}</p>}
            </div>
          </div>
        </div>

        {/* ── Compact Page Title ── */}
        <div className="text-center pt-1 pb-1 no-print animate-slide-up">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-brand-50 border border-brand-200/80 text-brand-900 text-[11px] font-semibold uppercase tracking-widest mb-3">
            <span className="w-1.5 h-1.5 rounded-full bg-brand-500" />
            Product Transparency Report
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Here&apos;s what PARAKH found
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            Clear insights from the product label, supported by trusted evidence.
          </p>
        </div>

        {/* ── Top Header: Product Info + Primary Actions ── */}
        <div className="bg-white rounded-3xl border border-brand-900/10 shadow-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-slide-up">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-16 h-16 rounded-2xl overflow-hidden border border-slate-200 bg-brand-50 shrink-0 flex items-center justify-center">
              {imagePreviewUrl && isDemo
                ? <img src={imagePreviewUrl} alt="Product label" className="w-full h-full object-cover" />
                : <span className="text-2xl">{categoryEmoji(category)}</span>
              }
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="badge-safe text-[11px] capitalize">{category}</span>
                {identityUnconfirmed && (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                    Identity Unconfirmed
                  </span>
                )}
                <span className="text-xs text-slate-500 font-medium">
                  {totalIngr} ingredients · {fmtDate(analysis.analysis_timestamp)}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 truncate mt-1">
                {productName}
              </h2>
              <p className="text-xs text-slate-500 truncate mt-0.5">
                {brand || 'Brand not confirmed on label'}
              </p>
            </div>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handlePrintPdf}
              className="btn-secondary text-xs py-2.5 px-4"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6.72 13.829c-.24.03-.48.062-.72.096m.72-.096a42.415 42.415 0 0110.56 0m-10.56 0L6.34 18m10.94-4.171c.24.03.48.062.72.096m-.72-.096L17.66 18m0 0l.229 2.523a1.125 1.125 0 01-1.12 1.227H7.231c-.662 0-1.18-.568-1.12-1.227L6.34 18m11.318 0h1.091A2.25 2.25 0 0021 15.75V9.456c0-1.081-.768-2.015-1.837-2.175a48.055 48.055 0 00-1.913-.247M6.34 18H5.25A2.25 2.25 0 013 15.75V9.456c0-1.081.768-2.015 1.837-2.175a48.041 48.041 0 011.913-.247m10.5 0a48.536 48.536 0 00-10.5 0m10.5 0V3.375c0-.621-.504-1.125-1.125-1.125h-8.25c-.621 0-1.125.504-1.125 1.125v3.659M18 10.5h.008v.008H18V10.5zm-3 0h.008v.008H15V10.5z" />
              </svg>
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || saved}
              className="btn-primary text-xs py-2.5 px-4 disabled:opacity-75"
            >
              {saving ? 'Saving…' : saved ? 'Saved ✓' : 'Save Report'}
            </button>
          </div>
        </div>

        {saveError && (
          <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
            {saveError}
          </div>
        )}

        {/* ── Hero: Personalized Suitability Assessment ── */}
        <section className={`rounded-3xl border shadow-card p-6 sm:p-7 space-y-4 print-break-inside-avoid ${alignCfg.bg} ${alignCfg.border}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-bold ${alignCfg.badge}`}>
              <span>{alignCfg.icon}</span> {alignCfg.label}
            </span>
            {warnings.length > 0 && (
              <span className="text-xs font-bold text-amber-800 bg-amber-100/80 border border-amber-200 px-3 py-1 rounded-full">
                {warnings.length} preference {warnings.length === 1 ? 'conflict' : 'conflicts'} detected
              </span>
            )}
          </div>

          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-800 mb-1">
              Is this product right for you?
            </p>
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 leading-snug">
              {assessment.headline || productName}
            </h3>
            <p className="text-sm text-slate-700 mt-1.5 leading-relaxed">
              {assessment.suitability_explanation || analysis.summary}
            </p>
          </div>

          {preferencesConsidered.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] font-semibold text-slate-500 mr-1">Evaluated against:</span>
              {preferencesConsidered.map(pref => (
                <span key={pref} className="px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-slate-700">
                  {pref}
                </span>
              ))}
            </div>
          ) : (
            <div className="no-print flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600">
              <span>General assessment — no relevant preferences were configured for this product.</span>
              <Link to="/personalize" className="text-brand-700 font-bold hover:underline shrink-0">
                Set Preferences →
              </Link>
            </div>
          )}

          {(assessment.key_benefits?.length > 0 || assessment.key_considerations?.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              {assessment.key_benefits?.length > 0 && (
                <div className="bg-white rounded-2xl border border-emerald-200/80 p-4 sm:p-5">
                  <p className="text-xs font-bold text-brand-800 uppercase tracking-wider mb-2.5">Key Benefits</p>
                  <ul className="space-y-1.5 text-xs sm:text-[13px] text-slate-700">
                    {assessment.key_benefits.map((b, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="text-brand-700 font-bold">•</span>
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {assessment.key_considerations?.length > 0 && (
                <div className="bg-white rounded-2xl border border-amber-200/80 p-4 sm:p-5">
                  <p className="text-xs font-bold text-amber-800 uppercase tracking-wider mb-2.5">Relevant Concerns &amp; Considerations</p>
                  <ul className="space-y-1.5 text-xs sm:text-[13px] text-slate-700">
                    {assessment.key_considerations.map((c, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="text-amber-600 font-bold">•</span>
                        <span>{c}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>

        {/* ── Three Section Tabs ── */}
        <div className="no-print flex justify-start overflow-x-auto pb-1">
          <div className="inline-flex bg-slate-100 p-1 rounded-2xl border border-slate-200/80 gap-1 shrink-0">
            {[
              { id: 'overview', label: 'Overview' },
              { id: 'ingredients', label: `Ingredient Intelligence (${allIngr.length})` },
              { id: 'evidence', label: `Supporting Evidence (${citations.length})` },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-white text-brand-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* ── TAB 1: OVERVIEW ── */}
        {(activeTab === 'overview' || (typeof window !== 'undefined' && window.matchMedia?.('print').matches)) && (
          <div className="space-y-5">
            {analysis.summary && (
              <div className="bg-white rounded-3xl border border-brand-900/10 shadow-card p-6 space-y-2">
                <h3 className="text-base font-bold text-slate-900">What Is This Product?</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{analysis.summary}</p>
              </div>
            )}

            {(warnings.length > 0 || infoItems.length > 0) && (
              <div className="bg-white rounded-3xl border border-brand-900/10 shadow-card p-6 space-y-3">
                <h3 className="text-base font-bold text-slate-900">Preference Conflicts &amp; Profile Notes</h3>
                <div className="space-y-2.5">
                  {warnings.map((w, idx) => (
                    <div key={`w-${idx}`} className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs sm:text-[13px] text-amber-900 leading-relaxed">
                      <strong>⚠ {w.matched_preference || 'Preference Note'}:</strong> {w.message}
                    </div>
                  ))}
                  {infoItems.map((inf, idx) => (
                    <div key={`i-${idx}`} className="p-3.5 rounded-2xl bg-brand-50 border border-brand-200 text-xs sm:text-[13px] text-brand-900 leading-relaxed">
                      {inf.message}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Key Ingredient Highlights */}
            {highlightedIngredients.length > 0 && (
              <div className="bg-white rounded-3xl border border-brand-900/10 shadow-card p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Key Ingredient Highlights</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Notable functional ingredients and preference matches ({highlightedIngredients.length} of {allIngr.length}).
                    </p>
                  </div>
                  {allIngr.length > highlightedIngredients.length && (
                    <button
                      type="button"
                      onClick={() => { setActiveTab('ingredients'); setShowAllIngredients(true) }}
                      className="no-print text-xs font-bold text-brand-700 hover:text-brand-900 hover:underline shrink-0 self-start sm:self-center"
                    >
                      View All Ingredients →
                    </button>
                  )}
                </div>
                <div className="space-y-2.5">
                  {highlightedIngredients.map((ingr, i) => renderIngredientCard(ingr, i, 'hl'))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── TAB 2: INGREDIENT INTELLIGENCE ── */}
        {activeTab === 'ingredients' && (
          <div className="bg-white rounded-3xl border border-brand-900/10 shadow-card p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  {showAllIngredients ? `All Ingredients (${filteredAllIngredients.length})` : 'Key Ingredient Highlights'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Click any ingredient card to see its purpose, benefits, concerns, and personal relevance.
                </p>
              </div>
              {allIngr.length > highlightedIngredients.length && (
                <button
                  type="button"
                  onClick={() => setShowAllIngredients(prev => !prev)}
                  className="btn-secondary text-xs py-2 px-4 shrink-0 self-start sm:self-center"
                >
                  {showAllIngredients ? 'Show Highlights Only' : `View All ${allIngr.length} Ingredients`}
                </button>
              )}
            </div>

            {showAllIngredients && (
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <input
                    type="text"
                    value={ingSearch}
                    onChange={e => setIngSearch(e.target.value)}
                    placeholder="Search ingredients…"
                    className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/25 focus:border-brand-600 focus:bg-white"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'conflicts', label: 'Conflicts' },
                    { id: 'supported', label: 'Supported' },
                    { id: 'limited', label: 'Limited Info' },
                  ].map(f => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setIngFilter(f.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                        ingFilter === f.id
                          ? 'bg-brand-900 text-white border-transparent'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-brand-500'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              {(showAllIngredients ? filteredAllIngredients.slice(0, visibleLimit) : highlightedIngredients).map((ingr, i) =>
                renderIngredientCard(ingr, i, 'tab')
              )}
            </div>

            {showAllIngredients && filteredAllIngredients.length === 0 && (
              <p className="text-xs text-slate-500 text-center py-6 bg-slate-50/70 rounded-2xl border border-slate-200/70">
                No ingredients match your current filter.
              </p>
            )}

            {showAllIngredients && filteredAllIngredients.length > visibleLimit && (
              <div className="text-center pt-2">
                <button
                  type="button"
                  onClick={() => setVisibleLimit(v => v + 12)}
                  className="btn-ghost text-xs py-2 px-5"
                >
                  Load More ({filteredAllIngredients.length - visibleLimit} remaining)
                </button>
              </div>
            )}
          </div>
        )}

        {/* ── TAB 3: SUPPORTING EVIDENCE ── */}
        {activeTab === 'evidence' && (
          <div className="space-y-5">
            <div className="bg-white rounded-3xl border border-brand-900/10 shadow-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base sm:text-lg font-bold text-slate-900">Supporting Citations</h3>
                {qualScore > 0 && (
                  <span className="text-xs font-semibold text-slate-500 bg-slate-50 border border-slate-200 px-3 py-1 rounded-full">
                    Information Completeness: <strong className="text-brand-800">{qualScore}%</strong>
                  </span>
                )}
              </div>

              {citations.length > 0 ? (
                <div className="space-y-3">
                  {citations.map((c, idx) => (
                    <div key={`${c.evidence_id}-${idx}`} className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200/80 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="source-badge">{c.authority || 'Reference'}</span>
                        <span className="text-xs sm:text-sm font-bold text-slate-900">{c.source_name || c.title}</span>
                        {c.year && <span className="text-[11px] text-slate-400">({c.year})</span>}
                      </div>
                      {c.quote && <p className="text-xs text-slate-600 italic leading-relaxed">“{c.quote}”</p>}
                      {c.url && (
                        <a href={c.url} target="_blank" rel="noreferrer" className="text-xs font-semibold text-brand-700 hover:text-brand-900 hover:underline inline-block">
                          Open official source ↗
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs sm:text-sm text-slate-500 bg-slate-50/70 rounded-2xl border border-slate-200/70 p-4">
                  No direct regulatory monograph citations were matched for this specific list. Refer to the ingredient breakdown for general functional notes.
                </p>
              )}
            </div>

            {analysis.uncertainty_declaration && (
              <div className="bg-white rounded-3xl border border-brand-900/10 shadow-card p-6 space-y-1.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Limitations &amp; Uncertainties</h4>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{analysis.uncertainty_declaration}</p>
              </div>
            )}
          </div>
        )}

        {/* ── Personalization & Next Step Bar ── */}
        <div className="no-print bg-brand-50/70 rounded-3xl border border-brand-200/80 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-slate-900">Your Preferences</p>
            <p className="text-xs text-slate-600">
              Update your skin type, allergens, or watchlist to tailor future product insights.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link to="/personalize" className="btn-secondary text-xs py-2.5 px-4">
              Set Preferences
            </Link>
            <Link to="/analyze" className="btn-primary text-xs py-2.5 px-4">
              Analyze Another Product →
            </Link>
          </div>
        </div>

        <p className="disclaimer-banner">
          ⚕️ {analysis.disclaimer || 'PARAKH provides informational product intelligence based on available public guidelines. It is not a medical diagnosis or treatment system.'}
        </p>
      </main>

      <Footer />
    </div>
  )
}

export default ReportPage
