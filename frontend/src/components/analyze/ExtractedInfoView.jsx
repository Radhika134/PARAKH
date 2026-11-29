import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { usePreferences } from '../../context/PreferenceContext'

/**
 * ExtractedInfoView — Full-width, consumer-friendly ingredient review screen.
 * Preserves complete confirmed ingredient list on submission even when paginated.
 */
export default function ExtractedInfoView({
  data,
  imagePreviewUrl,
  qualityData,
  onProceed,
  onStartOver,
  onManualEntry,
}) {
  const { preferences } = usePreferences()
  const [ingredientFilter, setIngredientFilter] = useState('')
  const [ingredients, setIngredients] = useState(data?.ingredients || [])
  const [editingIdx, setEditingIdx] = useState(null)
  const [editValue, setEditValue] = useState('')
  const [isAdding, setIsAdding] = useState(false)
  const [newIngredientName, setNewIngredientName] = useState('')
  const [confirmProceed, setConfirmProceed] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const [showImageModal, setShowImageModal] = useState(false)
  const [editingIdentity, setEditingIdentity] = useState(false)
  const [productNameInput, setProductNameInput] = useState(data?.product?.name || '')
  const [brandInput, setBrandInput] = useState(data?.product?.brand || '')

  if (!data) return null

  const {
    product = {},
    warnings = [],
    claims = [],
    usage = [],
    allergens = [],
    rawText = '',
    extractionMetadata = {},
  } = data

  const category = product.category || 'unknown'
  const categoryFallbackName = {
    food: 'Unidentified Food Product',
    skincare: 'Unidentified Skincare Product',
    supplements: 'Unidentified Dietary Supplement',
    unknown: 'Unidentified Product',
  }[category] || 'Unidentified Product'

  const confirmedProductName = productNameInput.trim() || categoryFallbackName
  const confirmedBrand = brandInput.trim() || null
  const identityConfirmed = Boolean(productNameInput.trim())
  const confidenceScore = extractionMetadata.extractionConfidenceScore ?? 75
  const ocrConfidence = extractionMetadata.ocrConfidence ?? 75
  const ingredientsRejectedCount = extractionMetadata.ingredientsRejectedCount ?? 0
  const ingredientsDetected = extractionMetadata.ingredientsDetected && ingredients.length > 0

  const isUnreliable = !ingredientsDetected || ingredients.length === 0 || confidenceScore <= 35

  const relevantPrefSummary = useMemo(() => {
    const items = []
    if ((category === 'skincare' || category === 'unknown') && preferences?.skin_type) {
      items.push(`${preferences.skin_type} Skin`)
    }
    if (category === 'skincare' || category === 'unknown') {
      (preferences?.skin_concerns || []).forEach(c => items.push(c))
    }
    (preferences?.sensitivities_list || []).forEach(s => items.push(s))
    ;(preferences?.allergies || []).forEach(a => items.push(`Allergy: ${a}`))
    if (category !== 'skincare') {
      (preferences?.dietary_preferences || []).forEach(d => items.push(d))
    }
    ;(preferences?.avoid_ingredients || []).forEach(x => items.push(`Avoid: ${x}`))
    ;(preferences?.activeTags || []).forEach(t => items.push(t))
    return Array.from(new Set(items))
  }, [category, preferences])

  const handleRemove = (idxToRemove) => {
    setIngredients(prev => prev.filter((_, i) => i !== idxToRemove))
  }

  const handleStartEdit = (idx, currentName) => {
    setEditingIdx(idx)
    setEditValue(currentName)
  }

  const handleSaveEdit = (idx) => {
    if (!editValue.trim()) return
    setIngredients(prev => prev.map((item, i) => (
      i === idx
        ? { ...item, name: editValue.trim(), status: 'verified', userEdited: true }
        : item
    )))
    setEditingIdx(null)
    setEditValue('')
  }

  const handleAddIngredient = () => {
    if (!newIngredientName.trim()) return
    const newItem = {
      name: newIngredientName.trim(),
      originalText: newIngredientName.trim(),
      extractionConfidence: 100,
      status: 'verified',
      position: ingredients.length + 1,
      userAdded: true,
    }
    setIngredients(prev => [...prev, newItem])
    setNewIngredientName('')
    setIsAdding(false)
  }

  const handleProceed = () => {
    if (onProceed) {
      // Always submit the COMPLETE confirmed ingredient list & confirmed product identity
      const updatedData = {
        ...data,
        product: {
          ...product,
          name: productNameInput.trim() || null,
          brand: confirmedBrand,
        },
        ingredients,
        extractionMetadata: {
          ...extractionMetadata,
          ingredientsCount: ingredients.length,
          userReviewed: true,
        },
      }
      onProceed(updatedData)
    }
  }

  const categoryLabel = {
    food: 'Food Product',
    skincare: 'Skincare Product',
    supplements: 'Dietary Supplement',
    unknown: 'General Product',
  }[category] || 'General Product'

  const getStatusBadge = (status) => {
    switch (status) {
      case 'verified':
        return { bg: 'bg-brand-50 text-brand-700 border-brand-200', label: 'Verified' }
      case 'flagged':
        return { bg: 'bg-amber-50 text-amber-800 border-amber-200', label: 'Needs Review' }
      default:
        return { bg: 'bg-slate-100 text-slate-600 border-slate-200', label: 'Identified' }
    }
  }

  // Keep original index for edit/delete operations
  const indexedFiltered = ingredients
    .map((item, originalIdx) => ({ item, originalIdx }))
    .filter(({ item }) =>
      item.name.toLowerCase().includes(ingredientFilter.toLowerCase()) ||
      (item.originalText && item.originalText.toLowerCase().includes(ingredientFilter.toLowerCase()))
    )

  const INITIAL_VISIBLE = 8
  const displayedItems = (showAll || ingredientFilter.trim())
    ? indexedFiltered
    : indexedFiltered.slice(0, INITIAL_VISIBLE)

  const uncertainCount = ingredients.filter(i => i.status === 'flagged').length

  return (
    <div className="space-y-5 animate-slide-up">

      {/* ── Unreliable / Front-Label Warning ── */}
      {isUnreliable && (
        <div className="p-5 sm:p-6 rounded-3xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row items-start gap-4">
          <div className="w-11 h-11 rounded-2xl bg-amber-100 border border-amber-200 text-amber-800 flex items-center justify-center shrink-0">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
            </svg>
          </div>
          <div className="flex-1 space-y-2">
            <h3 className="font-bold text-amber-950 text-sm sm:text-base">
              No Ingredient List Detected on This Label
            </h3>
            <p className="text-xs sm:text-sm text-amber-900 leading-relaxed">
              This image looks like the front display or artwork. Please scan the <strong>back or side panel</strong> listing the ingredients, or enter them manually.
            </p>
            {ingredientsRejectedCount > 0 && (
              <p className="text-xs text-amber-800">
                Filtered out {ingredientsRejectedCount} non-ingredient marketing phrases.
              </p>
            )}
            <div className="pt-1 flex flex-wrap gap-2.5">
              {onStartOver && (
                <button type="button" onClick={onStartOver} className="btn-primary text-xs py-2.5 px-4">
                  Scan Back Panel
                </button>
              )}
              {onManualEntry && (
                <button type="button" onClick={onManualEntry} className="btn-secondary text-xs py-2.5 px-4">
                  Type Ingredients Manually
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Compact Product Header (Thumbnail + Name + Category + Identity Correction) ── */}
      <div className="bg-white rounded-3xl border border-brand-900/10 shadow-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            {imagePreviewUrl && (
              <button
                type="button"
                onClick={() => setShowImageModal(true)}
                className="w-16 h-16 rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 shrink-0 hover:opacity-95 transition-opacity relative group"
                title="Click to preview full image"
              >
                <img src={imagePreviewUrl} alt="Label preview" className="w-full h-full object-cover" />
                <span className="absolute inset-0 bg-brand-950/45 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-[10px] font-bold transition-opacity">
                  Preview
                </span>
              </button>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700 text-[11px] font-semibold border border-brand-200/80">
                  {categoryLabel}
                </span>
                {!identityConfirmed && (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[11px] font-medium border border-amber-200">
                    Identity Unconfirmed
                  </span>
                )}
                {qualityData?.qualityScore != null && (
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-medium border border-slate-200/70">
                    Image Quality: {qualityData.qualityScore}%
                  </span>
                )}
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 truncate mt-1">
                {confirmedProductName}
              </h2>
              <p className="text-xs text-slate-500 truncate mt-0.5">
                {confirmedBrand ? confirmedBrand : 'Brand not detected on label'}
                {' · '}
                <button
                  type="button"
                  onClick={() => setEditingIdentity(v => !v)}
                  className="text-brand-700 font-semibold hover:underline"
                >
                  {editingIdentity ? 'Done' : 'Edit product / brand'}
                </button>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 self-start sm:self-center">
            <span><strong className="text-slate-900 font-bold">{ingredients.length}</strong> ingredients</span>
            <span className="text-slate-300">|</span>
            <span>Label clarity: <strong className="text-brand-800 font-bold">{ocrConfidence}%</strong></span>
          </div>
        </div>

        {editingIdentity && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-100">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Product Name</label>
              <input
                type="text"
                value={productNameInput}
                onChange={e => setProductNameInput(e.target.value)}
                placeholder="e.g. Radiance Niacinamide Serum"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/25 focus:border-brand-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Brand Name (Optional)</label>
              <input
                type="text"
                value={brandInput}
                onChange={e => setBrandInput(e.target.value)}
                placeholder="e.g. Verdant Botanicals"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/25 focus:border-brand-600"
              />
            </div>
          </div>
        )}
      </div>

      {/* ── Full-Width Ingredient Review Card ── */}
      <div className="bg-white rounded-3xl border border-brand-900/10 shadow-card p-5 sm:p-7 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              Review Extracted Ingredients ({ingredients.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {uncertainCount > 0
                ? `${uncertainCount} item(s) highlighted for your review. Edit or remove anything inaccurate.`
                : 'Verify, edit, or add any ingredients before generating your personalized report.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsAdding(v => !v)}
            className="btn-ghost text-xs py-2 px-4 shrink-0 self-start sm:self-auto"
          >
            {isAdding ? 'Close' : '+ Add Ingredient'}
          </button>
        </div>

        {/* Add Ingredient Inline Bar */}
        {isAdding && (
          <div className="flex flex-col sm:flex-row gap-2.5 p-3.5 rounded-2xl bg-brand-50/50 border border-brand-200/70">
            <input
              type="text"
              value={newIngredientName}
              onChange={e => setNewIngredientName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleAddIngredient()}
              placeholder="Enter ingredient name (e.g. Niacinamide)"
              className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/25 focus:border-brand-600"
              autoFocus
            />
            <div className="flex gap-2 shrink-0">
              <button type="button" onClick={handleAddIngredient} className="btn-primary text-xs py-2 px-4">
                Add
              </button>
              <button type="button" onClick={() => setIsAdding(false)} className="btn-secondary text-xs py-2 px-3.5">
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Search */}
        {ingredients.length > 0 && (
          <div className="relative">
            <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <input
              type="text"
              value={ingredientFilter}
              onChange={e => setIngredientFilter(e.target.value)}
              placeholder="Search extracted ingredients…"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/25 focus:border-brand-600 focus:bg-white transition-all"
            />
          </div>
        )}

        {/* Compact Full-Width Ingredient Rows */}
        {displayedItems.length > 0 ? (
          <div className="divide-y divide-slate-200/80 border border-slate-200/90 rounded-2xl overflow-hidden">
            {displayedItems.map(({ item, originalIdx }) => {
              const badge = getStatusBadge(item.status)
              const isFlagged = item.status === 'flagged'
              const isEditing = editingIdx === originalIdx

              return (
                <div
                  key={`${item.name}-${originalIdx}`}
                  className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-4 py-3 text-sm transition-colors ${
                    isFlagged
                      ? 'bg-amber-50/60 hover:bg-amber-50/90'
                      : 'bg-white hover:bg-slate-50/80'
                  }`}
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-500 text-[11px] font-bold flex items-center justify-center shrink-0">
                      {originalIdx + 1}
                    </span>
                    {isEditing ? (
                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 flex-1 min-w-0">
                        <input
                          type="text"
                          value={editValue}
                          onChange={e => setEditValue(e.target.value)}
                          onKeyDown={e => e.key === 'Enter' && handleSaveEdit(originalIdx)}
                          className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg border border-brand-500 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/25"
                          autoFocus
                        />
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(originalIdx)}
                            className="px-3 py-1.5 rounded-lg bg-brand-900 text-white text-xs font-semibold hover:bg-brand-800 transition-colors"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingIdx(null)}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 transition-colors"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 flex-wrap min-w-0">
                        <span className="font-semibold text-slate-900 break-words">
                          {item.name}
                        </span>
                        <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border shrink-0 ${badge.bg}`}>
                          {badge.label}
                        </span>
                      </div>
                    )}
                  </div>

                  {!isEditing && (
                    <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                      <button
                        type="button"
                        onClick={() => handleStartEdit(originalIdx, item.name)}
                        className="text-xs font-semibold text-slate-600 hover:text-brand-900 px-2.5 py-1.5 rounded-lg hover:bg-brand-50 transition-colors"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemove(originalIdx)}
                        className="text-xs font-semibold text-slate-400 hover:text-red-600 px-2.5 py-1.5 rounded-lg hover:bg-red-50 transition-colors"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-500 text-center py-6 bg-slate-50/70 rounded-2xl border border-slate-200/70">
            No matching ingredients found.
          </p>
        )}

        {/* View More / Pagination */}
        {!ingredientFilter.trim() && indexedFiltered.length > INITIAL_VISIBLE && (
          <div className="text-center pt-1">
            <button
              type="button"
              onClick={() => setShowAll(prev => !prev)}
              className="btn-ghost text-xs py-2 px-4"
            >
              {showAll
                ? 'Show fewer ingredients'
                : `View all ${indexedFiltered.length} ingredients (${indexedFiltered.length - INITIAL_VISIBLE} more)`}
            </button>
          </div>
        )}
      </div>

      {/* ── Optional Expandable Sections (Full Label Text & Packaging Info) ── */}
      {(rawText || warnings.length > 0 || allergens.length > 0 || claims.length > 0 || usage.length > 0) && (
        <div className="space-y-3">
          {rawText && (
            <details className="bg-white rounded-2xl border border-brand-900/10 shadow-subtle py-3.5 px-5 group">
              <summary className="cursor-pointer text-xs font-bold text-slate-700 select-none flex items-center justify-between">
                <span>Full Label Text (Optional)</span>
                <span className="text-[11px] font-medium text-slate-400 group-open:hidden">Show raw OCR</span>
              </summary>
              <pre className="mt-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 whitespace-pre-wrap break-words font-mono max-h-48 overflow-y-auto">
                {rawText}
              </pre>
            </details>
          )}

          {(warnings.length > 0 || allergens.length > 0 || claims.length > 0 || usage.length > 0) && (
            <details className="bg-white rounded-2xl border border-brand-900/10 shadow-subtle py-3.5 px-5 group">
              <summary className="cursor-pointer text-xs font-bold text-slate-700 select-none flex items-center justify-between">
                <span>Packaging Claims &amp; Warnings (Optional)</span>
                <span className="text-[11px] font-medium text-slate-400 group-open:hidden">Show details</span>
              </summary>
              <div className="mt-3 space-y-2 text-xs text-slate-600 leading-relaxed">
                {allergens.length > 0 && <p><strong className="text-slate-800">Allergens:</strong> {allergens.join(', ')}</p>}
                {warnings.length > 0 && <p><strong className="text-slate-800">Warnings:</strong> {warnings.join('; ')}</p>}
                {claims.length > 0 && <p><strong className="text-slate-800">Packaging Claims:</strong> {claims.join('; ')}</p>}
                {usage.length > 0 && <p><strong className="text-slate-800">Usage:</strong> {usage.join('; ')}</p>}
              </div>
            </details>
          )}
        </div>
      )}

      {/* ── Confirmation & Analyze CTA ── */}
      <div className="bg-white rounded-3xl border border-brand-900/10 shadow-card p-5 sm:p-6 space-y-4">
        {/* Compact Pre-Analysis Personalization Status */}
        {!isUnreliable && (
          relevantPrefSummary.length > 0 ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-2xl bg-brand-50/70 border border-brand-200/80 text-xs">
              <div className="text-slate-700">
                <strong className="text-brand-900">Personalization Active:</strong>{' '}
                {relevantPrefSummary.slice(0, 4).join(', ')}
                {relevantPrefSummary.length > 4 ? ` + ${relevantPrefSummary.length - 4} more` : ''}
              </div>
              <Link to="/personalize" className="text-brand-700 font-semibold hover:underline shrink-0">
                Edit Preferences →
              </Link>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80 text-xs">
              <div className="text-amber-900">
                <strong>No relevant preferences set:</strong> Set your profile for a personalized suitability verdict, or continue with a general assessment.
              </div>
              <Link to="/personalize" className="text-brand-800 font-bold hover:underline shrink-0">
                Set Preferences →
              </Link>
            </div>
          )
        )}

        {!isUnreliable && (
          <label className={`flex items-start gap-3 cursor-pointer p-3.5 rounded-2xl border transition-colors text-xs ${
            confirmProceed
              ? 'bg-brand-50/70 border-brand-200 text-brand-950'
              : 'bg-slate-50/70 border-slate-200/80 text-slate-600 hover:border-brand-200'
          }`}>
            <input
              type="checkbox"
              checked={confirmProceed}
              onChange={e => setConfirmProceed(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500"
            />
            <span className="leading-relaxed">
              I have reviewed the complete list of <strong className="text-slate-900">{ingredients.length}</strong> ingredients and want to generate my personalized report.
            </span>
          </label>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            {onStartOver && (
              <button type="button" onClick={onStartOver} className="btn-secondary text-xs py-2.5 px-4 flex-1 sm:flex-initial">
                ← Scan Another
              </button>
            )}
            {onManualEntry && (
              <button type="button" onClick={onManualEntry} className="btn-secondary text-xs py-2.5 px-4 flex-1 sm:flex-initial">
                Enter Manually
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={isUnreliable || (!confirmProceed && ingredients.length > 0)}
            onClick={handleProceed}
            className="btn-primary w-full sm:w-auto px-7 py-3 disabled:opacity-45 disabled:cursor-not-allowed disabled:active:scale-100"
          >
            Proceed to Full AI Analysis
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <path d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </div>

      {/* Full Image Preview Modal */}
      {showImageModal && imagePreviewUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowImageModal(false)}
        >
          <div className="relative max-w-2xl w-full bg-white rounded-3xl p-3 shadow-float" onClick={e => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setShowImageModal(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-900/75 hover:bg-slate-900 text-white text-sm font-bold flex items-center justify-center transition-colors"
              aria-label="Close preview"
            >
              ×
            </button>
            <img src={imagePreviewUrl} alt="Full product label" className="w-full max-h-[80vh] object-contain rounded-2xl" />
          </div>
        </div>
      )}
    </div>
  )
}
