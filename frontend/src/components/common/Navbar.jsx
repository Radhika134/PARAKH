import { useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useTheme } from '../../context/ThemeContext'

/**
 * Navbar — sticky header shared across all PARAKH pages.
 */
function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const { showToast } = useToast()
  const { dark, toggleTheme } = useTheme() || { dark: false, toggleTheme: () => {} }

  async function handleLogout() {
    await logout()
    setMobileOpen(false)
    showToast('Signed out successfully.', 'info')
    navigate('/')
  }

  const navLinkClass = ({ isActive }) =>
    isActive
      ? 'flex items-center gap-1.5 text-brand-900 font-semibold text-sm'
      : 'flex items-center gap-1.5 text-slate-600 hover:text-brand-900 font-medium text-sm transition-colors'

  return (
    <header className="sticky top-0 z-50 w-full bg-white/85 backdrop-blur-md border-b border-brand-900/6">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-18 flex items-center justify-between py-4">

        {/* ── Brand Logo ── */}
        <Link to="/" className="flex items-center gap-3 group" onClick={() => setMobileOpen(false)}>
          <div className="w-10 h-10 rounded-xl bg-brand-900 flex items-center justify-center text-white font-bold text-lg shadow-sm group-hover:scale-105 transition-transform duration-200">
            P
          </div>
          <div className="flex flex-col">
            <span className="font-extrabold text-lg tracking-tight text-brand-900 leading-none">PARAKH</span>
            <span className="text-[9px] font-bold tracking-widest text-brand-600 uppercase mt-0.5">Product Intelligence</span>
          </div>
        </Link>

        {/* ── Desktop Nav Links ── */}
        <nav className="hidden md:flex items-center gap-8">
          <NavLink to="/" end className={navLinkClass}>
            {({ isActive }) => (
              <>
                {isActive && <span className="w-1.5 h-1.5 rounded-full bg-brand-500" />}
                Home
              </>
            )}
          </NavLink>
          <NavLink to="/analyze" className={navLinkClass}>
            {({ isActive }) => (
              <>
                {isActive && <span className="w-1.5 h-1.5 rounded-full bg-brand-500" />}
                Analyze Product
              </>
            )}
          </NavLink>
          <NavLink to="/history" className={navLinkClass}>
            {({ isActive }) => (
              <>
                {isActive && <span className="w-1.5 h-1.5 rounded-full bg-brand-500" />}
                History
              </>
            )}
          </NavLink>
          <NavLink to="/personalize" className={navLinkClass}>
            {({ isActive }) => (
              <>
                {isActive && <span className="w-1.5 h-1.5 rounded-full bg-brand-500" />}
                Personalize
              </>
            )}
          </NavLink>
        </nav>

        {/* ── Desktop Auth + Theme Toggle + Mobile Hamburger ── */}
        <div className="flex items-center gap-2.5">
          {/* Compact Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="w-9 h-9 rounded-full border border-slate-200 bg-white/80 hover:bg-brand-50 text-slate-600 hover:text-brand-900 flex items-center justify-center transition-colors shrink-0"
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

          {user ? (
            <div className="hidden md:flex items-center gap-2.5">
              {user.role === 'ADMIN' && (
                <Link
                  to="/admin"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-brand-900 text-white text-xs font-bold hover:bg-brand-800 transition-colors shadow-sm"
                >
                  Admin
                </Link>
              )}
              <Link
                to="/personalize"
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-brand-50 border border-brand-200 text-brand-900 text-xs font-bold hover:bg-brand-100 transition-colors"
                title={user.email}
              >
                <span className="w-5 h-5 rounded-full bg-brand-800 text-white flex items-center justify-center text-[10px] font-extrabold uppercase">
                  {(user.name || user.email || 'U')[0]}
                </span>
                <span className="max-w-[110px] truncate">{user.name || 'Profile'}</span>
              </Link>
              <button
                onClick={handleLogout}
                className="text-xs font-semibold text-slate-600 hover:text-red-600 px-2.5 py-1.5 rounded-lg hover:bg-red-50 transition-colors"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <div className="hidden md:flex items-center gap-2">
              <Link
                to="/signin"
                className="text-xs font-semibold text-slate-700 hover:text-brand-900 px-3.5 py-2 rounded-full hover:bg-brand-50 transition-colors"
              >
                Sign In
              </Link>
              <Link
                to="/signup"
                className="inline-flex items-center gap-1.5 bg-brand-900 hover:bg-brand-800 text-white px-4 py-2 rounded-full font-semibold text-xs shadow-sm transition-all duration-200"
              >
                Sign Up
              </Link>
            </div>
          )}

          {/* Mobile Hamburger */}
          <button
            className="md:hidden w-10 h-10 flex items-center justify-center rounded-xl hover:bg-brand-50 text-slate-700 transition-colors"
            onClick={() => setMobileOpen(open => !open)}
            aria-label="Toggle menu"
          >
            {mobileOpen ? (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path d="M6 18L18 6M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            ) : (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path d="M4 6h16M4 12h16M4 18h16" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* ── Mobile Drawer ── */}
      {mobileOpen && (
        <div className="md:hidden border-t border-brand-100 bg-white px-4 py-4 space-y-1 animate-fade-in">
          {[
            { to: '/', label: 'Home', end: true },
            { to: '/analyze', label: 'Analyze Product' },
            { to: '/history', label: 'History' },
            { to: '/personalize', label: 'Personalize' },
          ].map(({ to, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-brand-50 text-brand-900 font-semibold'
                    : 'text-slate-700 hover:bg-slate-50'
                }`
              }
            >
              {label}
            </NavLink>
          ))}
          <div className="pt-2 space-y-2 border-t border-slate-100 mt-2">
            {user ? (
              <div className="flex items-center justify-between px-3 py-2 bg-brand-50 rounded-xl gap-2">
                <span className="text-xs font-bold text-brand-900 truncate">{user.name || user.email}</span>
                <div className="flex items-center gap-3 shrink-0">
                  {user.role === 'ADMIN' && (
                    <Link to="/admin" onClick={() => setMobileOpen(false)} className="text-xs font-bold text-brand-800 hover:underline">
                      Admin
                    </Link>
                  )}
                  <button onClick={handleLogout} className="text-xs font-semibold text-red-600 hover:underline">
                    Sign Out
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link to="/signin" onClick={() => setMobileOpen(false)} className="btn-secondary text-xs py-2.5 text-center">
                  Sign In
                </Link>
                <Link to="/signup" onClick={() => setMobileOpen(false)} className="btn-primary text-xs py-2.5 text-center">
                  Sign Up
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  )
}

export default Navbar
