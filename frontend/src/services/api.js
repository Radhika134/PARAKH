import axios from 'axios'

/**
 * api.js — Axios REST client for PARAKH backend.
 *
 * Base URL: /api (proxied to http://localhost:5001 by Vite during dev)
 * All functions return the full Axios response data (not the response wrapper).
 */

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
  timeout: 75000,  // 75 seconds — accommodates cold-start OCR/RAG + AI retries
  headers: { 'Content-Type': 'application/json' },
})

const TRANSIENT_STATUS_CODES = new Set([502, 503, 504])
const MAX_GET_RETRIES = 2

export function isTransientBackendError(error) {
  if (!error) return false
  const status = error.response?.status
  if (TRANSIENT_STATUS_CODES.has(status)) return true
  if (!error.response && (error.code === 'ECONNABORTED' || error.code === 'ERR_NETWORK' || error.message === 'Network Error')) {
    return true
  }
  return false
}

function emitBackendEvent(name) {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(name))
  }
}

api.interceptors.response.use(
  (response) => {
    emitBackendEvent('parakh:backend-ready')
    return response
  },
  async (error) => {
    const config = error?.config || {}
    const method = (config.method || 'get').toLowerCase()

    if (isTransientBackendError(error)) {
      error.isColdStartError = true
      error.originalMessage = error.message
      error.userMessage = 'PARAKH services are starting up. Please try again in a moment.'
      error.message = error.userMessage

      if (!config._skipWakeEvent) {
        emitBackendEvent('parakh:backend-waking')
      }

      // Only retry safe, idempotent GET requests (never POST/PUT/PATCH/DELETE)
      const retryCount = config._retryCount || 0
      if (method === 'get' && !config._skipRetry && retryCount < MAX_GET_RETRIES) {
        config._retryCount = retryCount + 1
        const delayMs = 2000 * config._retryCount
        await new Promise((resolve) => setTimeout(resolve, delayMs))
        return api(config)
      }
    }

    return Promise.reject(error)
  }
)

/* ─── Health Check ─── */

/** Check if the backend Express server is running via the same-origin API. */
export async function getHealth(config = {}) {
  const res = await api.get('/health', {
    timeout: 15000,
    _skipRetry: true,
    _skipWakeEvent: true,
    ...config,
  })
  return res.data
}

/* ─── Phase 3: OCR + Quality Check ─── */

const MAX_SAFE_UPLOAD_BYTES = 3.2 * 1024 * 1024 // Stay safely under Vercel's 4.5 MB body limit
const MAX_OCR_DIMENSION = 3000

function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = (err) => {
      URL.revokeObjectURL(url)
      reject(err)
    }
    img.src = url
  })
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality)
  })
}

/**
 * Ensures uploaded label images stay within Vercel's 4.5 MB payload limit
 * while preserving high resolution (up to 3000px) for ingredient readability.
 * Files <= 3.2 MB are returned untouched.
 */
async function prepareImageForUpload(imageFile) {
  if (!imageFile || typeof document === 'undefined' || imageFile.size <= MAX_SAFE_UPLOAD_BYTES) {
    return imageFile
  }

  try {
    const img = await loadImageFromFile(imageFile)
    const maxDim = Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height)
    const scale = maxDim > MAX_OCR_DIMENSION ? MAX_OCR_DIMENSION / maxDim : 1
    const width = Math.max(1, Math.round((img.naturalWidth || img.width) * scale))
    const height = Math.max(1, Math.round((img.naturalHeight || img.height) * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return imageFile
    ctx.drawImage(img, 0, 0, width, height)

    const qualities = [0.92, 0.85, 0.78]
    for (const q of qualities) {
      const blob = await canvasToBlob(canvas, 'image/jpeg', q)
      if (blob && (blob.size <= MAX_SAFE_UPLOAD_BYTES || q === qualities[qualities.length - 1])) {
        const baseName = (imageFile.name || 'label').replace(/\.[^.]+$/, '')
        return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' })
      }
    }
  } catch {
    // Fall back to original file if browser canvas fails
  }
  return imageFile
}

/**
 * Run a 3-point image quality audit (blur, lighting, framing) on a product label.
 *
 * @param {File} imageFile — the File object from Dropzone or CameraScanner
 * @returns {Promise<QualityAuditResponse>} — { passed, quality_score, metrics, failure_reasons, temp_image_id }
 */
export async function checkImageQuality(imageFile) {
  const prepared = await prepareImageForUpload(imageFile)
  const formData = new FormData()
  formData.append('image', prepared, prepared.name)

  const res = await api.post('/v1/analyze/quality-check', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return res.data
}

/**
 * Extract text from a product label image using Tesseract.js.
 *
 * @param {File} imageFile — the File object from Dropzone or CameraScanner
 * @returns {Promise<OCRResult>} — { success, rawText, words, avgConfidence, wordCount, charCount }
 */
export async function extractOcrText(imageFile) {
  const prepared = await prepareImageForUpload(imageFile)
  const formData = new FormData()
  formData.append('image', prepared, prepared.name)

  const res = await api.post('/v1/analyze/ocr', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return res.data
}

/* ─── Phase 4: Category-Aware Product & Ingredient Extraction ─── */

/**
 * Extract category-aware product information and ingredient list from OCR result.
 *
 * @param {Object} ocrResult — the OCR result object containing rawText & avgConfidence
 * @returns {Promise<{ success: boolean, data: ExtractionResult }>}
 */
export async function extractProductInfo(ocrInput) {
  const payload = Array.isArray(ocrInput)
    ? { ocrResults: ocrInput }
    : { ocrResult: ocrInput }
  const res = await api.post('/v1/analyze/extract', payload)
  return res.data
}


/* ─── Phase 7: Gemini AI Analysis ─── */

/**
 * Run the full Phase 7 AI Analysis pipeline on a completed extraction result.
 *
 * @param {Object} extraction    — The extraction result from extractProductInfo()
 * @param {Object} [preferences] — User preferences from PreferenceContext (activeTags, etc.)
 * @param {string} [userId]      — Optional user ID for fetching stored preferences from DB
 * @returns {Promise<{ success: boolean, analysis: AnalysisReport, metadata: Object }>}
 */
export async function runAiAnalysis(extraction, preferences = {}, userId = null) {
  const res = await api.post('/v1/analyze/ai-analysis', { extraction, preferences, userId }, {
    timeout: 90000, // 90s — Gemini + RAG retrieval may take longer than the default
  })
  return res.data
}


/* ─── Report Endpoints ─── Phase 8 ─── */

/**
 * Save a verified Phase 7 analysis report to MongoDB.
 * @param {Object} reportData — Full Phase 7 response ({ success, analysis, metadata, analysis_id, verification_token })
 * @param {Object|null} [preferencesSnapshot] — User preferences at time of analysis
 * @param {string|null} [imageUrl] — Optional product image URL
 * @returns {Promise<{ success, report_id, isDuplicate, message, data }>}
 */
export async function saveReport(reportData, preferencesSnapshot = null, imageUrl = null) {
  const analysisId = reportData?.analysis_id
  const verificationToken = reportData?.verification_token
  const res = await api.post('/v1/reports', {
    report: reportData,
    analysis_id: analysisId,
    verification_token: verificationToken,
    preferencesSnapshot,
    imageUrl
  })
  return res.data
}

/**
 * Fetch a saved transparency report by its report_id.
 * @param {string} reportId
 * @returns {Promise<{ success, data: ReportDocument }>}
 */
export async function getReport(reportId) {
  const res = await api.get(`/v1/reports/${reportId}`)
  return res.data
}

/* ─── History Endpoints ─── Phase 8 ─── */

/**
 * Fetch the user's analysis history list with optional filters.
 * @param {Object} [params]
 * @param {string} [params.category] — 'all' | 'food' | 'skincare' | 'supplements'
 * @param {string} [params.search]   — Search term for product name or brand
 * @param {string} [params.sortBy]   — 'newest' | 'oldest' | 'az' | 'conf'
 * @returns {Promise<{ success, count, data: HistoryItem[] }>}
 */
export async function getHistory({ category = 'all', search = '', sortBy = 'newest' } = {}) {
  const res = await api.get('/v1/history', { params: { category, search, sortBy } })
  return res.data
}

/**
 * Delete a saved report and its history entry by report_id.
 * @param {string} reportId
 * @returns {Promise<{ success, report_id, message }>}
 */
export async function deleteHistoryItem(reportId) {
  const res = await api.delete(`/v1/reports/${reportId}`)
  return res.data
}

/* ─── Authentication & Preferences Endpoints ─── */

export async function signUp({ name, email, password }) {
  const res = await api.post('/v1/auth/signup', { name, email, password })
  return res.data
}

export async function signIn({ email, password }) {
  const res = await api.post('/v1/auth/signin', { email, password })
  return res.data
}

export async function logoutUser() {
  const res = await api.post('/v1/auth/logout')
  return res.data
}

export async function getCurrentUser() {
  const res = await api.get('/v1/auth/me')
  return res.data
}

export async function getUserPreferences() {
  const res = await api.get('/v1/preferences')
  return res.data
}

export async function saveUserPreferences(prefs) {
  const res = await api.put('/v1/preferences', prefs)
  return res.data
}

/* ─── Read-Only Admin Endpoints ─── */

export async function getAdminOverview() {
  const res = await api.get('/v1/admin/overview')
  return res.data
}

export async function getAdminUsers({ search = '', page = 1, limit = 10 } = {}) {
  const res = await api.get('/v1/admin/users', { params: { search, page, limit } })
  return res.data
}

export async function getAdminReports({ search = '', category = 'all', page = 1, limit = 10 } = {}) {
  const res = await api.get('/v1/admin/reports', { params: { search, category, page, limit } })
  return res.data
}

export default api
