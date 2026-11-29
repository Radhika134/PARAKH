import { useState, useEffect, useId } from 'react'

const SESSION_KEY = 'parakh_intro_played'

/**
 * OpeningAnimation — Smooth 3.0-second cinematic PARAKH brand reveal.
 *
 * Timeline:
 *   0.0–0.5s: Scanner corner brackets appear smoothly
 *   0.5–1.1s: Emerald scanning beam reveals the P monogram & negative-space leaf
 *   1.1–1.7s: Orbital swoosh elegantly draws around the logo
 *   1.7–2.2s: PARAKH wordmark and tagline fade in
 *   2.2–2.6s: Hold completed logo with subtle emerald glow
 *   2.6–3.0s: Smoothly fade out to reveal the application
 *
 * Behaviour:
 *   - Plays once per browser tab session (sessionStorage).
 *   - Skips immediately when prefers-reduced-motion: reduce is active.
 *   - Non-blocking overlay: app & auth checks initialize underneath on the requested route.
 */
export default function OpeningAnimation() {
  const uid = useId().replace(/:/g, '')
  const [visible, setVisible] = useState(() => {
    try {
      if (typeof window === 'undefined') return false
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false
      return sessionStorage.getItem(SESSION_KEY) !== '1'
    } catch {
      return false
    }
  })

  useEffect(() => {
    if (!visible) return

    try {
      sessionStorage.setItem(SESSION_KEY, '1')
    } catch {}

    const timer = setTimeout(() => {
      setVisible(false)
    }, 3050)

    return () => clearTimeout(timer)
  }, [visible])

  if (!visible) return null

  return (
    <div
      className="parakh-intro-overlay fixed inset-0 z-[120] page-glow flex flex-col items-center justify-center px-6 select-none"
      role="presentation"
      aria-hidden="true"
    >
      <div className="parakh-intro-stage relative flex flex-col items-center text-center">
        {/* Subtle emerald ambient glow behind completed mark */}
        <div className="parakh-intro-glow absolute -top-6 w-44 h-44 rounded-full bg-brand-500/20 blur-3xl pointer-events-none" />

        {/* Animated SVG Mark (120x120) */}
        <div className="relative w-28 h-28 sm:w-32 sm:h-32">
          <svg
            viewBox="0 0 120 120"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full h-full overflow-visible"
          >
            <defs>
              <linearGradient id={`intro-p-${uid}`} x1="36" y1="22" x2="84" y2="96" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#10B981" />
                <stop offset="55%" stopColor="#047857" />
                <stop offset="100%" stopColor="#064E3B" />
              </linearGradient>
              <linearGradient id={`intro-sw-${uid}`} x1="16" y1="74" x2="104" y2="56" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#10B981" />
                <stop offset="55%" stopColor="#34D399" />
                <stop offset="100%" stopColor="#059669" />
              </linearGradient>
              <mask id={`intro-mask-${uid}`}>
                <rect width="120" height="120" fill="white" />
                <path d="M53 86 C52 60 63 42 82 37 C80 56 69 70 53 74 Z" fill="black" />
                <path d="M52 81 C57 65 66 52 78 42" stroke="white" strokeWidth="2.4" strokeLinecap="round" />
              </mask>
            </defs>

            {/* 1. Scanner Brackets (0.0s - 0.5s) */}
            <g className="parakh-intro-brackets" style={{ transformOrigin: '60px 60px' }}>
              <path d="M22 36V25C22 21.6863 24.6863 19 28 19H39" className="stroke-[#064E3B] dark:stroke-[#6EE7B7]" strokeWidth="4.2" strokeLinecap="round" />
              <path d="M81 19H92C95.3137 19 98 21.6863 98 25V36" className="stroke-[#064E3B] dark:stroke-[#6EE7B7]" strokeWidth="4.2" strokeLinecap="round" />
              <path d="M98 84V95C98 98.3137 95.3137 101 92 101H81" className="stroke-[#064E3B] dark:stroke-[#6EE7B7]" strokeWidth="4.2" strokeLinecap="round" />
              <path d="M39 101H28C24.6863 101 22 98.3137 22 95V84" className="stroke-[#064E3B] dark:stroke-[#6EE7B7]" strokeWidth="4.2" strokeLinecap="round" />
            </g>

            {/* 2. P Monogram & Leaf revealed by scanning beam (0.5s - 1.1s) */}
            <g className="parakh-intro-monogram">
              <path
                d="M41 92V28H65.5C80.5 28 89.5 36.5 89.5 49.5C89.5 62.5 80.5 71 65.5 71H53V92H41Z"
                fill={`url(#intro-p-${uid})`}
                mask={`url(#intro-mask-${uid})`}
              />
            </g>

            {/* 3. Orbital Swoosh draws around logo (1.1s - 1.7s) */}
            <g className="parakh-intro-swoosh">
              <path
                d="M18 71C19 86 58 88 102 58C92 75 40 90 18 71Z"
                fill={`url(#intro-sw-${uid})`}
              />
            </g>
          </svg>

          {/* Emerald scanning beam line (0.5s - 1.1s) */}
          <div className="parakh-intro-beam absolute left-3 right-3 h-0.5 rounded-full bg-gradient-to-r from-transparent via-brand-500 to-transparent shadow-[0_0_12px_rgba(16,185,129,0.9)] pointer-events-none" />
        </div>

        {/* 4. Wordmark & Tagline (1.7s - 2.2s) */}
        <div className="parakh-intro-wordmark mt-3">
          <span className="block font-extrabold text-3xl sm:text-4xl tracking-[0.14em] text-brand-900 leading-none">
            PARAKH
          </span>
        </div>

        <div className="parakh-intro-tagline mt-2.5 flex items-center gap-3 text-slate-600 text-xs sm:text-sm font-medium italic">
          <span className="w-7 sm:w-9 h-[1.5px] bg-gradient-to-r from-transparent to-brand-500" />
          <span>Know what goes into your life.</span>
          <span className="w-7 sm:w-9 h-[1.5px] bg-gradient-to-l from-transparent to-brand-500" />
        </div>
      </div>

      {/* Accessible Skip control */}
      <button
        type="button"
        onClick={() => setVisible(false)}
        className="fixed bottom-6 right-6 text-xs font-semibold text-slate-400 hover:text-slate-700 px-3 py-1.5 rounded-full transition-colors"
      >
        Skip
      </button>
    </div>
  )
}
