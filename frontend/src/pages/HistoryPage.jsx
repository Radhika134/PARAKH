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

      <main className="flex-grow w-full max-w-[1200px] mx-auto px-4 sm:px-6 py-8">

        {/* Page heading */}
        <div className="mb-6">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
            Analysis History
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            All products you've saved with PARAKH — search, filter, and revisit any report.
          </p>
        </div>

        {/* ── Toolbar ── */}
        <div className="flex flex-col sm:flex-row gap-3 mb-5">
          {/* Search */}
          <div className="relative flex-1">
            <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search product or brand…"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#334155] text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#10B981] bg-white dark:bg-[#111827]"
            />
          </div>
          {/* Sort */}
          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value)}
            className="px-4 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#334155] text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#10B981] bg-white dark:bg-[#111827] cursor-pointer"
          >
            {SORT_OPTIONS.map(o => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>

        {/* ── Category filter pills ── */}
        <div className="flex flex-wrap gap-2 mb-6">
          {CATEGORY_FILTERS.map(cat => (
            <button
              key={cat}
              onClick={() => setActiveFilter(cat)}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all duration-150 ${
                activeFilter === cat
                  ? 'bg-[#047857] dark:bg-[#10B981] text-white dark:text-[#022C22] shadow-sm'
                  : 'bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#334155] text-slate-600 dark:text-slate-300 hover:border-[#10B981]'
              }`}
            >
              {cat}
              {cat !== 'All' && items.length > 0 && (
                <span className={`ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  activeFilter === cat ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                }`}>
                  {catCount(cat)}
                </span>
              )}
            </button>
          ))}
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
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {[1, 2, 3, 4].map(n => <SkeletonCard key={n} />)}
          </div>
        )}

        {/* ── History grid ── */}
        {!loading && items.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {items.map(item => {
              const isBeingDeleted = deleting === item.report_id
              return (
                <div
                  key={item.report_id || item.history_id}
                  className={`card hover:border-[#10B981] transition-all duration-150 p-5 group ${isBeingDeleted ? 'opacity-50' : ''}`}
                >
                  <div className="flex items-start gap-4">
                    {/* Category emoji thumbnail */}
                    <div className="w-14 h-14 rounded-xl bg-[#ECFDF5] dark:bg-[#1E293B] border border-emerald-200 dark:border-[#334155] flex items-center justify-center text-3xl shrink-0">
                      {item.thumbnail_url
                        ? <img src={item.thumbnail_url} alt="" className="w-full h-full object-cover rounded-xl" />
                        : categoryEmoji(item.category)
                      }
                    </div>

                    <div className="flex-1 min-w-0">
                      {/* Category badge + date */}
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="badge-safe text-[10px] capitalize">
                          {item.category || 'unknown'}
                        </span>
                        <span className="text-[10px] text-slate-400 font-medium shrink-0">
                          {fmtDate(item.analyzed_at)}
                        </span>
                      </div>

                      {/* Product name & brand */}
                      <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm leading-tight truncate">
                        {item.product_name}
                      </h3>
                      {item.brand && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{item.brand}</p>
                      )}

                      {/* Bottom row */}
                      <div className="flex items-center justify-between mt-3 gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          {/* Quality score */}
                          {typeof item.confidence_score === 'number' && (
                            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-50 border border-brand-200 text-brand-800 text-[10px] font-bold">
                              <span className="w-1.5 h-1.5 rounded-full bg-brand-500" />
                              {item.confidence_score}% completeness
                            </div>
                          )}
                          {/* Flagged count */}
                          {item.flagged_ingredients_count > 0 && (
                            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-bold">
                              ⚠ {item.flagged_ingredients_count} flag{item.flagged_ingredients_count > 1 ? 's' : ''}
                            </div>
                          )}
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-2 shrink-0">
                          <Link
                            to={`/report/${item.report_id}`}
                            className="text-xs font-semibold text-brand-700 hover:text-brand-900 transition-colors"
                          >
                            View Report →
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
