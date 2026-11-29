import { createContext, useContext, useEffect, useState, useCallback } from 'react'

const ThemeContext = createContext(null)

/**
 * ThemeProvider — Safe light/dark theme manager.
 * Defaults to light mode for first-time visitors and persists choice in localStorage.
 */
export function ThemeProvider({ children }) {
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem('parakh_theme') === 'dark'
    } catch {
      return false
    }
  })

  useEffect(() => {
    const root = document.documentElement
    if (dark) {
      root.classList.add('dark')
    } else {
      root.classList.remove('dark')
    }
    try {
      localStorage.setItem('parakh_theme', dark ? 'dark' : 'light')
    } catch {}
  }, [dark])

  const toggleTheme = useCallback(() => {
    setDark(prev => !prev)
  }, [])

  return (
    <ThemeContext.Provider value={{ dark, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  return useContext(ThemeContext)
}
