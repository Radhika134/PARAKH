import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import Navbar from '../components/common/Navbar'
import Footer from '../components/common/Footer'
import { getHistory, deleteHistoryItem } from '../services/api'

/* ─── Helpers ─────────────────────────────────────────────────── */

const CAT_EMOJI = { food: '🍽️', skincare: '🧴', supplements: '💊' }
function categoryEmoji(cat) { return CAT_EMOJI[(cat || '').toLowerCase()] || '📦' }

function fmtDate(ts) {
  if (!ts) return '—'
  return new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

const CATEGORY_FILTERS = ['All', 'Food', 'Skincare', 'Supplements']

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest First'       },
  { value: 'oldest', label: 'Oldest First'       },
  { value: 'az',     label: 'A → Z'              },
  { value: 'conf',   label: 'Highest Confidence' },
]

/* ─── Skeleton card for loading state ── */
function SkeletonCard() {
  return (
    <div className="bg-white rounded-2xl border border-slate-100 p-5 animate-pulse">
      <div className="flex items-start gap-4">
        <div className="w-14 h-14 rounded-2xl bg-slate-200 shrink-0" />
        <div className="flex-1 space-y-2.5">
          <div className="h-3 bg-slate-200 rounded-full w-20" />
          <div className="h-4 bg-slate-200 rounded-full w-3/4" />
          <div className="h-3 bg-slate-200 rounded-full w-1/2" />
          <div className="flex gap-2 mt-3">
            <div className="h-5 bg-slate-200 rounded-full w-24" />
            <div className="h-5 bg-slate-200 rounded-full w-20" />
          </div>
        </div>
      </div>
    </div>
  )
}

/* ─── Confirm Delete Modal ── */
function ConfirmDeleteBar({ onConfirm, onCancel }) {
  return (
    <div className="flex items-center justify-between gap-3 p-3 mt-2 rounded-xl bg-red-50 border border-red-200">
      <p className="text-xs text-red-700 font-medium">Delete this report permanently?</p>
      <div className="flex gap-2 shrink-0">
        <button onClick={onCancel} className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors">
          Cancel
        </button>
        <button onClick={onConfirm} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-600 text-white hover:bg-red-700 transition-colors">
          Delete
        </button>
      </div>
    </div>
  )
}

/**
 * HistoryPage — Screen S-8
 * Route: /history
 * Loads real analysis history from MongoDB via GET /api/v1/history.
 */
function HistoryPage() {
  const [items,         setItems]         = useState([])
  const [loading,       setLoading]       = useState(true)
  const [error,         setError]         = useState(null)
  const [search,        setSearch]        = useState('')
  const [activeFilter,  setActiveFilter]  = useState('All')
  const [sortBy,        setSortBy]        = useState('newest')
  const [confirmDelete, setConfirmDelete] = useState(null) // report_id being confirmed
  const [deleting,      setDeleting]      = useState(null) // report_id being deleted

  /* ── Load history from backend ── */
  const loadHistory = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await getHistory({
        category: activeFilter === 'All' ? 'all' : activeFilter.toLowerCase(),
        search,
        sortBy,
      })
      setItems(Array.isArray(res?.data) ? res.data : [])
    } catch (err) {
      const msg = err?.response?.data?.message || err.message || 'Failed to load history.'
      setError(msg)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [activeFilter, search, sortBy])

  useEffect(() => { loadHistory() }, [loadHistory])

  /* ── Delete handler ── */
  async function handleDelete(reportId) {
    setDeleting(reportId)
    setConfirmDelete(null)
    try {
      await deleteHistoryItem(reportId)
      setItems(prev => prev.filter(i => i.report_id !== reportId))
    } catch (err) {
      const msg = err?.response?.data?.message || err.message || 'Delete failed. Please try again.'
      setError(msg)
    } finally {
      setDeleting(null)
    }
  }

  /* ── Category count helper ── */
  function catCount(cat) {
    // Note: counts are based on what server already returned; may differ when filtered
    return items.filter(i => (i.category || '').toLowerCase() === cat.toLowerCase()).length
  }

  /* ── Render ── */
  return (
    <div className="min-h-screen flex flex-col page-glow">
      <Navbar />

      <main className="flex-grow w-full max-w-[860px] mx-auto px-4 sm:px-6 py-14 animate-slide-up">

        {/* Page heading */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#ECFDF5] border border-emerald-200 text-[#047857] text-xs font-semibold uppercase tracking-widest mb-5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
            Your Analysis History
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold text-slate-900 tracking-tight mb-3">
            Previously Analyzed
          </h1>
          <p className="text-slate-500 text-base">
            Revisit your previous product insights anytime.
          </p>
        </div>

        {/* ── Toolbar ── */}
        <div className="flex flex-col sm:flex-row items-center gap-3 mb-5">
          {/* Search */}
          <div className="relative flex-1 w-full">
            <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search analyzed products..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#10B981] bg-white"
            />
          </div>
          {/* Category pills */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {CATEGORY_FILTERS.map(cat => (
              <button key={cat} onClick={() => setActiveFilter(cat)}
                className={`px-3.5 py-2 rounded-full text-xs font-semibold transition-all duration-150 ${
                  activeFilter === cat
                    ? 'bg-[#047857] text-white shadow-sm'
                    : 'bg-white border border-[#E2E8F0] text-slate-600 hover:border-[#10B981]'
                }`}>
                {cat}
                {cat !== 'All' && items.length > 0 && (
                  <span className={`ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${activeFilter === cat ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'}`}>
                    {catCount(cat)}
                  </span>
                )}
              </button>
            ))}
          </div>
          {/* Sort */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs text-slate-400 font-medium whitespace-nowrap">Sort by:</span>
            <select value={sortBy} onChange={e => setSortBy(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#10B981] bg-white cursor-pointer">
              {SORT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
        </div>

        {/* Error banner */}
        {error && (
          <div className="mb-6 p-4 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-between gap-3">
            <p className="text-sm text-red-700">{error}</p>
            <button onClick={loadHistory} className="text-xs font-semibold text-red-700 hover:text-red-900 whitespace-nowrap">
              Retry →
            </button>
          </div>
        )}

        {/* ── Loading skeletons ── */}
        {loading && (
          <div className="space-y-4">
            {[1, 2, 3, 4].map(n => <SkeletonCard key={n} />)}
          </div>
        )}

        {/* ── History list ── */}
        {!loading && items.length > 0 && (
          <div className="space-y-4">
            {items.map(item => {
              const isBeingDeleted = deleting === item.report_id
              return (
                <div
                  key={item.report_id || item.history_id}
                  className={`card hover:border-[#10B981] transition-all duration-150 p-5 ${isBeingDeleted ? 'opacity-50' : ''}`}
                >
                  <div className="flex items-center gap-4">
                    {/* Category icon */}
                    <div className="w-14 h-14 rounded-xl bg-[#ECFDF5] border border-emerald-100 flex items-center justify-center text-2xl shrink-0">
                      {item.thumbnail_url
                        ? <img src={item.thumbnail_url} alt="" className="w-full h-full object-cover rounded-xl" />
                        : categoryEmoji(item.category)
                      }
                    </div>

                    <div className="flex-1 min-w-0">
                      {/* Category badge */}
                      <span className="inline-block mb-1.5 px-2.5 py-0.5 rounded-full bg-[#ECFDF5] border border-emerald-200 text-[#047857] text-[10px] font-semibold capitalize">
                        {item.category || 'Unknown'}
                      </span>
                      {/* Product name */}
                      <h3 className="font-bold text-slate-900 text-sm leading-tight truncate">{item.product_name}</h3>
                      {/* Brand + meta */}
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {item.brand && `${item.brand} • `}Analyzed {fmtDate(item.analyzed_at)}
                        {typeof item.confidence_score === 'number' && ` • ${item.confidence_score}% Confidence`}
                      </p>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-col items-end gap-2 shrink-0">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#ECFDF5] border border-emerald-200 text-[#047857] text-[10px] font-bold">
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                          <path d="M4.5 12.75l6 6 9-13.5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        Analysis Complete
                      </div>
                      <div className="flex items-center gap-2">
                        <Link to={`/report/${item.report_id}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:border-[#10B981] hover:text-[#047857] transition-all">
                          View Report
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                            <path d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </Link>
                        <button
                          onClick={() => setConfirmDelete(item.report_id)}
                          disabled={isBeingDeleted}
                          title="Remove from history"
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors disabled:opacity-40"
                        >
                          {isBeingDeleted
                            ? <span className="w-3.5 h-3.5 border-2 border-red-300 border-t-red-500 rounded-full animate-spin" />
                            : (
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                <path d="M6 18L18 6M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                            )
                          }
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Inline delete confirmation */}
                  {confirmDelete === item.report_id && (
                    <ConfirmDeleteBar
                      onConfirm={() => handleDelete(item.report_id)}
                      onCancel={() => setConfirmDelete(null)}
                    />
                  )}
                </div>
              )
            })}
          </div>
        )}

        {/* ── Empty state ── */}
        {!loading && !error && items.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="text-6xl mb-4">🔍</div>
            <h3 className="text-lg font-bold text-slate-800 mb-1">
              {search || activeFilter !== 'All' ? 'No matching results' : 'No history yet'}
            </h3>
            <p className="text-sm text-slate-500 max-w-xs mb-6">
              {search || activeFilter !== 'All'
                ? "Try adjusting your search or filter to find what you're looking for."
                : 'Scan your first product with PARAKH to see your analysis history here.'}
            </p>
            {search || activeFilter !== 'All' ? (
              <button
                onClick={() => { setSearch(''); setActiveFilter('All') }}
                className="btn-ghost text-sm"
              >
                Clear filters
              </button>
            ) : (
              <Link to="/analyze" className="btn-primary text-sm">
                Analyze Your First Product →
              </Link>
            )}
          </div>
        )}

        {/* Count footer */}
        {!loading && items.length > 0 && (
          <p className="text-center text-xs text-slate-400 mt-8">
            Showing {items.length} record{items.length !== 1 ? 's' : ''}
          </p>
        )}
      </main>

      <Footer />
    </div>
  )
}

export default HistoryPage
