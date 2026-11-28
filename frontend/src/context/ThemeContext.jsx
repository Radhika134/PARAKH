import { createContext, useContext, useEffect } from 'react'

const ThemeContext = createContext(null)

/**
 * ThemeProvider — Enforces PARAKH's original light-mode aesthetic cleanly.
 */
export function ThemeProvider({ children }) {
  useEffect(() => {
    document.documentElement.classList.remove('dark')
    try {
      localStorage.setItem('parakh_theme', 'light')
    } catch {}
  }, [])

  return (
    <ThemeContext.Provider value={{ dark: false, toggleTheme: () => {} }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  return useContext(ThemeContext)
}
