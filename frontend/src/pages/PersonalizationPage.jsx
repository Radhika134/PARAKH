import { useState } from 'react'
import { Link } from 'react-router-dom'
import Navbar from '../components/common/Navbar'
import Footer from '../components/common/Footer'
import { usePreferences } from '../context/PreferenceContext'
import { useAuth } from '../context/AuthContext'

const SKIN_TYPES = ['Normal', 'Dry', 'Oily', 'Combination', 'Sensitive']

const SKIN_CONCERNS = [
  'Dryness & Barrier Repair',
  'Acne-Prone',
  'Redness / Sensitivity',
  'Hyperpigmentation',
  'Fine Lines & Aging',
  'Oil Control',
]

const SENSITIVITY_OPTIONS = [
  'Fragrance-Free',
  'Paraben-Free',
  'Sulfate-Free',
  'Alcohol-Free',
  'Essential Oils',
  'Silicone-Free',
]

const ALLERGY_OPTIONS = [
  'Tree Nuts',
  'Soy',
  'Dairy',
  'Gluten',
  'Lanolin',
  'Salicylates',
]

const DIETARY_OPTIONS = [
  'Vegan',
  'Vegetarian',
  'Gluten-Free',
  'Nut-Free',
  'Low-Sodium',
  'Low-Sugar',
]

function PersonalizationPage() {
  const { user } = useAuth()
  const {
    preferences,
    setField,
    toggleListValue,
    persistPreferences,
    clearPreferences,
  } = usePreferences()

  const [avoidInput, setAvoidInput] = useState('')
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState('')
  const [saveError, setSaveError] = useState('')

  function handleAddAvoid(e) {
    e.preventDefault()
    const clean = avoidInput.trim()
    if (!clean) return
    const current = preferences.avoid_ingredients || []
    if (!current.some(x => x.toLowerCase() === clean.toLowerCase())) {
      setField('avoid_ingredients', [...current, clean])
    }
    setAvoidInput('')
  }

  function handleRemoveAvoid(item) {
    const current = preferences.avoid_ingredients || []
    setField('avoid_ingredients', current.filter(x => x !== item))
  }

  async function handleSave() {
    if (saving) return
    setSaving(true)
    setSavedMsg('')
    setSaveError('')
    try {
      await persistPreferences(preferences)
      setSavedMsg(user ? 'Your profile preferences have been saved to your account.' : 'Preferences saved for this session. Sign in to keep them across devices.')
      setTimeout(() => setSavedMsg(''), 4000)
    } catch (err) {
      setSaveError(err?.response?.data?.message || 'Could not save preferences to server, but local changes are kept.')
    } finally {
      setSaving(false)
    }
  }

  const pillClass = (active) =>
    `px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
      active
        ? 'bg-[#047857] dark:bg-[#10B981] text-white dark:text-[#022C22] border-transparent shadow-sm'
        : 'bg-white dark:bg-[#1E293B] text-slate-700 dark:text-slate-200 border-[#E2E8F0] dark:border-[#334155] hover:border-[#10B981]'
    }`

  return (
    <div className="min-h-screen flex flex-col page-glow">
      <Navbar />

      <main className="flex-grow w-full max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-slide-up">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-brand-900 tracking-tight">
              Your Personal Profile
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Customize your skin type, concerns, sensitivities, allergies, and ingredients to avoid.
            </p>
          </div>
          {!user && (
            <Link
              to="/signin"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-brand-50 border border-brand-200 text-brand-800 text-xs font-bold hover:bg-brand-100 transition-colors self-start"
            >
              Sign In to Sync Profile →
            </Link>
          )}
        </div>

        {/* Status messages */}
        {savedMsg && (
          <div className="p-3.5 rounded-2xl bg-brand-50 border border-brand-200 text-xs font-semibold text-brand-900 flex items-center gap-2">
            <span>✅</span> {savedMsg}
          </div>
        )}
        {saveError && (
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
            ⚠️ {saveError}
          </div>
        )}

        {/* 1. Skin Type */}
        <section className="card space-y-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Skin Type</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Helps evaluate whether moisturizers, cleansers, and serums suit your skin.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {SKIN_TYPES.map(type => (
              <button
                key={type}
                type="button"
                onClick={() => setField('skin_type', preferences.skin_type === type ? '' : type)}
                className={pillClass(preferences.skin_type === type)}
              >
                {type}
              </button>
            ))}
          </div>
        </section>

        {/* 2. Skin Concerns */}
        <section className="card space-y-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Skin Concerns</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Select any goals or concerns you want highlighted in your report.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {SKIN_CONCERNS.map(item => (
              <button
                key={item}
                type="button"
                onClick={() => toggleListValue('skin_concerns', item)}
                className={pillClass((preferences.skin_concerns || []).includes(item))}
              >
                {item}
              </button>
            ))}
          </div>
        </section>

        {/* 3. Sensitivities */}
        <section className="card space-y-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Ingredient Sensitivities</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">We will flag products containing ingredients linked to these sensitivities.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {SENSITIVITY_OPTIONS.map(item => (
              <button
                key={item}
                type="button"
                onClick={() => toggleListValue('sensitivities_list', item)}
                className={pillClass((preferences.sensitivities_list || []).includes(item))}
              >
                {item}
              </button>
            ))}
          </div>
        </section>

        {/* 4. Allergies & Dietary */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <section className="card space-y-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Allergies</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Known allergens to watch out for.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {ALLERGY_OPTIONS.map(item => (
                <button
                  key={item}
                  type="button"
                  onClick={() => toggleListValue('allergies', item)}
                  className={pillClass((preferences.allergies || []).includes(item))}
                >
                  {item}
                </button>
              ))}
            </div>
          </section>

          <section className="card space-y-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Dietary Preferences</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Used when checking food and supplement labels.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {DIETARY_OPTIONS.map(item => (
                <button
                  key={item}
                  type="button"
                  onClick={() => toggleListValue('dietary_preferences', item)}
                  className={pillClass((preferences.dietary_preferences || []).includes(item))}
                >
                  {item}
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* 5. Custom Ingredients to Avoid */}
        <section className="card space-y-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Specific Ingredients to Avoid</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Add any specific ingredient name (e.g., BHT, Phenoxyethanol, Niacinamide).</p>
          </div>
          <form onSubmit={handleAddAvoid} className="flex gap-2">
            <input
              type="text"
              value={avoidInput}
              onChange={e => setAvoidInput(e.target.value)}
              placeholder="Type an ingredient name…"
              className="flex-1 px-4 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#1E293B] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#10B981]"
            />
            <button type="submit" className="btn-secondary text-xs px-4 py-2.5">
              + Add
            </button>
          </form>
          {(preferences.avoid_ingredients || []).length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {(preferences.avoid_ingredients || []).map(item => (
                <span
                  key={item}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold"
                >
                  {item}
                  <button
                    type="button"
                    onClick={() => handleRemoveAvoid(item)}
                    className="text-amber-700 hover:text-red-600 font-bold"
                    aria-label={`Remove ${item}`}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </section>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={clearPreferences}
            className="text-xs font-semibold text-slate-500 hover:text-slate-800"
          >
            Reset to Defaults
          </button>
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <Link to="/analyze" className="btn-secondary text-sm py-3 px-5 flex-1 sm:flex-initial text-center">
              Analyze a Product
            </Link>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="btn-primary text-sm py-3 px-6 flex-1 sm:flex-initial disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Save Preferences'}
            </button>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  )
}

export default PersonalizationPage
