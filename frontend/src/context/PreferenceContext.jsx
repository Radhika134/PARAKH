import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { useAuth } from './AuthContext'
import { getUserPreferences, saveUserPreferences } from '../services/api'

const PreferenceContext = createContext(null)

const DEFAULT_PREFERENCES = {
  skin_type: '',
  skin_concerns: [],
  sensitivities: true,
  dietary: false,
  watchlist: true,
  sensitivities_list: [],
  dietary_preferences: [],
  allergies: [],
  avoid_ingredients: [],
  activeTags: [],
}

export function PreferenceProvider({ children }) {
  const { user } = useAuth()

  const [preferences, setPreferences] = useState(() => {
    try {
      const saved = localStorage.getItem('parakh_preferences')
      return saved ? { ...DEFAULT_PREFERENCES, ...JSON.parse(saved) } : DEFAULT_PREFERENCES
    } catch {
      return DEFAULT_PREFERENCES
    }
  })

  // Load preferences from MongoDB when user signs in or session mounts
  const loadFromServer = useCallback(async () => {
    try {
      const res = await getUserPreferences()
      if (res?.success && res?.data) {
        const d = res.data
        setPreferences(prev => ({
          ...prev,
          skin_type: d.skin_type || '',
          skin_concerns: Array.isArray(d.skin_concerns) ? d.skin_concerns : [],
          sensitivities_list: Array.isArray(d.sensitivities) ? d.sensitivities : [],
          dietary_preferences: Array.isArray(d.dietary_preferences) ? d.dietary_preferences : [],
          allergies: Array.isArray(d.allergies) ? d.allergies : [],
          avoid_ingredients: Array.isArray(d.avoid_ingredients) ? d.avoid_ingredients : [],
          activeTags: Array.isArray(d.health_goals) ? d.health_goals : [],
        }))
      } else if (!user) {
        // Fresh guest session
        setPreferences(DEFAULT_PREFERENCES)
      }
    } catch {
      // Keep local state if offline
    }
  }, [user])

  useEffect(() => {
    loadFromServer()
  }, [loadFromServer])

  useEffect(() => {
    try {
      localStorage.setItem('parakh_preferences', JSON.stringify(preferences))
    } catch {}
  }, [preferences])

  function toggleTag(tag) {
    setPreferences(prev => ({
      ...prev,
      activeTags: prev.activeTags.includes(tag)
        ? prev.activeTags.filter(t => t !== tag)
        : [...prev.activeTags, tag],
    }))
  }

  function toggleListValue(field, val) {
    setPreferences(prev => {
      const current = Array.isArray(prev[field]) ? prev[field] : []
      return {
        ...prev,
        [field]: current.includes(val)
          ? current.filter(x => x !== val)
          : [...current, val],
      }
    })
  }

  function setField(field, val) {
    setPreferences(prev => ({ ...prev, [field]: val }))
  }

  function toggleCategory(key) {
    setPreferences(prev => ({ ...prev, [key]: !prev[key] }))
  }

  async function persistPreferences(nextPrefs = preferences) {
    const payload = {
      skin_type: nextPrefs.skin_type || '',
      skin_concerns: nextPrefs.skin_concerns || [],
      sensitivities: nextPrefs.sensitivities_list || [],
      dietary_preferences: nextPrefs.dietary_preferences || [],
      allergies: nextPrefs.allergies || [],
      avoid_ingredients: nextPrefs.avoid_ingredients || [],
      health_goals: nextPrefs.activeTags || [],
    }
    return await saveUserPreferences(payload)
  }

  function clearPreferences() {
    setPreferences(DEFAULT_PREFERENCES)
  }

  const value = {
    preferences,
    setPreferences,
    toggleTag,
    toggleListValue,
    setField,
    toggleCategory,
    persistPreferences,
    clearPreferences,
    reloadPreferences: loadFromServer,
  }

  return (
    <PreferenceContext.Provider value={value}>
      {children}
    </PreferenceContext.Provider>
  )
}

export function usePreferences() {
  return useContext(PreferenceContext)
}
