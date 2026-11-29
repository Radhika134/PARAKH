import { useId } from 'react'

/**
 * ParakhMark — Scalable SVG brand mark faithful to the approved PARAKH logo:
 *   - Scanner-style corner brackets
 *   - Emerald-gradient P monogram with negative-space leaf
 *   - Curved orbital swoosh
 */
export function ParakhMark({ size = 40, variant = 'default', className = '' }) {
  const uid = useId().replace(/:/g, '')
  const pGradId = `parakh-p-${uid}`
  const swooshGradId = `parakh-sw-${uid}`
  const bgGradId = `parakh-bg-${uid}`
  const maskId = `parakh-mask-${uid}`

  if (variant === 'tile') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={bgGradId} x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#065F46" />
            <stop offset="100%" stopColor="#022C22" />
          </linearGradient>
          <linearGradient id={pGradId} x1="20" y1="14" x2="46" y2="50" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#6EE7B7" />
            <stop offset="55%" stopColor="#10B981" />
            <stop offset="100%" stopColor="#ECFDF5" />
          </linearGradient>
          <mask id={maskId}>
            <rect width="64" height="64" fill="white" />
            <path d="M29 44 C29 31 35 23 44 21 C43 30 37 37 29 39 Z" fill="black" />
            <path d="M28.5 42 C31 34 36 28 42 23" stroke="white" strokeWidth="1.3" strokeLinecap="round" />
          </mask>
        </defs>
        <rect width="64" height="64" rx="16" fill={`url(#${bgGradId})`} />
        <path d="M12 20V14C12 12.8954 12.8954 12 14 12H20" stroke="#A7F3D0" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M44 12H50C51.1046 12 52 12.8954 52 14V20" stroke="#A7F3D0" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M52 44V50C52 51.1046 51.1046 52 50 52H44" stroke="#A7F3D0" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M20 52H14C12.8954 52 12 51.1046 12 50V44" stroke="#A7F3D0" strokeWidth="2.6" strokeLinecap="round" />
        <path
          d="M22 48V16H35.5C43.5 16 48.5 20.5 48.5 27.5C48.5 34.5 43.5 39 35.5 39H28.5V48H22Z"
          fill={`url(#${pGradId})`}
          mask={`url(#${maskId})`}
        />
        <path d="M14 39C18 45 36 44 50 32C44 40 24 45 14 39Z" fill="#34D399" />
      </svg>
    )
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={pGradId} x1="36" y1="22" x2="84" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="55%" stopColor="#047857" />
          <stop offset="100%" stopColor="#064E3B" />
        </linearGradient>
        <linearGradient id={swooshGradId} x1="16" y1="74" x2="104" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="55%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
        <mask id={maskId}>
          <rect width="120" height="120" fill="white" />
          {/* Negative-space leaf carved inside P */}
          <path d="M53 86 C52 60 63 42 82 37 C80 56 69 70 53 74 Z" fill="black" />
          {/* Subtle leaf central vein */}
          <path d="M52 81 C57 65 66 52 78 42" stroke="white" strokeWidth="2.4" strokeLinecap="round" />
        </mask>
      </defs>

      {/* Scanner corner brackets */}
      <path
        d="M22 36V25C22 21.6863 24.6863 19 28 19H39"
        className="stroke-[#064E3B] dark:stroke-[#6EE7B7]"
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      <path
        d="M81 19H92C95.3137 19 98 21.6863 98 25V36"
        className="stroke-[#064E3B] dark:stroke-[#6EE7B7]"
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      <path
        d="M98 84V95C98 98.3137 95.3137 101 92 101H81"
        className="stroke-[#064E3B] dark:stroke-[#6EE7B7]"
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      <path
        d="M39 101H28C24.6863 101 22 98.3137 22 95V84"
        className="stroke-[#064E3B] dark:stroke-[#6EE7B7]"
        strokeWidth="4.2"
        strokeLinecap="round"
      />

      {/* Emerald gradient P monogram with negative-space leaf */}
      <path
        d="M41 92V28H65.5C80.5 28 89.5 36.5 89.5 49.5C89.5 62.5 80.5 71 65.5 71H53V92H41Z"
        fill={`url(#${pGradId})`}
        mask={`url(#${maskId})`}
      />

      {/* Curved orbital swoosh */}
      <path
        d="M18 71C19 86 58 88 102 58C92 75 40 90 18 71Z"
        fill={`url(#${swooshGradId})`}
      />
    </svg>
  )
}

/**
 * ParakhLogo — Reusable PARAKH brand lockup.
 * Variants:
 *   - 'navbar' (default): Horizontal mark + PARAKH wordmark + subtitle
 *   - 'compact': Horizontal mark + PARAKH wordmark (for tight footers/cards)
 *   - 'full': Centered vertical lockup with PARAKH wordmark & tagline
 */
export function ParakhLogo({
  size = 38,
  variant = 'navbar',
  subtitle = 'Product Intelligence',
  showTagline = false,
  className = '',
}) {
  if (variant === 'full') {
    return (
      <div className={`inline-flex flex-col items-center text-center select-none ${className}`}>
        <ParakhMark size={size} />
        <span className="mt-2 font-extrabold text-2xl sm:text-3xl tracking-[0.12em] text-brand-900 leading-none">
          PARAKH
        </span>
        <div className="mt-2 flex items-center gap-2.5 text-slate-600 text-xs font-medium italic">
          <span className="w-6 h-[1.5px] bg-gradient-to-r from-transparent to-brand-500" />
          <span>Know what goes into your life.</span>
          <span className="w-6 h-[1.5px] bg-gradient-to-l from-transparent to-brand-500" />
        </div>
      </div>
    )
  }

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <ParakhMark size={size} />
      <div className="flex flex-col leading-none">
        <span className="font-extrabold text-lg tracking-tight text-brand-900 leading-none">
          PARAKH
        </span>
        {variant === 'navbar' && (
          <span className="text-[9px] font-bold tracking-widest text-brand-600 uppercase mt-0.5">
            {showTagline ? 'Know what goes into your life.' : subtitle}
          </span>
        )}
      </div>
    </div>
  )
}

export default ParakhLogo
