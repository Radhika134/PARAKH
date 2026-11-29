import { useState, useEffect, useCallback } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { useToast } from '../context/ToastContext'
import { getAdminOverview, getAdminUsers, getAdminReports } from '../services/api'

function fmtDate(ts) {
  if (!ts) return '—'
  try {
    return new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  } catch {
    return '—'
  }
}

const CATEGORY_LABELS = {
  skincare: 'Skincare',
  food: 'Food',
  supplements: 'Supplements',
  unknown: 'General',
}

const NAV_ITEMS = [
  {
    id: 'overview',
    label: 'Overview',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" />
      </svg>
    ),
  },
  {
    id: 'users',
    label: 'Users',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" />
      </svg>
    ),
  },
  {
    id: 'reports',
    label: 'Reports',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
      </svg>
    ),
  },
]

function AdminDashboardPage() {
  const navigate = useNavigate()
  const { user, authLoading, logout } = useAuth()
  const { dark, toggleTheme } = useTheme() || { dark: false, toggleTheme: () => {} }
  const { showToast } = useToast()

  const [activeSection, setActiveSection] = useState('overview')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  // Overview state
  const [overview, setOverview] = useState(null)
  const [overviewLoading, setOverviewLoading] = useState(true)
  const [overviewError, setOverviewError] = useState('')

  // Users state
  const [usersData, setUsersData] = useState([])
  const [usersPagination, setUsersPagination] = useState({ page: 1, totalPages: 1, total: 0 })
  const [userSearch, setUserSearch] = useState('')
  const [usersLoading, setUsersLoading] = useState(false)
  const [usersError, setUsersError] = useState('')

  // Reports state
  const [reportsData, setReportsData] = useState([])
  const [reportsPagination, setReportsPagination] = useState({ page: 1, totalPages: 1, total: 0 })
  const [reportSearch, setReportSearch] = useState('')
  const [reportCategory, setReportCategory] = useState('all')
  const [reportsLoading, setReportsLoading] = useState(false)
  const [reportsError, setReportsError] = useState('')

  const isAdmin = Boolean(user && user.role === 'ADMIN')

  const loadOverview = useCallback(async () => {
    if (!isAdmin) return
    setOverviewLoading(true)
    setOverviewError('')
    try {
      const res = await getAdminOverview()
      setOverview(res?.data || null)
    } catch (err) {
      setOverviewError(err?.response?.data?.message || 'Failed to load admin overview.')
    } finally {
      setOverviewLoading(false)
    }
  }, [isAdmin])

  const loadUsers = useCallback(async (page = 1) => {
    if (!isAdmin) return
    setUsersLoading(true)
    setUsersError('')
    try {
      const res = await getAdminUsers({ search: userSearch, page, limit: 10 })
      setUsersData(Array.isArray(res?.data) ? res.data : [])
      setUsersPagination(res?.pagination || { page: 1, totalPages: 1, total: 0 })
    } catch (err) {
      setUsersError(err?.response?.data?.message || 'Failed to load registered users.')
    } finally {
      setUsersLoading(false)
    }
  }, [isAdmin, userSearch])

  const loadReports = useCallback(async (page = 1) => {
    if (!isAdmin) return
    setReportsLoading(true)
    setReportsError('')
    try {
      const res = await getAdminReports({ search: reportSearch, category: reportCategory, page, limit: 10 })
      setReportsData(Array.isArray(res?.data) ? res.data : [])
      setReportsPagination(res?.pagination || { page: 1, totalPages: 1, total: 0 })
    } catch (err) {
      setReportsError(err?.response?.data?.message || 'Failed to load report metadata.')
    } finally {
      setReportsLoading(false)
    }
  }, [isAdmin, reportSearch, reportCategory])

  useEffect(() => {
    if (isAdmin && activeSection === 'overview') loadOverview()
  }, [isAdmin, activeSection, loadOverview])

  useEffect(() => {
    if (isAdmin && activeSection === 'users') loadUsers(1)
  }, [isAdmin, activeSection, loadUsers])

  useEffect(() => {
    if (isAdmin && activeSection === 'reports') loadReports(1)
  }, [isAdmin, activeSection, loadReports])

  async function handleLogout() {
    await logout()
    showToast('Signed out successfully.', 'info')
    navigate('/')
  }

  // 1. Auth loading state
  if (authLoading) {
    return (
      <div className="min-h-screen page-glow flex flex-col items-center justify-center gap-4 px-4">
        <div className="w-10 h-10 rounded-full border-4 border-brand-100 border-t-brand-700 animate-spin" />
        <p className="text-sm font-medium text-slate-500">Verifying administrator access…</p>
      </div>
    )
  }

  // 2. Unauthenticated guard
  if (!user) {
    return (
      <div className="min-h-screen page-glow flex items-center justify-center px-4">
        <div className="w-full max-w-md bg-white rounded-3xl border border-brand-900/10 shadow-card p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-brand-50 border border-brand-200 flex items-center justify-center text-brand-900 font-extrabold text-xl mx-auto">
            P
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">Administrator Sign In Required</h1>
          <p className="text-sm text-slate-500">
            Please sign in with an authorized PARAKH administrator account to access this console.
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <Link to="/" className="btn-secondary text-xs py-2.5 flex-1">
              Back to PARAKH
            </Link>
            <Link to="/signin" state={{ from: '/admin' }} className="btn-primary text-xs py-2.5 flex-1">
              Sign In
            </Link>
          </div>
        </div>
      </div>
    )
  }

  // 3. Non-admin guard
  if (!isAdmin) {
    return (
      <div className="min-h-screen page-glow flex items-center justify-center px-4">
        <div className="w-full max-w-md bg-white rounded-3xl border border-red-200 shadow-card p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center text-red-600 mx-auto">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
            </svg>
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">Access Restricted</h1>
          <p className="text-sm text-slate-500">
            Your account (<span className="font-semibold text-slate-700">{user.email}</span>) does not have administrator privileges.
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <Link to="/" className="btn-primary text-xs py-2.5 flex-1">
              ← Back to PARAKH
            </Link>
            <button onClick={handleLogout} className="btn-secondary text-xs py-2.5 flex-1">
              Sign Out
            </button>
          </div>
        </div>
      </div>
    )
  }

  const maxTrendCount = Math.max(1, ...(overview?.registrationTrends || []).map(d => d.count))
  const totalCatCount = Math.max(1, (overview?.categoryBreakdown || []).reduce((s, c) => s + c.count, 0))
  const topCategoryObj = [...(overview?.categoryBreakdown || [])].sort((a, b) => b.count - a.count)[0]
  const topCategoryLabel = topCategoryObj && topCategoryObj.count > 0
    ? (CATEGORY_LABELS[topCategoryObj.category] || topCategoryObj.category)
    : '—'

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Brand */}
      <div className="px-5 py-5 border-b border-brand-900/10 flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-brand-900 flex items-center justify-center text-white font-bold text-base shadow-sm">
          P
        </div>
        <div className="flex flex-col min-w-0">
          <span className="font-extrabold text-base tracking-tight text-brand-900 leading-none">PARAKH</span>
          <span className="text-[9px] font-bold tracking-widest text-brand-600 uppercase mt-0.5">Admin Console</span>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-3.5 space-y-1">
        {NAV_ITEMS.map(item => {
          const active = activeSection === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => { setActiveSection(item.id); setMobileMenuOpen(false) }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
                active
                  ? 'bg-brand-900 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-brand-50 hover:text-brand-900'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          )
        })}
      </nav>

      {/* Footer Actions */}
      <div className="p-3.5 border-t border-brand-900/10 space-y-1.5">
        <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 mb-2">
          <p className="text-[11px] font-bold text-slate-900 truncate">{user.name || 'Administrator'}</p>
          <p className="text-[10px] text-slate-500 truncate">{user.email}</p>
        </div>

        <Link
          to="/"
          className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-brand-50 hover:text-brand-900 transition-colors"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
          </svg>
          Back to PARAKH
        </Link>

        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" />
          </svg>
          Logout
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen page-glow flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-brand-900/10 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-[80vw] bg-white h-full border-r border-brand-900/10 z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 bg-white/85 backdrop-blur-md border-b border-brand-900/10 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden w-9 h-9 rounded-xl border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-brand-50"
              aria-label="Open admin menu"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <div>
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 capitalize leading-tight">
                {activeSection}
              </h1>
              <p className="text-[11px] text-slate-500 hidden sm:block">
                Read-only operational overview of PARAKH platform activity
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-50 border border-brand-200 text-brand-800 text-[11px] font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-brand-500" />
              Read-Only Admin
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="w-9 h-9 rounded-full border border-slate-200 bg-white/80 hover:bg-brand-50 text-slate-600 flex items-center justify-center transition-colors"
            >
              {dark ? (
                <svg className="w-4 h-4 text-amber-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-4.773-4.227l-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z" />
                </svg>
              ) : (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z" />
                </svg>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">

          {/* ══════════════ SECTION: OVERVIEW ══════════════ */}
          {activeSection === 'overview' && (
            <>
              {overviewError && (
                <div className="p-4 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-between gap-3">
                  <p className="text-xs sm:text-sm text-red-700 font-medium">{overviewError}</p>
                  <button onClick={loadOverview} className="text-xs font-bold text-red-700 hover:underline shrink-0">
                    Retry →
                  </button>
                </div>
              )}

              {overviewLoading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  {[1, 2, 3, 4].map(n => (
                    <div key={n} className="bg-white rounded-2xl border border-brand-100 p-5 h-28 animate-pulse" />
                  ))}
                </div>
              ) : overview && (
                <>
                  {/* Stat Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <div className="bg-white rounded-2xl border border-brand-900/10 shadow-card p-5">
                      <p className="text-xs font-semibold text-slate-500">Registered Users</p>
                      <p className="text-3xl font-extrabold text-slate-900 mt-1.5">{overview.totalUsers}</p>
                      <p className="text-[11px] text-brand-700 font-semibold mt-1">+{overview.recentSignups14d} in last 14 days</p>
                    </div>
                    <div className="bg-white rounded-2xl border border-brand-900/10 shadow-card p-5">
                      <p className="text-xs font-semibold text-slate-500">Saved Reports</p>
                      <p className="text-3xl font-extrabold text-slate-900 mt-1.5">{overview.totalReports}</p>
                      <p className="text-[11px] text-slate-500 mt-1">Across all product categories</p>
                    </div>
                    <div className="bg-white rounded-2xl border border-brand-900/10 shadow-card p-5">
                      <p className="text-xs font-semibold text-slate-500">Top Category</p>
                      <p className="text-2xl font-extrabold text-brand-900 mt-2">{topCategoryLabel}</p>
                      <p className="text-[11px] text-slate-500 mt-1">
                        {topCategoryObj?.count || 0} saved report{topCategoryObj?.count === 1 ? '' : 's'}
                      </p>
                    </div>
                    <div className="bg-white rounded-2xl border border-brand-900/10 shadow-card p-5">
                      <p className="text-xs font-semibold text-slate-500">Recent Signups (14d)</p>
                      <p className="text-3xl font-extrabold text-slate-900 mt-1.5">{overview.recentSignups14d}</p>
                      <p className="text-[11px] text-slate-500 mt-1">New registered accounts</p>
                    </div>
                  </div>

                  {/* Charts Grid */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* 14-Day Registration Trend Bar Chart */}
                    <div className="lg:col-span-7 bg-white rounded-3xl border border-brand-900/10 shadow-card p-6 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h2 className="text-sm sm:text-base font-bold text-slate-900">Registration Trends (14 Days)</h2>
                          <p className="text-xs text-slate-500">Daily new account registrations from MongoDB</p>
                        </div>
                        <span className="badge-safe text-[11px]">Live Data</span>
                      </div>

                      <div className="h-44 flex items-end gap-1.5 pt-4 border-b border-slate-100 pb-2">
                        {overview.registrationTrends.map(day => {
                          const heightPct = day.count === 0 ? 4 : Math.max(12, Math.round((day.count / maxTrendCount) * 100))
                          return (
                            <div key={day.date} className="flex-1 flex flex-col items-center justify-end h-full group relative">
                              <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-5 px-1.5 py-0.5 rounded bg-brand-900 text-white text-[10px] font-bold whitespace-nowrap pointer-events-none">
                                {day.label}: {day.count}
                              </div>
                              <div
                                style={{ height: `${heightPct}%` }}
                                className={`w-full max-w-[22px] rounded-t-md transition-all ${
                                  day.count > 0 ? 'bg-brand-500 group-hover:bg-brand-700' : 'bg-slate-100'
                                }`}
                              />
                            </div>
                          )
                        })}
                      </div>
                      <div className="flex justify-between text-[10px] text-slate-400 font-medium">
                        <span>{overview.registrationTrends[0]?.label}</span>
                        <span>{overview.registrationTrends[6]?.label}</span>
                        <span>{overview.registrationTrends[13]?.label}</span>
                      </div>
                    </div>

                    {/* Product Category Breakdown */}
                    <div className="lg:col-span-5 bg-white rounded-3xl border border-brand-900/10 shadow-card p-6 space-y-4">
                      <div>
                        <h2 className="text-sm sm:text-base font-bold text-slate-900">Reports by Category</h2>
                        <p className="text-xs text-slate-500">Distribution of saved product reports</p>
                      </div>

                      <div className="space-y-3.5 pt-1">
                        {overview.categoryBreakdown.map(item => {
                          const pct = overview.totalReports > 0 ? Math.round((item.count / totalCatCount) * 100) : 0
                          return (
                            <div key={item.category} className="space-y-1.5">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-slate-800">{CATEGORY_LABELS[item.category] || item.category}</span>
                                <span className="text-slate-500 font-medium">{item.count} ({pct}%)</span>
                              </div>
                              <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                                <div
                                  style={{ width: `${pct}%` }}
                                  className="h-full rounded-full bg-brand-500 transition-all duration-300"
                                />
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Recent Registrations */}
                  <div className="bg-white rounded-3xl border border-brand-900/10 shadow-card p-6 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm sm:text-base font-bold text-slate-900">Recent Registrations</h2>
                        <p className="text-xs text-slate-500">Latest 5 accounts created on PARAKH</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveSection('users')}
                        className="text-xs font-bold text-brand-700 hover:underline"
                      >
                        View all users →
                      </button>
                    </div>

                    {overview.recentUsers.length === 0 ? (
                      <p className="text-xs text-slate-500 py-4 text-center">No registered users yet.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-100 text-slate-500 uppercase tracking-wider text-[10px]">
                              <th className="py-2.5 pr-4 font-bold">Name</th>
                              <th className="py-2.5 pr-4 font-bold">Email</th>
                              <th className="py-2.5 pr-4 font-bold">Role</th>
                              <th className="py-2.5 font-bold">Joined</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {overview.recentUsers.map(u => (
                              <tr key={u.user_id}>
                                <td className="py-3 pr-4 font-semibold text-slate-900">{u.name}</td>
                                <td className="py-3 pr-4 text-slate-600">{u.email}</td>
                                <td className="py-3 pr-4">
                                  <span className={u.role === 'ADMIN' ? 'badge-safe text-[10px]' : 'px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-semibold'}>
                                    {u.role}
                                  </span>
                                </td>
                                <td className="py-3 text-slate-500">{fmtDate(u.created_at)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              )}
            </>
          )}

          {/* ══════════════ SECTION: USERS ══════════════ */}
          {activeSection === 'users' && (
            <div className="bg-white rounded-3xl border border-brand-900/10 shadow-card p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Registered Users ({usersPagination.total})</h2>
                  <p className="text-xs text-slate-500">Read-only directory with saved report counts</p>
                </div>
                <div className="relative w-full sm:w-72">
                  <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <input
                    type="text"
                    value={userSearch}
                    onChange={e => setUserSearch(e.target.value)}
                    placeholder="Search name or email…"
                    className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50/70 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/25 focus:border-brand-600"
                  />
                </div>
              </div>

              {usersError && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-center justify-between text-xs text-red-700">
                  <span>{usersError}</span>
                  <button onClick={() => loadUsers(usersPagination.page)} className="font-bold hover:underline">Retry</button>
                </div>
              )}

              {usersLoading ? (
                <div className="space-y-2.5">
                  {[1, 2, 3, 4].map(n => <div key={n} className="h-12 rounded-xl bg-slate-100 animate-pulse" />)}
                </div>
              ) : usersData.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-10">No matching users found.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px]">
                        <th className="py-3 pr-4 font-bold">Name</th>
                        <th className="py-3 pr-4 font-bold">Email</th>
                        <th className="py-3 pr-4 font-bold">Role</th>
                        <th className="py-3 pr-4 font-bold">Joined</th>
                        <th className="py-3 font-bold text-right">Saved Reports</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {usersData.map(u => (
                        <tr key={u.user_id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 pr-4 font-semibold text-slate-900">{u.name}</td>
                          <td className="py-3.5 pr-4 text-slate-600">{u.email}</td>
                          <td className="py-3.5 pr-4">
                            <span className={u.role === 'ADMIN' ? 'badge-safe text-[10px]' : 'px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-semibold'}>
                              {u.role}
                            </span>
                          </td>
                          <td className="py-3.5 pr-4 text-slate-500">{fmtDate(u.created_at)}</td>
                          <td className="py-3.5 text-right font-bold text-brand-800">{u.report_count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {usersPagination.totalPages > 1 && (
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                  <span className="text-slate-500">
                    Page {usersPagination.page} of {usersPagination.totalPages}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={usersPagination.page <= 1}
                      onClick={() => loadUsers(usersPagination.page - 1)}
                      className="btn-secondary text-xs py-1.5 px-3 disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={usersPagination.page >= usersPagination.totalPages}
                      onClick={() => loadUsers(usersPagination.page + 1)}
                      className="btn-secondary text-xs py-1.5 px-3 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ══════════════ SECTION: REPORTS ══════════════ */}
          {activeSection === 'reports' && (
            <div className="bg-white rounded-3xl border border-brand-900/10 shadow-card p-6 space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Saved Reports ({reportsPagination.total})</h2>
                  <p className="text-xs text-slate-500">Non-sensitive product summary metadata only</p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative sm:w-60">
                    <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <input
                      type="text"
                      value={reportSearch}
                      onChange={e => setReportSearch(e.target.value)}
                      placeholder="Search product or brand…"
                      className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50/70 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/25 focus:border-brand-600"
                    />
                  </div>
                  <select
                    value={reportCategory}
                    onChange={e => setReportCategory(e.target.value)}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500/25"
                  >
                    <option value="all">All Categories</option>
                    <option value="skincare">Skincare</option>
                    <option value="food">Food</option>
                    <option value="supplements">Supplements</option>
                    <option value="unknown">General / Unknown</option>
                  </select>
                </div>
              </div>

              {reportsError && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-center justify-between text-xs text-red-700">
                  <span>{reportsError}</span>
                  <button onClick={() => loadReports(reportsPagination.page)} className="font-bold hover:underline">Retry</button>
                </div>
              )}

              {reportsLoading ? (
                <div className="space-y-2.5">
                  {[1, 2, 3, 4].map(n => <div key={n} className="h-12 rounded-xl bg-slate-100 animate-pulse" />)}
                </div>
              ) : reportsData.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-10">No matching reports found.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px]">
                        <th className="py-3 pr-4 font-bold">Product Name</th>
                        <th className="py-3 pr-4 font-bold">Brand</th>
                        <th className="py-3 pr-4 font-bold">Category</th>
                        <th className="py-3 pr-4 font-bold text-right">Ingredients</th>
                        <th className="py-3 font-bold text-right">Created</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reportsData.map(r => (
                        <tr key={r.report_id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 pr-4 font-semibold text-slate-900">{r.product_name}</td>
                          <td className="py-3.5 pr-4 text-slate-600">{r.brand || '—'}</td>
                          <td className="py-3.5 pr-4">
                            <span className="badge-safe text-[10px] capitalize">
                              {CATEGORY_LABELS[r.category] || r.category}
                            </span>
                          </td>
                          <td className="py-3.5 pr-4 text-right font-medium text-slate-700">{r.total_ingredients}</td>
                          <td className="py-3.5 text-right text-slate-500">{fmtDate(r.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {reportsPagination.totalPages > 1 && (
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                  <span className="text-slate-500">
                    Page {reportsPagination.page} of {reportsPagination.totalPages}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={reportsPagination.page <= 1}
                      onClick={() => loadReports(reportsPagination.page - 1)}
                      className="btn-secondary text-xs py-1.5 px-3 disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={reportsPagination.page >= reportsPagination.totalPages}
                      onClick={() => loadReports(reportsPagination.page + 1)}
                      className="btn-secondary text-xs py-1.5 px-3 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

        </main>
      </div>
    </div>
  )
}

export default AdminDashboardPage
