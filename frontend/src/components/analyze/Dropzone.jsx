import { useState, useRef, useCallback } from 'react'

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const ACCEPTED_EXTENSIONS = '.jpg,.jpeg,.png,.webp'
const MAX_SIZE_MB = 10
const MAX_SIZE_BYTES = MAX_SIZE_MB * 1024 * 1024

/**
 * Dropzone — Drag-and-drop + click-to-browse image picker.
 * Supports optional multi-image mode (up to maxFiles = 4) when `selectedFiles`
 * and `onFilesAdded` are provided, while preserving single-image props.
 */
function Dropzone({
  onFileSelected,
  selectedFile,
  previewUrl,
  onRemove,
  selectedFiles,
  onFilesAdded,
  onRemoveFile,
  onClearAll,
  maxFiles = 4,
}) {
  const [isDragOver, setIsDragOver] = useState(false)
  const [error, setError] = useState('')
  const fileInputRef = useRef(null)

  const isMultiMode = Array.isArray(selectedFiles) && typeof onFilesAdded === 'function'
  const currentCount = isMultiMode ? selectedFiles.length : (selectedFile ? 1 : 0)

  /* ── Validate and accept one or more File objects ── */
  const processFiles = useCallback((fileList) => {
    setError('')
    const files = Array.from(fileList || []).filter(Boolean)
    if (files.length === 0) return

    if (!isMultiMode) {
      const file = files[0]
      if (!ACCEPTED_TYPES.includes(file.type)) {
        setError('Only JPG, PNG, and WEBP images are accepted. Please choose a valid image file.')
        return
      }
      if (file.size > MAX_SIZE_BYTES) {
        setError(`File is too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Maximum allowed size is ${MAX_SIZE_MB} MB.`)
        return
      }
      onFileSelected?.(file, URL.createObjectURL(file))
      return
    }

    const remainingSlots = maxFiles - currentCount
    if (remainingSlots <= 0) {
      setError(`Maximum of ${maxFiles} product photos reached. Remove one to add another.`)
      return
    }

    const validItems = []
    const errors = []

    for (const file of files) {
      if (!ACCEPTED_TYPES.includes(file.type)) {
        errors.push(`"${file.name}" is not a JPG, PNG, or WEBP image.`)
        continue
      }
      if (file.size > MAX_SIZE_BYTES) {
        errors.push(`"${file.name}" exceeds ${MAX_SIZE_MB} MB.`)
        continue
      }
      if (validItems.length < remainingSlots) {
        validItems.push({ file, previewUrl: URL.createObjectURL(file) })
      }
    }

    if (files.length > remainingSlots && validItems.length === remainingSlots) {
      errors.push(`Only ${maxFiles} photos can be uploaded per product; extra files were skipped.`)
    }

    if (errors.length > 0) setError(errors[0])
    if (validItems.length > 0) onFilesAdded(validItems)
  }, [isMultiMode, maxFiles, currentCount, onFileSelected, onFilesAdded])

  function handleDragOver(e) {
    e.preventDefault()
    e.stopPropagation()
    setIsDragOver(true)
  }

  function handleDragLeave(e) {
    e.preventDefault()
    e.stopPropagation()
    setIsDragOver(false)
  }

  function handleDrop(e) {
    e.preventDefault()
    e.stopPropagation()
    setIsDragOver(false)
    processFiles(e.dataTransfer.files)
  }

  function handleInputChange(e) {
    processFiles(e.target.files)
    e.target.value = ''
  }

  function handleRemoveSingle(e) {
    e.stopPropagation()
    setError('')
    onRemove?.()
  }

  /* ── Multi-image preview strip (1–4 images) ── */
  if (isMultiMode && selectedFiles.length > 0) {
    const canAddMore = selectedFiles.length < maxFiles
    return (
      <div className="space-y-4">
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`rounded-2xl border-2 p-4 transition-all ${
            isDragOver ? 'border-brand-500 bg-brand-50/50' : 'border-brand-200 bg-slate-50/50'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-xs font-bold text-slate-800">
              Selected Product Photos ({selectedFiles.length}/{maxFiles})
            </span>
            <div className="flex items-center gap-3">
              {canAddMore && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs font-semibold text-brand-700 hover:text-brand-900 hover:underline"
                >
                  + Add Photo
                </button>
              )}
              {onClearAll && (
                <button
                  type="button"
                  onClick={() => { setError(''); onClearAll() }}
                  className="text-xs font-semibold text-red-500 hover:text-red-700"
                >
                  Clear All
                </button>
              )}
            </div>
          </div>

          <div className={`grid gap-3 ${selectedFiles.length === 1 ? 'grid-cols-1' : 'grid-cols-2 sm:grid-cols-4'}`}>
            {selectedFiles.map((item, idx) => (
              <div
                key={item.id || idx}
                className="relative rounded-xl overflow-hidden border border-slate-200 bg-white group"
              >
                <img
                  src={item.previewUrl}
                  alt={`Product label ${idx + 1}`}
                  className={`w-full object-contain bg-slate-50 ${selectedFiles.length === 1 ? 'max-h-64' : 'h-32 object-cover'}`}
                />
                <div className="px-2.5 py-2 border-t border-slate-100 flex items-center justify-between gap-1.5 bg-white">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-slate-800 truncate">{item.file?.name || `Photo ${idx + 1}`}</p>
                    <p className="text-[10px] text-slate-400">
                      {item.file ? `${(item.file.size / 1024).toFixed(0)} KB` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setError(''); onRemoveFile?.(item.id || idx) }}
                    className="text-[11px] font-semibold text-red-500 hover:text-red-700 px-1.5 py-0.5 rounded hover:bg-red-50 shrink-0"
                    aria-label={`Remove photo ${idx + 1}`}
                  >
                    Remove
                  </button>
                </div>
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-brand-900/85 text-white text-[10px] font-bold">
                  #{idx + 1}
                </span>
              </div>
            ))}

            {canAddMore && selectedFiles.length > 1 && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-full min-h-[130px] rounded-xl border-2 border-dashed border-brand-200 hover:border-brand-500 bg-white/70 hover:bg-brand-50/40 flex flex-col items-center justify-center gap-1.5 text-brand-800 text-xs font-semibold transition-colors p-3"
              >
                <span className="text-lg font-bold">+</span>
                <span>Add Photo</span>
                <span className="text-[10px] text-slate-400 font-normal">Front or back label</span>
              </button>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ACCEPTED_EXTENSIONS}
            className="hidden"
            onChange={handleInputChange}
          />
        </div>

        {error && (
          <div className="flex items-start gap-2.5 text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-4 py-3">
            <span>{error}</span>
          </div>
        )}

        <p className="text-center text-[11px] text-slate-400">
          Tip: You can add both the front label (for product &amp; brand name) and the back ingredient label (up to {maxFiles} photos).
        </p>
      </div>
    )
  }

  /* ── Single-image preview state (backward-compatible) ── */
  if (!isMultiMode && selectedFile && previewUrl) {
    return (
      <div className="space-y-4">
        <div className="relative rounded-2xl overflow-hidden border-2 border-brand-300 bg-brand-50/30 shadow-subtle">
          <img src={previewUrl} alt="Selected product label" className="w-full max-h-72 object-contain bg-slate-50" />
          <div className="absolute bottom-0 left-0 right-0 bg-white/95 backdrop-blur-sm border-t border-brand-100 px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-brand-100 flex items-center justify-center shrink-0">
                <svg className="w-4 h-4 text-brand-700" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800 truncate">{selectedFile.name}</p>
                <p className="text-[11px] text-slate-500">{(selectedFile.size / 1024).toFixed(0)} KB · {selectedFile.type.split('/')[1].toUpperCase()}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button type="button" onClick={() => fileInputRef.current?.click()} className="text-xs font-semibold text-brand-700 hover:text-brand-900 transition-colors px-3 py-1.5 rounded-lg hover:bg-brand-50">
                Replace
              </button>
              <button type="button" onClick={handleRemoveSingle} className="text-xs font-semibold text-red-500 hover:text-red-700 transition-colors px-3 py-1.5 rounded-lg hover:bg-red-50">
                Remove
              </button>
            </div>
          </div>
          <input ref={fileInputRef} type="file" accept={ACCEPTED_EXTENSIONS} className="hidden" onChange={handleInputChange} />
          <div className="absolute top-3 right-3 bg-brand-500 text-white text-[10px] font-bold px-2.5 py-1 rounded-full shadow flex items-center gap-1">
            <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24">
              <path d="M4.5 12.75l6 6 9-13.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Ready
          </div>
        </div>
      </div>
    )
  }

  /* ── Empty / drag-over state ── */
  return (
    <div className="space-y-3">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={e => e.key === 'Enter' && fileInputRef.current?.click()}
        aria-label="Upload product label images — click or drag and drop"
        className={`relative border-2 border-dashed rounded-2xl p-10 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-200 group select-none ${
          isDragOver
            ? 'border-brand-500 bg-brand-50/70 scale-[1.01] shadow-subtle'
            : 'border-brand-200 bg-brand-50/20 hover:bg-brand-50/40 hover:border-brand-400 hover:shadow-subtle'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple={isMultiMode}
          accept={ACCEPTED_EXTENSIONS}
          className="hidden"
          onChange={handleInputChange}
        />

        <div className={`w-14 h-14 rounded-full flex items-center justify-center mb-4 transition-all duration-200 ${
          isDragOver
            ? 'bg-brand-200 text-brand-800 scale-110'
            : 'bg-brand-100 text-brand-700 group-hover:scale-110 group-hover:bg-brand-200'
        }`}>
          {isDragOver ? (
            <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <path d="M19 14l-7 7m0 0l-7-7m7 7V3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
            <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </div>

        <h3 className="text-base font-bold text-slate-900 mb-1.5">
          {isDragOver ? 'Drop your photos here!' : isMultiMode ? 'Drop up to 4 label photos here' : 'Drop your label photo here'}
        </h3>

        <p className="text-xs text-slate-500 mb-5 leading-relaxed max-w-xs">
          Supports <strong>JPG, PNG, WEBP</strong> — up to {MAX_SIZE_MB} MB each<br />
          {isMultiMode
            ? 'Upload front & back labels together, or a single clear ingredient photo'
            : 'Works with flat labels, curved bottles, and folded packaging'}
        </p>

        <span className="inline-flex items-center gap-2 bg-brand-900 text-white text-xs font-bold px-5 py-2.5 rounded-full shadow-sm group-hover:bg-brand-800 transition-colors pointer-events-none">
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
            <path d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Browse Files
        </span>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-4 py-3">
          <svg className="w-4 h-4 shrink-0 mt-0.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>{error}</span>
        </div>
      )}

      <p className="text-center text-[11px] text-slate-400 font-medium">
        Supports food, cosmetics, supplements, and personal-care product labels.
      </p>
    </div>
  )
}

export default Dropzone
