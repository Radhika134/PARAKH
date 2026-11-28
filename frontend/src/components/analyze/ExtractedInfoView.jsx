import { useState } from 'react'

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
  const [ingredientFilter, setIngredientFilter] = useState('')
  const [ingredients, setIngredients] = useState(data?.ingredients || [])
  const [editingIdx, setEditingIdx] = useState(null)
  const [editValue, setEditValue] = useState('')
  const [isAdding, setIsAdding] = useState(false)
  const [newIngredientName, setNewIngredientName] = useState('')
  const [confirmProceed, setConfirmProceed] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const [showImageModal, setShowImageModal] = useState(false)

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
  const productName = product.name || 'Product Name Unconfirmed'
  const confidenceScore = extractionMetadata.extractionConfidenceScore ?? 75
  const ocrConfidence = extractionMetadata.ocrConfidence ?? 75
  const ingredientsRejectedCount = extractionMetadata.ingredientsRejectedCount ?? 0
  const ingredientsDetected = extractionMetadata.ingredientsDetected && ingredients.length > 0

  const isUnreliable = !ingredientsDetected || ingredients.length === 0 || confidenceScore <= 35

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
      // Always submit the COMPLETE confirmed ingredient list, not just visible rows
      const updatedData = {
        ...data,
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
        return { bg: 'bg-[#ECFDF5] dark:bg-emerald-950/60 text-[#047857] dark:text-[#34D399] border-emerald-200 dark:border-emerald-800', label: 'Verified' }
      case 'flagged':
        return { bg: 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800', label: 'Needs Review' }
      default:
        return { bg: 'bg-slate-100 dark:bg-[#1E293B] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-[#334155]', label: 'Identified' }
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
    <div className="space-y-5">

      {/* ── Unreliable / Front-Label Warning ── */}
      {isUnreliable && (
        <div className="p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex flex-col sm:flex-row items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-amber-200 dark:bg-amber-900 text-amber-900 dark:text-amber-100 flex items-center justify-center shrink-0 font-bold text-lg">
            📷
          </div>
          <div className="flex-1 space-y-2">
            <h3 className="font-bold text-amber-950 dark:text-amber-200 text-sm sm:text-base">
              No Ingredient List Detected on This Label
            </h3>
            <p className="text-xs sm:text-sm text-amber-900 dark:text-amber-300 leading-relaxed">
              This image looks like the front display or artwork. Please scan the <strong>back or side panel</strong> listing the ingredients, or enter them manually.
            </p>
            {ingredientsRejectedCount > 0 && (
              <p className="text-xs text-amber-800 dark:text-amber-400">
                Filtered out {ingredientsRejectedCount} non-ingredient marketing phrases.
              </p>
            )}
            <div className="pt-1 flex flex-wrap gap-2.5">
              {onStartOver && (
                <button onClick={onStartOver} className="btn-primary text-xs py-2 px-4">
                  Scan Back Panel
                </button>
              )}
              {onManualEntry && (
                <button onClick={onManualEntry} className="btn-secondary text-xs py-2 px-4">
                  Type Ingredients Manually
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Compact Product Header (Thumbnail + Name + Category + Image Quality) ── */}
      <div className="card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          {imagePreviewUrl && (
            <button
              type="button"
              onClick={() => setShowImageModal(true)}
              className="w-14 h-14 rounded-xl overflow-hidden border border-[#E2E8F0] dark:border-[#334155] shrink-0 hover:opacity-90 transition-opacity relative group"
              title="Click to preview full image"
            >
              <img src={imagePreviewUrl} alt="Label preview" className="w-full h-full object-cover" />
              <span className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-[10px] font-bold transition-opacity">
                View
              </span>
            </button>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-emerald-950/60 text-[#047857] dark:text-[#34D399] text-[11px] font-semibold border border-emerald-200 dark:border-emerald-800">
                {categoryLabel}
              </span>
              {qualityData?.qualityScore != null && (
                <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-[#1E293B] text-slate-600 dark:text-slate-300 text-[11px] font-medium">
                  Image Quality: {qualityData.qualityScore}%
                </span>
              )}
            </div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100 truncate mt-1">
              {productName}
            </h2>
            {product.brand && (
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{product.brand}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0 text-xs text-slate-500 dark:text-slate-400">
          <span><strong className="text-slate-900 dark:text-slate-100">{ingredients.length}</strong> ingredients</span>
          <span>·</span>
          <span>Label clarity: <strong className="text-slate-900 dark:text-slate-100">{ocrConfidence}%</strong></span>
        </div>
      </div>

      {/* ── Full-Width Ingredient Review Card ── */}
      <div className="card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Review Ingredients ({ingredients.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {uncertainCount > 0
                ? `${uncertainCount} item(s) highlighted for your review. Edit or remove anything inaccurate.`
                : 'Verify, edit, or add any ingredients before generating your personalized report.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsAdding(v => !v)}
            className="btn-ghost text-xs py-2 px-3.5 shrink-0 self-start sm:self-auto"
          >
            + Add Ingredient
          </button>
        </div>

        {/* Add Ingredient Inline Bar */}
        {isAdding && (
          <div className="flex flex-col sm:flex-row gap-2 p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#334155]">
            <input
              type="text"
              value={newIngredientName}
              onChange={e => setNewIngredientName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleAddIngredient()}
              placeholder="Enter ingredient name (e.g. Niacinamide)"
              className="flex-1 px-3 py-2 rounded-lg border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#111827] text-sm text-slate-900 dark:text-slate-100"
            />
            <div className="flex gap-2">
              <button type="button" onClick={handleAddIngredient} className="btn-primary text-xs py-2 px-4">
                Add
              </button>
              <button type="button" onClick={() => setIsAdding(false)} className="btn-secondary text-xs py-2 px-3">
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Search */}
        {ingredients.length > 0 && (
          <input
            type="text"
            value={ingredientFilter}
            onChange={e => setIngredientFilter(e.target.value)}
            placeholder="Search extracted ingredients…"
            className="w-full px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#1E293B] text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400"
          />
        )}

        {/* Compact Full-Width Ingredient Rows */}
        {displayedItems.length > 0 ? (
          <div className="divide-y divide-[#E2E8F0] dark:divide-[#334155] border border-[#E2E8F0] dark:border-[#334155] rounded-xl overflow-hidden">
            {displayedItems.map(({ item, originalIdx }) => {
              const badge = getStatusBadge(item.status)
              const isFlagged = item.status === 'flagged'
              const isEditing = editingIdx === originalIdx

              return (
                <div
                  key={`${item.name}-${originalIdx}`}
                  className={`flex items-center justify-between gap-3 px-4 py-2.5 text-sm ${
                    isFlagged
                      ? 'bg-amber-50/60 dark:bg-amber-950/30'
                      : 'bg-white dark:bg-[#111827]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 flex-1 min-w-0">
                    <span className="text-xs font-mono text-slate-400 w-5 shrink-0">{originalIdx + 1}.</span>
                    {isEditing ? (
                      <div className="flex items-center gap-2 flex-1">
                        <input
                          type="text"
                          value={editValue}
                          onChange={e => setEditValue(e.target.value)}
                          onKeyDown={e => e.key === 'Enter' && handleSaveEdit(originalIdx)}
                          className="flex-1 px-2.5 py-1 rounded-lg border border-[#10B981] bg-white dark:bg-[#1E293B] text-sm text-slate-900 dark:text-slate-100"
                          autoFocus
                        />
                        <button onClick={() => handleSaveEdit(originalIdx)} className="text-xs font-bold text-[#047857] dark:text-[#34D399]">
                          Save
                        </button>
                        <button onClick={() => setEditingIdx(null)} className="text-xs text-slate-500">
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 flex-wrap min-w-0">
                        <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {item.name}
                        </span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badge.bg}`}>
                          {badge.label}
                        </span>
                      </div>
                    )}
                  </div>

                  {!isEditing && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStartEdit(originalIdx, item.name)}
                        className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-[#047857] dark:hover:text-[#34D399] px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-[#1E293B]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemove(originalIdx)}
                        className="text-xs font-semibold text-slate-400 hover:text-red-600 dark:hover:text-red-400 px-2 py-1 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40"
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
          <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-4">
            No matching ingredients found.
          </p>
        )}

        {/* View More / Pagination */}
        {!ingredientFilter.trim() && indexedFiltered.length > INITIAL_VISIBLE && (
          <div className="text-center">
            <button
              type="button"
              onClick={() => setShowAll(prev => !prev)}
              className="text-xs font-bold text-[#047857] dark:text-[#34D399] hover:underline"
            >
              {showAll
                ? 'Show fewer ingredients'
                : `View all ${indexedFiltered.length} ingredients (${indexedFiltered.length - INITIAL_VISIBLE} more)`}
            </button>
          </div>
        )}
      </div>

      {/* ── Optional Expandable Sections (Full Label Text & Packaging Info) ── */}
      <div className="space-y-2.5">
        {rawText && (
          <details className="card py-3.5 px-5">
            <summary className="cursor-pointer text-xs font-bold text-slate-700 dark:text-slate-200 select-none">
              Full Label Text (Optional)
            </summary>
            <pre className="mt-3 p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#334155] text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap break-words font-mono max-h-48 overflow-y-auto">
              {rawText}
            </pre>
          </details>
        )}

        {(warnings.length > 0 || allergens.length > 0 || claims.length > 0 || usage.length > 0) && (
          <details className="card py-3.5 px-5">
            <summary className="cursor-pointer text-xs font-bold text-slate-700 dark:text-slate-200 select-none">
              Packaging Claims &amp; Warnings (Optional)
            </summary>
            <div className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-300">
              {allergens.length > 0 && <p><strong>Allergens:</strong> {allergens.join(', ')}</p>}
              {warnings.length > 0 && <p><strong>Warnings:</strong> {warnings.join('; ')}</p>}
              {claims.length > 0 && <p><strong>Packaging Claims:</strong> {claims.join('; ')}</p>}
              {usage.length > 0 && <p><strong>Usage:</strong> {usage.join('; ')}</p>}
            </div>
          </details>
        )}
      </div>

      {/* ── Confirmation & Analyze CTA ── */}
      <div className="card space-y-4">
        {!isUnreliable && (
          <label className="flex items-start gap-2.5 cursor-pointer text-xs text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={confirmProceed}
              onChange={e => setConfirmProceed(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-[#047857] focus:ring-[#10B981]"
            />
            <span>
              I have reviewed the complete list of <strong>{ingredients.length}</strong> ingredients and want to generate my personalized report.
            </span>
          </label>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 w-full sm:w-auto">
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
            className="btn-primary w-full sm:w-auto px-6 py-3"
          >
            Proceed to Full AI Analysis →
          </button>
        </div>
      </div>

      {/* Full Image Preview Modal */}
      {showImageModal && imagePreviewUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setShowImageModal(false)}
        >
          <div className="relative max-w-2xl w-full bg-white dark:bg-[#111827] rounded-2xl p-3" onClick={e => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setShowImageModal(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-black/60 text-white text-sm font-bold flex items-center justify-center"
            >
              ×
            </button>
            <img src={imagePreviewUrl} alt="Full product label" className="w-full max-h-[80vh] object-contain rounded-xl" />
          </div>
        </div>
      )}
    </div>
  )
}
