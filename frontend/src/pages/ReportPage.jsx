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
      badge: 'bg-[#ECFDF5] dark:bg-emerald-950/60 text-[#047857] dark:text-[#34D399] border-emerald-200 dark:border-emerald-800',
      label: 'Reference Supported',
    }
  }
  if (status === 'FLAG' || status === 'CAUTION') {
    return {
      badge: 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
      label: 'Caution',
    }
  }
  return {
    badge: 'bg-slate-100 dark:bg-[#1E293B] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-[#334155]',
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

  // Select 5 high-priority highlights (always surfacing preference conflicts first!)
  const highlightedIngredients = useMemo(() => {
    const conflicts = allIngr.filter(i => (i.preferenceFlags && i.preferenceFlags.length > 0) || i.concerns)
    const supported = allIngr.filter(i => !conflicts.includes(i) && i.evidenceStatus === 'SUPPORTED')
    const rest = allIngr.filter(i => !conflicts.includes(i) && !supported.includes(i))
    const combined = [...conflicts, ...supported, ...rest]
    // Ensure all conflicts are included, and cap highlights at 6 unless conflicts exceed 6
    const limit = Math.max(6, conflicts.length)
    return combined.slice(0, limit)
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
      <main className="flex-grow w-full max-w-[1100px] mx-auto px-4 sm:px-6 py-16 flex flex-col items-center justify-center gap-4">
        <div className="w-10 h-10 rounded-full border-4 border-emerald-100 dark:border-emerald-900 border-t-[#047857] dark:border-t-[#10B981] animate-spin" />
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Loading your report…</p>
      </main>
      <Footer />
    </div>
  )

  if (error) return (
    <div className="min-h-screen flex flex-col page-glow">
      <Navbar />
      <main className="flex-grow w-full max-w-[1100px] mx-auto px-4 sm:px-6 py-16 flex flex-col items-center justify-center gap-4 text-center">
        <div className="w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 flex items-center justify-center text-2xl">
          ⚠️
        </div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Report Unavailable</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm">{error}</p>
        <div className="flex flex-wrap items-center justify-center gap-3 mt-2">
          <button onClick={() => navigate(-1)} className="btn-secondary text-sm">← Go Back</button>
          <Link to="/history" className="btn-secondary text-sm">View History</Link>
          <Link to="/analyze" className="btn-primary text-sm">Analyze a Product</Link>
        </div>
      </main>
      <Footer />
    </div>
  )

  const productName = prodSummary.product_name || analysis.product_name || 'Product Report'
  const brand = prodSummary.brand || analysis.brand || null
  const category = prodSummary.category || analysis.category || 'unknown'
  const totalIngr = prodSummary.total_ingredients || allIngr.length

  const alignCfg = {
    ALIGNED:         { border: 'border-emerald-200 dark:border-emerald-800', bg: 'bg-[#ECFDF5] dark:bg-emerald-950/40', badge: 'bg-[#047857] dark:bg-[#10B981] text-white dark:text-[#022C22]', label: 'Aligned with Your Profile', icon: '✅' },
    CAUTION:         { border: 'border-amber-200 dark:border-amber-800', bg: 'bg-amber-50/80 dark:bg-amber-950/30', badge: 'bg-amber-500 text-white', label: 'Review Considerations', icon: '⚠️' },
    NOT_RECOMMENDED: { border: 'border-red-200 dark:border-red-800', bg: 'bg-red-50/80 dark:bg-red-950/30', badge: 'bg-red-600 text-white', label: 'Conflicts with Your Profile', icon: '🚫' },
    GENERAL:         { border: 'border-[#E2E8F0] dark:border-[#334155]', bg: 'bg-white dark:bg-[#111827]', badge: 'bg-[#047857] dark:bg-[#10B981] text-white dark:text-[#022C22]', label: 'Product Intelligence', icon: '🌿' },
  }[assessment.alignment_status] || { border: 'border-[#E2E8F0] dark:border-[#334155]', bg: 'bg-white dark:bg-[#111827]', badge: 'bg-[#047857] dark:bg-[#10B981] text-white dark:text-[#022C22]', label: 'Product Intelligence', icon: '🌿' }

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
        className={`rounded-xl border transition-colors print-break-inside-avoid ${
          hasFlags
            ? 'border-amber-300 dark:border-amber-800 bg-amber-50/30 dark:bg-amber-950/20'
            : 'border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#111827]'
        }`}
      >
        <button
          type="button"
          onClick={() => setExpandedIdx(isExpanded ? null : cardKey)}
          className="w-full text-left p-4 flex items-start justify-between gap-3"
        >
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">{name}</h4>
              {ingr.role && (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#1E293B] text-slate-600 dark:text-slate-300">
                  {ingr.role}
                </span>
              )}
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${cfg.badge}`}>
                {cfg.label}
              </span>
              {hasFlags && ingr.preferenceFlags.map(flag => (
                <span key={flag} className="badge-caution text-[10px]">
                  ⚠ {flag}
                </span>
              ))}
            </div>
            {ingr.explanation && (
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{ingr.explanation}</p>
            )}
          </div>
          <span className="no-print text-xs font-semibold text-[#047857] dark:text-[#34D399] shrink-0 mt-0.5">
            {isExpanded ? 'Hide ▲' : 'Details ▼'}
          </span>
        </button>

        {isExpanded && (
          <div className="px-4 pb-4 pt-2 border-t border-[#E2E8F0] dark:border-[#334155] space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
            {ingr.benefits && <p><strong className="text-[#047857] dark:text-[#34D399]">Benefits:</strong> {ingr.benefits}</p>}
            {ingr.concerns && <p><strong className="text-amber-700 dark:text-amber-300">Concerns:</strong> {ingr.concerns}</p>}
            {ingr.preference_relation && <p><strong className="text-slate-900 dark:text-slate-100">Personal Relevance:</strong> {ingr.preference_relation}</p>}
            {Array.isArray(ingr.uncertainties) && ingr.uncertainties.length > 0 && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">Note: {ingr.uncertainties.join('; ')}</p>
            )}
            <div className="pt-1 no-print">
              <Link
                to={`/ingredient/${slug}?reportId=${encodeURIComponent(id || '')}`}
                onClick={() => setSelectedIngredient(ingr)}
                className="text-xs font-bold text-[#047857] dark:text-[#34D399] hover:underline"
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

      <main className="flex-grow w-full max-w-[1100px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">

        {/* Print-only Branding Header */}
        <div className="hidden print-only border-b border-slate-300 pb-3 mb-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-lg font-extrabold text-[#047857]">PARAKH — Personalized Product Report</h1>
              <p className="text-xs text-slate-500">Know what goes into your life.</p>
            </div>
            <div className="text-right text-xs text-slate-500">
              <p>Date: {fmtDate(analysis.analysis_timestamp)}</p>
              {preferences?.skin_type && <p>Skin Type: {preferences.skin_type}</p>}
            </div>
          </div>
        </div>

        {/* ── Page Hero ── */}
        <div className="text-center pt-4 pb-2 no-print">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#ECFDF5] border border-emerald-200 text-[#047857] text-xs font-semibold uppercase tracking-widest mb-4">
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
            Product Transparency Report
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight mb-1.5">
            Here's what PARAKH found
          </h1>
          <p className="text-slate-500 text-sm">
            Clear insights from the product label, supported by trusted evidence.
          </p>
        </div>

        {/* ── Top Header: Product Info + Primary Actions ── */}
        <div className="card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 rounded-xl overflow-hidden border border-[#E2E8F0] dark:border-[#334155] bg-[#ECFDF5] dark:bg-[#1E293B] shrink-0 flex items-center justify-center">
              {imagePreviewUrl && isDemo
                ? <img src={imagePreviewUrl} alt="Product label" className="w-full h-full object-cover" />
                : <span className="text-2xl">{categoryEmoji(category)}</span>
              }
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="badge-safe text-[11px] capitalize">{category}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {totalIngr} ingredients · {fmtDate(analysis.analysis_timestamp)}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                {productName}
              </h1>
              {brand && <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{brand}</p>}
            </div>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrintPdf}
              className="btn-secondary text-xs py-2 px-3.5"
            >
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || saved}
              className="btn-primary text-xs py-2 px-4"
            >
              {saving ? 'Saving…' : saved ? 'Saved ✓' : 'Save Report'}
            </button>
          </div>
        </div>

        {saveError && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
            {saveError}
          </div>
        )}

        {/* ── Hero: Personalized Suitability Assessment ── */}
        <section className={`rounded-2xl border p-5 sm:p-6 space-y-4 print-break-inside-avoid ${alignCfg.bg} ${alignCfg.border}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${alignCfg.badge}`}>
              <span>{alignCfg.icon}</span> {alignCfg.label}
            </span>
            {warnings.length > 0 && (
              <span className="text-xs font-bold text-amber-700 dark:text-amber-300">
                {warnings.length} preference {warnings.length === 1 ? 'conflict' : 'conflicts'} detected
              </span>
            )}
          </div>

          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-slate-100 leading-snug">
              {assessment.headline || productName}
            </h2>
            <p className="text-sm text-slate-700 dark:text-slate-300 mt-1.5 leading-relaxed">
              {assessment.suitability_explanation || analysis.summary}
            </p>
          </div>

          {(assessment.key_benefits?.length > 0 || assessment.key_considerations?.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              {assessment.key_benefits?.length > 0 && (
                <div className="bg-white/95 dark:bg-[#111827] rounded-xl border border-emerald-200/80 dark:border-emerald-800/60 p-4">
                  <p className="text-xs font-bold text-[#047857] dark:text-[#34D399] uppercase tracking-wider mb-2">Key Benefits</p>
                  <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                    {assessment.key_benefits.map((b, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="text-[#047857] dark:text-[#34D399] font-bold">•</span>
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {assessment.key_considerations?.length > 0 && (
                <div className="bg-white/95 dark:bg-[#111827] rounded-xl border border-amber-200/80 dark:border-amber-800/60 p-4">
                  <p className="text-xs font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider mb-2">Relevant Concerns &amp; Considerations</p>
                  <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                    {assessment.key_considerations.map((c, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="text-amber-600 dark:text-amber-400 font-bold">•</span>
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
        <div className="no-print flex flex-wrap gap-2 border-b border-[#E2E8F0] dark:border-[#334155] pb-3">
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'ingredients', label: `Ingredient Intelligence (${allIngr.length})` },
            { id: 'evidence', label: `Supporting Evidence (${citations.length})` },
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
                activeTab === tab.id
                  ? 'bg-[#047857] dark:bg-[#10B981] text-white dark:text-[#022C22]'
                  : 'bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#334155] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1E293B]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* ── TAB 1: OVERVIEW ── */}
        {(activeTab === 'overview' || typeof window !== 'undefined' && window.matchMedia?.('print').matches) && (
          <div className="space-y-5">
            {analysis.summary && (
              <div className="card space-y-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">What Is This Product?</h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{analysis.summary}</p>
              </div>
            )}

            {(warnings.length > 0 || infoItems.length > 0) && (
              <div className="card space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Preference Conflicts &amp; Profile Notes</h3>
                <div className="space-y-2">
                  {warnings.map((w, idx) => (
                    <div key={`w-${idx}`} className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
                      <strong>⚠ {w.matched_preference || 'Preference Note'}:</strong> {w.message}
                    </div>
                  ))}
                  {infoItems.map((inf, idx) => (
                    <div key={`i-${idx}`} className="p-3 rounded-xl bg-[#ECFDF5] dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-[#047857] dark:text-[#34D399]">
                      {inf.message}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Key Ingredient Highlights (4-6 items, always surfacing conflicts) */}
            {highlightedIngredients.length > 0 && (
              <div className="card space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Key Ingredient Highlights</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Notable functional ingredients and preference matches ({highlightedIngredients.length} of {allIngr.length}).
                    </p>
                  </div>
                  {allIngr.length > highlightedIngredients.length && (
                    <button
                      type="button"
                      onClick={() => { setActiveTab('ingredients'); setShowAllIngredients(true) }}
                      className="no-print text-xs font-bold text-[#047857] dark:text-[#34D399] hover:underline shrink-0"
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
          <div className="card space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {showAllIngredients ? `All Ingredients (${filteredAllIngredients.length})` : 'Key Ingredient Highlights'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Click any ingredient card to see its purpose, benefits, concerns, and personal relevance.
                </p>
              </div>
              {allIngr.length > highlightedIngredients.length && (
                <button
                  type="button"
                  onClick={() => setShowAllIngredients(prev => !prev)}
                  className="btn-secondary text-xs py-2 px-3.5 shrink-0"
                >
                  {showAllIngredients ? 'Show Highlights Only' : `View All ${allIngr.length} Ingredients`}
                </button>
              )}
            </div>

            {showAllIngredients && (
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={ingSearch}
                  onChange={e => setIngSearch(e.target.value)}
                  placeholder="Search ingredients…"
                  className="flex-1 px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#1E293B] text-sm text-slate-900 dark:text-slate-100"
                />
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
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        ingFilter === f.id
                          ? 'bg-[#047857] dark:bg-[#10B981] text-white dark:text-[#022C22] border-transparent'
                          : 'bg-white dark:bg-[#1E293B] border-[#E2E8F0] dark:border-[#334155] text-slate-600 dark:text-slate-300'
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

            {showAllIngredients && filteredAllIngredients.length > visibleLimit && (
              <div className="text-center pt-2">
                <button
                  type="button"
                  onClick={() => setVisibleLimit(v => v + 12)}
                  className="btn-ghost text-xs py-2 px-4"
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
            <div className="card space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Supporting Citations</h3>
                {qualScore > 0 && (
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Information Completeness: <strong className="text-[#047857] dark:text-[#34D399]">{qualScore}%</strong>
                  </span>
                )}
              </div>

              {citations.length > 0 ? (
                <div className="space-y-2.5">
                  {citations.map((c, idx) => (
                    <div key={`${c.evidence_id}-${idx}`} className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#334155] space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="source-badge">{c.authority || 'Reference'}</span>
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100">{c.source_name || c.title}</span>
                        {c.year && <span className="text-[11px] text-slate-400">({c.year})</span>}
                      </div>
                      {c.quote && <p className="text-xs text-slate-600 dark:text-slate-300 italic">“{c.quote}”</p>}
                      {c.url && (
                        <a href={c.url} target="_blank" rel="noreferrer" className="text-[11px] font-semibold text-[#047857] dark:text-[#34D399] hover:underline inline-block">
                          Open official source ↗
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No direct regulatory monograph citations were matched for this specific list. Refer to the ingredient breakdown for general functional notes.
                </p>
              )}
            </div>

            {analysis.uncertainty_declaration && (
              <div className="card space-y-1.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Limitations &amp; Uncertainties</h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{analysis.uncertainty_declaration}</p>
              </div>
            )}
          </div>
        )}

        <p className="disclaimer-banner">
          ⚕️ {analysis.disclaimer || 'PARAKH provides informational product intelligence based on available public guidelines. It is not a medical diagnosis or treatment system.'}
        </p>
      </main>

      <Footer />
    </div>
  )
}

export default ReportPage
