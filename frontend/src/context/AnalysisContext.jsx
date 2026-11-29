import { createContext, useContext, useState } from 'react'

const MAX_IMAGES = 4

/**
 * AnalysisContext
 * Holds the state for the active product analysis flow.
 * Supports 1 to 4 images of the same product while keeping single-image
 * `uploadedImage` and `imagePreviewUrl` properties backward-compatible.
 */
const AnalysisContext = createContext(null)

export function AnalysisProvider({ children }) {
  const [uploadedImages, setUploadedImages] = useState([]) // [{ id, file, previewUrl }]
  const [qualityResult, setQualityResult] = useState(null)
  const [ocrResult, setOcrResult] = useState(null)
  const [extractionResult, setExtractionResult] = useState(null)
  const [currentReport, setCurrentReport] = useState(null)
  const [selectedIngredient, setSelectedIngredient] = useState(null)

  // Backward-compatible primary image accessors
  const uploadedImage = uploadedImages[0]?.file || null
  const imagePreviewUrl = uploadedImages[0]?.previewUrl || null

  /**
   * setImageInput — replaces all images with a single File + previewUrl.
   * Preserves full backward compatibility with single-image & camera callers.
   */
  function setImageInput(file, previewUrl) {
    setQualityResult(null)
    setOcrResult(null)
    setExtractionResult(null)
    setUploadedImages(prev => {
      prev.forEach(item => {
        if (item.previewUrl && item.previewUrl !== previewUrl) {
          URL.revokeObjectURL(item.previewUrl)
        }
      })
      if (!file) return []
      return [{ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, file, previewUrl }]
    })
  }

  /**
   * addImageInputs — appends one or more { file, previewUrl } items up to MAX_IMAGES (4).
   */
  function addImageInputs(items = []) {
    if (!Array.isArray(items) || items.length === 0) return
    setQualityResult(null)
    setOcrResult(null)
    setExtractionResult(null)
    setUploadedImages(prev => {
      const remaining = Math.max(0, MAX_IMAGES - prev.length)
      const toAdd = items.slice(0, remaining).map(item => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file: item.file,
        previewUrl: item.previewUrl,
      }))
      // Revoke any excess preview URLs that won't be stored
      items.slice(remaining).forEach(item => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl)
      })
      return [...prev, ...toAdd]
    })
  }

  /**
   * removeImageInput — removes an image by index or id and revokes its blob URL.
   */
  function removeImageInput(indexOrId) {
    setQualityResult(null)
    setOcrResult(null)
    setExtractionResult(null)
    setUploadedImages(prev => {
      const next = prev.filter((item, idx) => {
        const match = typeof indexOrId === 'number' ? idx === indexOrId : item.id === indexOrId
        if (match && item.previewUrl) {
          URL.revokeObjectURL(item.previewUrl)
        }
        return !match
      })
      return next
    })
  }

  /**
   * clearImageInput — removes all selected images and revokes their blob URLs.
   */
  function clearImageInput() {
    setQualityResult(null)
    setOcrResult(null)
    setExtractionResult(null)
    setUploadedImages(prev => {
      prev.forEach(item => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl)
      })
      return []
    })
  }

  /**
   * resetAnalysis — full reset when the user starts a brand-new scan.
   */
  function resetAnalysis() {
    clearImageInput()
    setQualityResult(null)
    setOcrResult(null)
    setExtractionResult(null)
    setCurrentReport(null)
    setSelectedIngredient(null)
  }

  const value = {
    uploadedImages,
    uploadedImage,
    imagePreviewUrl,
    setImageInput,
    addImageInputs,
    removeImageInput,
    clearImageInput,
    setUploadedImage: (file) => setImageInput(file, file ? URL.createObjectURL(file) : null),
    qualityResult,
    setQualityResult,
    ocrResult,
    setOcrResult,
    extractionResult,
    setExtractionResult,
    currentReport,
    setCurrentReport,
    selectedIngredient,
    setSelectedIngredient,
    resetAnalysis,
  }

  return (
    <AnalysisContext.Provider value={value}>
      {children}
    </AnalysisContext.Provider>
  )
}

export function useAnalysis() {
  return useContext(AnalysisContext)
}
