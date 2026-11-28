/**
 * ParakhLogo — Original SVG brand mark combining a botanical leaf,
 * verification checkmark, and scan corner frame.
 */
export function ParakhLogo({ size = 36, showTagline = false }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-hidden="true"
      >
        <rect width="40" height="40" rx="10" className="fill-[#047857] dark:fill-[#10B981]" />
        <path d="M9.5 14V11.5C9.5 10.3954 10.3954 9.5 11.5 9.5H14" stroke="#ECFDF5" strokeWidth="2.1" strokeLinecap="round" />
        <path d="M26 9.5H28.5C29.6046 9.5 30.5 10.3954 30.5 11.5V14" stroke="#ECFDF5" strokeWidth="2.1" strokeLinecap="round" />
        <path d="M30.5 26V28.5C30.5 29.6046 29.6046 30.5 28.5 30.5H26" stroke="#ECFDF5" strokeWidth="2.1" strokeLinecap="round" />
        <path d="M14 30.5H11.5C10.3954 30.5 9.5 29.6046 9.5 28.5V26" stroke="#ECFDF5" strokeWidth="2.1" strokeLinecap="round" />
        <path
          d="M14 23C14 17.5 18.5 13.5 25.5 13.5C25.5 20.5 21.5 25.5 16 25.5C15.2 25.5 14.5 25.3 14 25V23Z"
          fill="#ECFDF5"
          fillOpacity="0.18"
          stroke="#ECFDF5"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path d="M16.5 20.5L19 23L24 17.5" stroke="#ECFDF5" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div className="flex flex-col leading-none">
        <span className="font-extrabold text-lg tracking-tight text-slate-900 dark:text-slate-100">
          PARAKH
        </span>
        {showTagline ? (
          <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
            Know what goes into your life.
          </span>
        ) : (
          <span className="text-[9px] font-bold tracking-widest text-[#047857] dark:text-[#34D399] uppercase mt-0.5">
            Product Intelligence
          </span>
        )}
      </div>
    </div>
  )
}

export default ParakhLogo
