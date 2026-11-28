import { createContext, useContext, useState, useCallback } from 'react'

const ToastContext = createContext(null)

let nextId = 1

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismissToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id))
  }, [])

  const showToast = useCallback((message, type = 'info', duration = 3500) => {
    if (!message) return
    const id = nextId++
    setToasts(prev => [...prev.slice(-3), { id, message, type }])
    if (duration > 0) {
      setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== id))
      }, duration)
    }
    return id
  }, [])

  const variantCfg = {
    success: 'bg-[#ECFDF5] dark:bg-emerald-950/95 border-emerald-300 dark:border-emerald-700 text-[#047857] dark:text-[#34D399]',
    error:   'bg-red-50 dark:bg-red-950/95 border-red-300 dark:border-red-800 text-red-800 dark:text-red-200',
    warning: 'bg-amber-50 dark:bg-amber-950/95 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200',
    info:    'bg-white dark:bg-[#1E293B] border-[#E2E8F0] dark:border-[#334155] text-slate-800 dark:text-slate-100',
  }

  const iconCfg = {
    success: '✓',
    error:   '✕',
    warning: '⚠',
    info:    'ℹ',
  }

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="no-print fixed bottom-4 right-4 z-[100] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] sm:w-auto pointer-events-none"
      >
        {toasts.map(t => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-xl border shadow-lg text-xs font-semibold transition-all duration-200 animate-fade-in ${variantCfg[t.type] || variantCfg.info}`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="shrink-0 font-bold">{iconCfg[t.type] || 'ℹ'}</span>
              <span className="leading-snug">{t.message}</span>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="shrink-0 opacity-60 hover:opacity-100 text-sm leading-none px-1"
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  return useContext(ToastContext)
}
