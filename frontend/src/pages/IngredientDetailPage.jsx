import { useState, useEffect } from 'react'
import { Link, useParams, useSearchParams, useNavigate } from 'react-router-dom'
import Navbar from '../components/common/Navbar'
import Footer from '../components/common/Footer'
import { useAnalysis } from '../context/AnalysisContext'
import { getReport } from '../services/api'

/* ─── Static fallback DB (kept for known well-documented ingredients) ─── */
const INGREDIENT_DB = {
  'niacinamide': {
    name:        'Niacinamide',
    aliases:     ['Nicotinamide', 'Vitamin B3', 'Pyridine-3-carboxamide'],
    function:    'Skin Conditioner',
    description: `Niacinamide is a water-soluble form of Vitamin B3 that plays multiple beneficial roles in skin care.
It improves skin texture, minimizes pore appearance, regulates sebum production, and brightens uneven skin tone.
Clinical studies have demonstrated its effectiveness in reducing hyperpigmentation and improving skin barrier function.`,
    regulatoryStatus: [
      { authority: 'FSSAI', status: 'Approved',  detail: 'Permitted as a cosmetic ingredient under Schedule II of the Cosmetics Rules, 2020.', color: 'brand' },
      { authority: 'WHO',   status: 'Safe',       detail: 'Listed as an essential nutrient; topical application considered safe for general use.', color: 'brand' },
      { authority: 'FDA',   status: 'GRAS',       detail: 'Generally Recognized as Safe (GRAS); approved for topical use in OTC products.', color: 'brand' },
    ],
    evidence: [
      { source: 'PubMed', ref: 'PMID: 32448764', quote: '"Topical 5% niacinamide application significantly reduced hyperpigmentation after 8 weeks of use in a double-blind RCT."' },
      { source: 'J. Clinical & Aesthetic Dermatology', ref: '2014; 7(7):22–30', quote: '"Niacinamide reduces sebum excretion rate and improves enlarged pore appearance with consistent topical use."' },
    ],
  },
  'fragrance': {
    name:        'Fragrance',
    aliases:     ['Parfum', 'Aroma', 'Fragrance Mix'],
    function:    'Masking Agent / Sensitizer',
    description: `The term "Fragrance" or "Parfum" represents a blend of aromatic chemicals whose exact composition is often proprietary.
Fragrance is one of the most common causes of contact dermatitis and skin sensitivity reactions.
Manufacturers may list all fragrance components under a single term.`,
    regulatoryStatus: [
      { authority: 'FSSAI', status: 'Permitted with limits', detail: 'Permitted in cosmetics; restricted allergens must be declared separately above 0.001% concentration.', color: 'amber' },
      { authority: 'WHO',   status: 'Use caution',           detail: 'Certain fragrance components (Linalool, Limonene) are documented contact allergens.', color: 'amber' },
      { authority: 'FDA',   status: 'Permitted',             detail: 'Allowed in cosmetics; FDA does not require disclosure of individual fragrance components.', color: 'amber' },
    ],
    evidence: [
      { source: 'PubMed', ref: 'PMID: 29194789', quote: '"Fragrance remains the most common allergen in contact dermatitis patch test series, accounting for up to 35% of positive reactions."' },
    ],
  },
}

const COLOR_MAP = {
  brand: { bg: 'bg-brand-50', border: 'border-brand-200', text: 'text-brand-700', badge: 'bg-brand-100 text-brand-800' },
  amber: { bg: 'bg-amber-50', border: 'border-amber-200', text: 'text-amber-700', badge: 'bg-amber-100 text-amber-800' },
  red:   { bg: 'bg-red-50',   border: 'border-red-200',   text: 'text-red-700',   badge: 'bg-red-100 text-red-800'   },
}

/**
 * Build a structured ingredient view from a raw Phase 7 ingredient record.
 */
function fromAnalysisIngredient(ingr, reportCitations, activeReport) {
  if (!ingr) return null

  const name = ingr.name || ingr.originalText || 'Unknown Ingredient'
  const assessment = activeReport?.personalized_assessment || {}
  const personalizationStatus = assessment.personalization_status || (assessment.alignment_status === 'GENERAL' ? 'GENERAL' : 'PERSONALIZED')
  const preferencesConsidered = Array.isArray(assessment.preferences_considered) ? assessment.preferences_considered : []

  // Map linked evidenceIds to full citation objects from the report
  const linkedCitations = Array.isArray(ingr.evidenceIds) && Array.isArray(reportCitations)
    ? reportCitations.filter(c => ingr.evidenceIds.includes(c.evidence_id))
    : []

  const isSupported = ingr.evidenceStatus === 'SUPPORTED'
  const statusColor = isSupported
    ? 'brand'
    : ingr.evidenceStatus === 'CAUTION' || ingr.evidenceStatus === 'FLAG'
    ? 'amber'
    : 'amber'

  const regulatoryStatus = linkedCitations.length > 0
    ? linkedCitations.map(c => ({
        authority: c.authority || c.source_name || 'Reference',
        status:    c.year ? `Cited ${c.year}` : 'Cited Reference',
        detail:    c.section || `Source: ${c.source_name || c.authority}`,
        color:     'brand',
      }))
    : [{
        authority: 'Reference Library',
        status:    isSupported ? 'Supported' : 'Limited Evidence',
        detail:    isSupported
          ? (ingr.explanation || 'Supported by retrieved reference sources.')
          : 'No direct regulatory monograph or study citation was matched in the current reference library. Any formulation notes above are general AI context rather than independently verified evidence.',
        color:     statusColor,
      }]

  const evidence = linkedCitations.map(c => ({
    source: c.authority || c.source_name || 'Reference',
    ref:    [c.section, c.year].filter(Boolean).join(' · ') || c.evidence_id || '',
    quote:  c.quote || c.section || `${c.authority || c.source_name} — cited by PARAKH AI analysis.`,
    url:    c.url || null
  }))

  return {
    name,
    aliases:               ingr.originalText && ingr.originalText.toLowerCase() !== name.toLowerCase() ? [ingr.originalText] : [],
    function:              ingr.role || (isSupported ? 'Evidence-Supported Ingredient' : 'Formulation Ingredient'),
    description:           ingr.explanation || 'Identified on the product label; limited reference details available.',
    benefits:              ingr.benefits || null,
    concerns:              ingr.concerns || null,
    preference_relation:   ingr.preference_relation || null,
    personalizationStatus,
    preferencesConsidered,
    uncertainties:         Array.isArray(ingr.uncertainties) ? ingr.uncertainties : [],
    preferenceFlags:       Array.isArray(ingr.preferenceFlags) ? ingr.preferenceFlags : [],
    evidenceStatus:        ingr.evidenceStatus,
    regulatoryStatus,
    evidence,
    fromReport:            true,
  }
}

/**
 * IngredientDetailPage — Screen S-6
 * Route: /ingredient/:name?reportId=REP-...
 */
function IngredientDetailPage() {
  const { name: rawSlug } = useParams()
  const [searchParams] = useSearchParams()
  const reportId = searchParams.get('reportId')
  const navigate = useNavigate()
  const { selectedIngredient, currentReport } = useAnalysis()

  const [fetchedReport, setFetchedReport] = useState(null)
  const [fetching, setFetching] = useState(false)

  const slug = decodeURIComponent(rawSlug || '').toLowerCase().replace(/[\s_]+/g, '-')

  // Fetch report on refresh if reportId is passed and context has been cleared
  useEffect(() => {
    if (reportId && reportId !== 'demo' && !currentReport) {
      setFetching(true)
      getReport(reportId)
        .then(res => {
          if (res?.data) {
            setFetchedReport(res.data)
          }
        })
        .catch(() => {})
        .finally(() => setFetching(false))
    }
  }, [reportId, currentReport])

  const activeReport = currentReport?.analysis || currentReport || fetchedReport?.analysis || fetchedReport

  /* ─── Resolve ingredient data ─── */
  let ingredient = null
  let fromReport = false

  // 1. Use selectedIngredient if name matches the slug
  if (selectedIngredient) {
    const selName = (selectedIngredient.name || selectedIngredient.originalText || '').toLowerCase().replace(/[\s_]+/g, '-')
    if (selName === slug || slug.includes(selName.substring(0, Math.min(selName.length, 10)))) {
      const reportCitations = activeReport?.evidence_citations || []
      ingredient = fromAnalysisIngredient(selectedIngredient, reportCitations, activeReport)
      fromReport = true
    }
  }

  // 2. Search activeReport's all_ingredients by name slug
  if (!ingredient && activeReport) {
    const allIngr = activeReport?.ingredient_breakdown?.all_ingredients || []
    const matched = allIngr.find(i => {
      const iSlug = (i.name || i.originalText || '').toLowerCase().replace(/[\s_]+/g, '-')
      return iSlug === slug || slug.startsWith(iSlug.substring(0, Math.min(iSlug.length, 12)))
    })
    if (matched) {
      const reportCitations = activeReport?.evidence_citations || []
      ingredient = fromAnalysisIngredient(matched, reportCitations, activeReport)
      fromReport = true
    }
  }

  // 3. Static fallback for known ingredients
  if (!ingredient) {
    const staticKey = slug.replace(/-/g, ' ').trim()
    const staticData = INGREDIENT_DB[slug] || INGREDIENT_DB[staticKey]
    if (staticData) ingredient = { ...staticData, fromReport: false, uncertainties: [], preferenceFlags: [] }
  }

  if (fetching) {
    return (
      <div className="min-h-screen flex flex-col page-glow">
        <Navbar />
        <main className="flex-grow w-full max-w-3xl mx-auto px-4 sm:px-6 py-20 flex flex-col items-center justify-center gap-3">
          <div className="w-10 h-10 border-4 border-brand-200 border-t-brand-600 rounded-full animate-spin" />
          <p className="text-sm text-slate-500">Loading ingredient details…</p>
        </main>
        <Footer />
      </div>
    )
  }

  /* ─── Not found state ─── */
  if (!ingredient) {
    return (
      <div className="min-h-screen flex flex-col page-glow">
        <Navbar />
        <main className="flex-grow w-full max-w-3xl mx-auto px-4 sm:px-6 py-10 flex flex-col items-center justify-center gap-4">
          <div className="text-5xl">🔬</div>
          <h2 className="text-xl font-bold text-slate-800">Ingredient Not Found</h2>
          <p className="text-sm text-slate-500 max-w-xs text-center">
            No data is available for "<span className="font-semibold">{decodeURIComponent(rawSlug || '')}</span>".
            This ingredient may not be in our current knowledge base.
          </p>
          <div className="flex gap-3 mt-2">
            <button onClick={() => navigate(-1)} className="btn-secondary text-sm">← Go Back</button>
            <Link to="/analyze" className="btn-primary text-sm">New Analysis</Link>
          </div>
        </main>
        <Footer />
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col page-glow">
      <Navbar />

      <main className="flex-grow w-full max-w-3xl mx-auto px-4 sm:px-6 py-10">

        {/* Back breadcrumb */}
        <button
          onClick={() => {
            if (reportId) {
              navigate(`/report/${encodeURIComponent(reportId)}`)
            } else {
              navigate(-1)
            }
          }}
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-500 hover:text-brand-800 transition-colors mb-8"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Back to Product Report
        </button>

        {/* ── Page Hero ── */}
        <div className="text-center mb-10 animate-slide-up">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#ECFDF5] border border-emerald-200 text-[#047857] text-xs font-semibold uppercase tracking-widest mb-4">
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
            Ingredient Insight
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight mb-2">
            Understanding an Ingredient
          </h1>
          <p className="text-slate-500 text-sm max-w-sm mx-auto">
            PARAKH explains what this ingredient is and what reliable sources say about it.
          </p>
        </div>

        {/* Source badge */}
        {fromReport && (
          <div className="mb-4 flex justify-center">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-50 border border-brand-200 text-brand-700 text-[11px] font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-brand-500" /> From PARAKH AI Analysis
            </div>
          </div>
        )}

        {/* ── Ingredient Hero ── */}
        <div className="bg-white rounded-3xl border border-brand-900/8 shadow-card p-6 md:p-8 mb-6 animate-slide-up">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="space-y-3 flex-1 min-w-0">
              <span className="inline-block px-3 py-1 rounded-full bg-brand-100 text-brand-800 text-[11px] font-bold uppercase tracking-wider">
                {ingredient.function}
              </span>
              <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight">
                {ingredient.name}
              </h1>
              {ingredient.aliases && ingredient.aliases.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {ingredient.aliases.map(alias => (
                    <span key={alias} className="inline-block px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs font-medium">
                      {alias}
                    </span>
                  ))}
                </div>
              )}
              {/* Evidence status badge */}
              {ingredient.evidenceStatus && (
                <span className={`inline-block px-3 py-0.5 rounded-full text-xs font-bold border ${
                  ingredient.evidenceStatus === 'SUPPORTED'
                    ? 'bg-brand-50 text-brand-700 border-brand-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}>
                  {ingredient.evidenceStatus === 'SUPPORTED' ? '✓ Evidence Supported' : '⚠ Limited Evidence'}
                </span>
              )}
              {/* Preference flags */}
              {ingredient.preferenceFlags && ingredient.preferenceFlags.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {ingredient.preferenceFlags.map(flag => (
                    <span key={flag} className="inline-block px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-bold">
                      ⚠ {flag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ── What Is It? ── */}
        <div className="bg-white rounded-3xl border border-brand-900/8 shadow-card p-6 md:p-8 mb-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="text-lg font-bold text-brand-900 flex items-center gap-2">
              <span className="text-xl">🔬</span> What is it?
            </h2>
            {fromReport && (
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                {ingredient.evidenceStatus === 'SUPPORTED'
                  ? 'Reference-Supported'
                  : 'General AI Formulation Context'}
              </span>
            )}
          </div>
          <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">{ingredient.description}</p>

          {(ingredient.benefits || ingredient.concerns || ingredient.preference_relation || (fromReport && ingredient.personalizationStatus === 'GENERAL')) && (
            <div className="mt-4 space-y-2.5">
              {ingredient.benefits && (
                <div className="p-3.5 rounded-xl bg-brand-50/70 border border-brand-200/80 text-xs text-slate-700 leading-relaxed">
                  <strong className="text-brand-800">Potential Benefits:</strong> {ingredient.benefits}
                </div>
              )}
              {ingredient.concerns && (
                <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                  <strong>Relevant Concerns:</strong> {ingredient.concerns}
                </div>
              )}
              {ingredient.preference_relation ? (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 leading-relaxed">
                  <strong>Personal Relevance:</strong> {ingredient.preference_relation}
                  {ingredient.preferencesConsidered?.length > 0 && (
                    <span className="block text-[11px] text-slate-500 mt-1">
                      Report profile: {ingredient.preferencesConsidered.join(', ')}
                    </span>
                  )}
                </div>
              ) : (fromReport && ingredient.personalizationStatus === 'GENERAL') ? (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
                  <strong>Personal Relevance:</strong> This report was generated as a general assessment (no relevant preferences were set at the time of analysis).
                </div>
              ) : null}
            </div>
          )}

          {ingredient.uncertainties && ingredient.uncertainties.length > 0 && (
            <div className="mt-4 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-xs font-semibold text-slate-600 mb-1">Noted Uncertainties &amp; Limitations</p>
              <ul className="list-disc list-inside space-y-0.5">
                {ingredient.uncertainties.map((u, i) => (
                  <li key={i} className="text-xs text-slate-500 italic">{u}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* ── Regulatory / Evidence Status ── */}
        {ingredient.regulatoryStatus && ingredient.regulatoryStatus.length > 0 && (
          <div className="mb-6">
            <h2 className="text-lg font-bold text-brand-900 mb-4 flex items-center gap-2">
              <span className="text-xl">📋</span> {fromReport ? 'Evidence Status' : 'Regulatory Status'}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {ingredient.regulatoryStatus.map(({ authority, status, detail, color }, idx) => {
                const c = COLOR_MAP[color] || COLOR_MAP.brand
                return (
                  <div key={`${authority}-${idx}`} className={`rounded-2xl border p-5 shadow-subtle ${c.bg} ${c.border}`}>
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-sm font-extrabold text-slate-900">{authority}</span>
                      <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${c.badge}`}>{status}</span>
                    </div>
                    <p className={`text-xs leading-relaxed ${c.text}`}>{detail}</p>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* ── Scientific Evidence / Citations ── */}
        {ingredient.evidence && ingredient.evidence.length > 0 && (
          <div className="bg-white rounded-3xl border border-brand-900/8 shadow-card p-6 md:p-8 mb-6">
            <h2 className="text-lg font-bold text-brand-900 mb-5 flex items-center gap-2">
              <span className="text-xl">📚</span> {fromReport ? 'Supporting Evidence' : 'Scientific Evidence'}
            </h2>
            <div className="space-y-4">
              {ingredient.evidence.map(({ source, ref, quote, url }, idx) => (
                <div key={idx} className="p-5 rounded-2xl bg-slate-50/80 border border-slate-100 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <span className="source-badge">{source}</span>
                      {ref && <span className="text-[10px] text-slate-400 font-medium">{ref}</span>}
                    </div>
                    <blockquote className="text-sm text-slate-700 leading-relaxed italic">{quote}</blockquote>
                  </div>
                  {url && /^https?:\/\//i.test(url) && (
                    <a href={url} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-brand-700 hover:text-brand-900 self-start">
                      View reference link →
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Disclaimer */}
        <p className="disclaimer-banner">
          ⚕️ This information is for educational purposes only — not medical advice. Consult a healthcare professional.
        </p>
      </main>

      <Footer />
    </div>
  )
}

export default IngredientDetailPage
