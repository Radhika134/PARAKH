import { useEffect, useRef, useState } from 'react'
import { getHealth } from '../../services/api'
import { useAuth } from '../../context/AuthContext'

const MAX_WAKE_WINDOW_MS = 120_000
const RETRY_INTERVAL_MS = 5_000
const SLOW_RESPONSE_SHOW_MS = 2_000

/**
 * Non-blocking cold-start wake-up indicator.
 * Checks /api/health once on app open; if the backend is waking up (Render free-tier
 * cold start / 502-504), displays a subtle status pill and retries for up to 120s,
 * dismissing automatically once the backend responds. Stops all polling once ready.
 */
export default function BackendStatusBanner() {
  const { refreshAuth } = useAuth()
  const [isWaking, setIsWaking] = useState(false)
  const refreshAuthRef = useRef(refreshAuth)

  useEffect(() => {
    refreshAuthRef.current = refreshAuth
  }, [refreshAuth])

  useEffect(() => {
    let mounted = true
    let waking = false
    let polling = false
    let retryTimer = null
    let slowTimer = null
    let deadline = 0

    const clearTimers = () => {
      if (retryTimer) {
        clearTimeout(retryTimer)
        retryTimer = null
      }
      if (slowTimer) {
        clearTimeout(slowTimer)
        slowTimer = null
      }
    }

    const showWakingBanner = () => {
      waking = true
      if (mounted) {
        setIsWaking(true)
      }
    }

    const markReady = (shouldRefreshAuth) => {
      const wasWaking = waking
      clearTimers()
      polling = false
      waking = false
      if (mounted) {
        setIsWaking(false)
      }
      if (shouldRefreshAuth && wasWaking && typeof refreshAuthRef.current === 'function') {
        refreshAuthRef.current()
      }
    }

    const runHealthProbe = async (isInitialProbe) => {
      if (!mounted || !polling) return

      if (isInitialProbe) {
        slowTimer = setTimeout(() => {
          if (mounted && polling) {
            showWakingBanner()
          }
        }, SLOW_RESPONSE_SHOW_MS)
      }

      try {
        const data = await getHealth()
        if (data?.status === 'ok') {
          markReady(true)
          return
        }
        throw new Error('Backend health not ready')
      } catch {
        if (slowTimer) {
          clearTimeout(slowTimer)
          slowTimer = null
        }
        if (!mounted || !polling) return

        showWakingBanner()

        const remaining = deadline - Date.now()
        if (remaining <= 0) {
          // Stop retrying after 120s — never run continuous background pings
          polling = false
          waking = false
          setIsWaking(false)
          return
        }

        const nextDelay = Math.min(RETRY_INTERVAL_MS, remaining)
        retryTimer = setTimeout(() => {
          runHealthProbe(false)
        }, nextDelay)
      }
    }

    const startWakeMonitor = (showImmediately) => {
      if (polling) return
      polling = true
      deadline = Date.now() + MAX_WAKE_WINDOW_MS
      if (showImmediately) {
        showWakingBanner()
      }
      runHealthProbe(!showImmediately)
    }

    startWakeMonitor(false)

    const handleWaking = () => {
      startWakeMonitor(true)
    }

    const handleReady = () => {
      if (waking || polling) {
        markReady(true)
      }
    }

    window.addEventListener('parakh:backend-waking', handleWaking)
    window.addEventListener('parakh:backend-ready', handleReady)

    return () => {
      mounted = false
      polling = false
      clearTimers()
      window.removeEventListener('parakh:backend-waking', handleWaking)
      window.removeEventListener('parakh:backend-ready', handleReady)
    }
  }, [])

  if (!isWaking) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed bottom-4 left-4 z-40 pointer-events-none max-w-xs sm:max-w-sm"
    >
      <div className="pointer-events-auto flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800/80 bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-sm shadow-lg text-xs font-medium text-slate-700 dark:text-slate-200">
        <span
          aria-hidden="true"
          className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-emerald-500/30 border-t-emerald-600 dark:border-t-emerald-400 animate-spin"
        />
        <span className="leading-snug">
          Starting PARAKH services. Please wait a moment.
        </span>
      </div>
    </div>
  )
}
