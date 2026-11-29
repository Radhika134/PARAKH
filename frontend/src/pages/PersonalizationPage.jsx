import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Navbar from '../components/common/Navbar'
import Footer from '../components/common/Footer'
import { usePreferences } from '../context/PreferenceContext'
import { useAuth } from '../context/AuthContext'

const CATEGORY_CARDS = [
  {
    id: 'sensitivities',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
        <path d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    title: 'Ingredient sensitivities',
    desc: 'Highlight ingredients I may want to pay attention to.',
    example: 'e.g., fragrance, essential oils',
    prefKey: 'sensitivities_list',
  },
  {
    id: 'dietary',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    title: 'Dietary preferences',
    desc: 'Help identify ingredients relevant to my dietary choices.',
    example: 'e.g., vegan, cruelty-free, alcohol-free',
    prefKey: 'dietary_preferences',
  },
  {
    id: 'avoid',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
        <path d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    title: 'Specific ingredients',
    desc: 'Highlight ingredients I want to keep an eye on.',
    example: 'custom watchlist',
    prefKey: 'avoid_ingredients',
  },
]

const QUICK_TAGS = ['Fragrance-Free', 'Sulfates', 'Essential Oils', 'Artificial Dyes', 'Gluten-Free']

const SKIN_TYPES = ['Normal', 'Dry', 'Oily', 'Combination', 'Sensitive']
const SKIN_CONCERNS = ['Dryness & Barrier Repair', 'Acne-Prone', 'Redness / Sensitivity', 'Hyperpigmentation', 'Fine Lines & Aging', 'Oil Control']
const SENSITIVITY_OPTIONS = ['Fragrance-Free', 'Paraben-Free', 'Sulfate-Free', 'Alcohol-Free', 'Essential Oils', 'Silicone-Free']
const ALLERGY_OPTIONS = ['Tree Nuts', 'Soy', 'Dairy', 'Gluten', 'Lanolin', 'Salicylates']
const DIETARY_OPTIONS = ['Vegan', 'Vegetarian', 'Gluten-Free', 'Nut-Free', 'Low-Sodium', 'Low-Sugar']

function PersonalizationPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { preferences, setField, toggleListValue, persistPreferences, clearPreferences } = usePreferences()

  const [avoidInput, setAvoidInput] = useState('')
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState('')
  const [saveError, setSaveError] = useState('')
  const [selectedCategories, setSelectedCategories] = useState({
    sensitivities: true,
    dietary: false,
    avoid: true,
  })
  const [activeSection, setActiveSection] = useState(null) // which category card is expanded

  function toggleCategory(id) {
    setSelectedCategories(prev => ({ ...prev, [id]: !prev[id] }))
  }

  function toggleQuickTag(tag) {
    toggleListValue('sensitivities_list', tag)
  }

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
    setSaving(true); setSavedMsg(''); setSaveError('')
    try {
      await persistPreferences(preferences)
      setSavedMsg(user ? 'Your preferences have been saved to your account.' : 'Preferences saved. Sign in to sync across devices.')
      setTimeout(() => setSavedMsg(''), 4000)
    } catch (err) {
      setSaveError(err?.response?.data?.message || 'Could not save to server, but local changes are kept.')
    } finally { setSaving(false) }
  }

  const activeTags = [...(preferences.sensitivities_list || []), ...(preferences.avoid_ingredients || []), ...(preferences.dietary_preferences || [])]
  const activeCount = activeTags.length

  const pillClass = (active) =>
    `px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer select-none ${
      active
        ? 'bg-[#047857] text-white border-transparent shadow-sm'
        : 'bg-white text-slate-700 border-[#E2E8F0] hover:border-[#10B981]'
    }`

  return (
    <div className="min-h-screen flex flex-col page-glow">
      <Navbar />

      <main className="flex-grow w-full max-w-[860px] mx-auto px-4 sm:px-6 py-14">

        {/* ── Back link ── */}
        <button onClick={() => navigate(-1)} className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 font-medium mb-8 transition-colors">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Back to Product Report
        </button>

        {/* ── Page Hero ── */}
        <div className="text-center mb-10 animate-slide-up">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#ECFDF5] border border-emerald-200 text-[#047857] text-xs font-semibold uppercase tracking-widest mb-5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
            Personalize PARAKH
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold text-slate-900 tracking-tight mb-3">
            Make your insights more relevant
          </h1>
          <p className="text-slate-500 text-base max-w-lg mx-auto">
            Tell PARAKH what matters to you. You can change these preferences anytime.
          </p>
        </div>

        {/* ── Status messages ── */}
        {savedMsg && (
          <div className="mb-6 p-4 rounded-2xl bg-[#ECFDF5] border border-emerald-200 text-sm font-semibold text-[#047857] flex items-center gap-2 animate-slide-up">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <path d="M4.5 12.75l6 6 9-13.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {savedMsg}
          </div>
        )}
        {saveError && (
          <div className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-sm font-semibold text-amber-800">
            ⚠️ {saveError}
          </div>
        )}

        {/* ── Main card ── */}
        <div className="card p-8 sm:p-10 space-y-8 animate-slide-up" style={{ animationDelay: '60ms' }}>

          {/* Category section header */}
          <div>
            <h2 className="text-lg font-bold text-slate-900 mb-1">What would you like PARAKH to consider?</h2>
            <p className="text-sm text-slate-500">Select the categories that help PARAKH highlight what's relevant to you.</p>
          </div>

          {/* ── Category Cards ── */}
          <div className="space-y-3">
            {CATEGORY_CARDS.map(card => {
              const isChecked = selectedCategories[card.id]
              return (
                <div key={card.id} className={`flex items-start gap-4 p-5 rounded-2xl border transition-all ${isChecked ? 'border-emerald-200 bg-[#ECFDF5]/40' : 'border-slate-200 bg-white'}`}>
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${isChecked ? 'bg-[#ECFDF5] text-[#047857]' : 'bg-slate-100 text-slate-500'}`}>
                    {card.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-slate-900">{card.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{card.desc}</p>
                    <span className="inline-flex mt-2 px-2.5 py-1 rounded-full bg-slate-100 text-xs text-slate-500 font-medium">{card.example}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleCategory(card.id)}
                    className={`w-5 h-5 mt-0.5 rounded flex items-center justify-center border-2 transition-all shrink-0 ${
                      isChecked
                        ? 'bg-[#047857] border-[#047857]'
                        : 'bg-white border-slate-300'
                    }`}
                  >
                    {isChecked && (
                      <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24">
                        <path d="M4.5 12.75l6 6 9-13.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </button>
                </div>
              )
            })}
          </div>

          <hr className="border-slate-100" />

          {/* ── Skin Type ── */}
          <section className="space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Skin Type</h3>
              <p className="text-xs text-slate-500 mt-0.5">Helps evaluate whether moisturizers, cleansers, and serums suit your skin.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {SKIN_TYPES.map(type => (
                <button key={type} type="button"
                  onClick={() => setField('skin_type', preferences.skin_type === type ? '' : type)}
                  className={pillClass(preferences.skin_type === type)}>
                  {type}
                </button>
              ))}
            </div>
          </section>

          {/* ── Skin Concerns ── */}
          <section className="space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Skin Concerns</h3>
              <p className="text-xs text-slate-500 mt-0.5">Select goals or concerns you want highlighted in your report.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {SKIN_CONCERNS.map(item => (
                <button key={item} type="button"
                  onClick={() => toggleListValue('skin_concerns', item)}
                  className={pillClass((preferences.skin_concerns || []).includes(item))}>
                  {item}
                </button>
              ))}
            </div>
          </section>

          {/* ── Sensitivities ── */}
          <section className="space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Ingredient Sensitivities</h3>
              <p className="text-xs text-slate-500 mt-0.5">We'll flag products containing ingredients linked to these sensitivities.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {SENSITIVITY_OPTIONS.map(item => (
                <button key={item} type="button"
                  onClick={() => toggleListValue('sensitivities_list', item)}
                  className={pillClass((preferences.sensitivities_list || []).includes(item))}>
                  {item}
                </button>
              ))}
            </div>
          </section>

          {/* ── Popular Quick Tags ── */}
          <div>
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">Popular Quick Tags</p>
            <div className="flex flex-wrap gap-2">
              {QUICK_TAGS.map(tag => {
                const isActive = (preferences.sensitivities_list || []).includes(tag)
                return (
                  <button key={tag} type="button" onClick={() => toggleQuickTag(tag)}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold border transition-all ${
                      isActive
                        ? 'bg-[#047857] text-white border-transparent'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-[#10B981]'
                    }`}>
                    {tag}
                    {isActive && (
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                        <path d="M4.5 12.75l6 6 9-13.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                    {!isActive && <span>+</span>}
                  </button>
                )
              })}
            </div>
          </div>

          {/* ── Allergies & Dietary ── */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <section className="space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Allergies</h3>
                <p className="text-xs text-slate-500 mt-0.5">Known allergens to watch out for.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {ALLERGY_OPTIONS.map(item => (
                  <button key={item} type="button"
                    onClick={() => toggleListValue('allergies', item)}
                    className={pillClass((preferences.allergies || []).includes(item))}>
                    {item}
                  </button>
                ))}
              </div>
            </section>
            <section className="space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Dietary Preferences</h3>
                <p className="text-xs text-slate-500 mt-0.5">Used when checking food and supplement labels.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {DIETARY_OPTIONS.map(item => (
                  <button key={item} type="button"
                    onClick={() => toggleListValue('dietary_preferences', item)}
                    className={pillClass((preferences.dietary_preferences || []).includes(item))}>
                    {item}
                  </button>
                ))}
              </div>
            </section>
          </div>

          {/* ── Custom Ingredients to Avoid ── */}
          <section className="space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Specific Ingredients to Avoid</h3>
              <p className="text-xs text-slate-500 mt-0.5">Add any specific ingredient name (e.g., BHT, Phenoxyethanol, Niacinamide).</p>
            </div>
            <form onSubmit={handleAddAvoid} className="flex gap-2">
              <input
                type="text"
                value={avoidInput}
                onChange={e => setAvoidInput(e.target.value)}
                placeholder="Type an ingredient name…"
                className="flex-1 px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#10B981]"
              />
              <button type="submit" className="btn-secondary text-xs px-4 py-2.5">+ Add</button>
            </form>
            {(preferences.avoid_ingredients || []).length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {(preferences.avoid_ingredients || []).map(item => (
                  <span key={item} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold">
                    {item}
                    <button type="button" onClick={() => handleRemoveAvoid(item)} className="text-amber-700 hover:text-red-600 font-bold" aria-label={`Remove ${item}`}>×</button>
                  </span>
                ))}
              </div>
            )}
          </section>

          <hr className="border-slate-100" />

          {/* ── Active preferences summary ── */}
          {activeCount > 0 && (
            <div className="flex items-center gap-4 p-4 rounded-2xl bg-[#ECFDF5]/60 border border-emerald-200">
              <div className="w-8 h-8 rounded-full bg-[#ECFDF5] border border-emerald-200 flex items-center justify-center shrink-0">
                <svg className="w-4 h-4 text-[#047857]" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path d="M4.5 12.75l6 6 9-13.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <div className="flex-1">
                <p className="text-sm font-semibold text-slate-900">
                  PARAKH will prioritize: <span className="text-[#047857]">{activeTags.slice(0, 3).join(', ')}{activeTags.length > 3 ? ` + ${activeTags.length - 3} more` : ''}</span>
                </p>
                <p className="text-xs text-slate-500 mt-0.5">Ingredients matching these will be prominently tagged in your next scan.</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-bold text-[#047857] bg-[#ECFDF5] border border-emerald-200 px-2.5 py-1 rounded-full">{activeCount} Active Filters</span>
                <button type="button" onClick={clearPreferences} className="text-xs text-slate-400 hover:text-slate-700 font-medium transition-colors">Clear all</button>
              </div>
            </div>
          )}

          {/* ── Privacy note ── */}
          <p className="text-xs text-slate-400 flex items-center gap-1.5">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Preferences are stored privately and used only to personalize your PARAKH experience. You can update or clear them at any time.
          </p>
        </div>

        {/* ── Footer Actions ── */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-8 animate-slide-up" style={{ animationDelay: '90ms' }}>
          <Link to="/analyze" className="text-sm font-semibold text-slate-500 hover:text-slate-800 transition-colors inline-flex items-center gap-1.5">
            Skip and continue to report →
          </Link>
          <div className="flex items-center gap-3">
            {!user && (
              <Link to="/signin" className="btn-secondary text-sm py-3 px-5">
                Sign In to Sync
              </Link>
            )}
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="btn-primary text-sm py-3 px-6 disabled:opacity-60 inline-flex items-center gap-2"
            >
              {saving ? 'Saving…' : (
                <>
                  Save Preferences
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </>
              )}
            </button>
          </div>
        </div>

      </main>

      <Footer />
    </div>
  )
}

export default PersonalizationPage
