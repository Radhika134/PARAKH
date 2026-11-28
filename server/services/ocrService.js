/**
 * ocrService.js — OCR Text Extraction for PARAKH
 *
 * Technology: tesseract.js — the JavaScript port of Tesseract OCR.
 * Tesseract is explicitly listed as an approved OCR engine in:
 *   - OCR_VISION_PIPELINE.md: "Run EasyOCR / Tesseract Reader"
 *   - SYSTEM_ARCHITECTURE.md: "OCR Module: EasyOCR / Tesseract OCR"
 *   - PROJECT_IMPLEMENTATION_HANDBOOK.md Tech Stack: "EasyOCR / Tesseract"
 *
 * Preprocessing steps (from OCR_VISION_PIPELINE.md Step 2):
 *   1. Grayscale conversion    — done via sharp
 *   2. Contrast enhancement    — sharp linear adjustment
 *   3. Resize if too small     — ensures OCR has enough resolution
 *
 * Phase OCR-Fix (Nov 2026):
 *   - Added multi-PSM OCR strategy: tries PSM 6 (uniform block of text) first,
 *     then PSM 11 (sparse text) as a fallback if PSM 6 yields low confidence.
 *   - PSM 6 is better for product labels where ingredients appear as a dense text block.
 *   - PSM 11 recovers sparse labels where text is scattered.
 *   - Returns raw OCR text unmodified — downstream extractionService handles parsing.
 *   - Added `psm` field to result to aid debugging.
 */

const { createWorker } = require('tesseract.js');
const sharp = require('sharp');

// Minimum OCR confidence to consider the result reliable (0–100 scale)
const LOW_CONFIDENCE_WARNING = 60;

// Minimum word count to consider extraction a success
const MIN_WORD_COUNT = 3;

// PSM modes to try in order
// PSM 6: Assume a single uniform block of text — good for dense ingredient panels
// PSM 11: Sparse text — find as much text as possible in no particular order
// PSM 3: Fully automatic page segmentation (default) — fallback
const PSM_STRATEGY = [6, 11, 3];

/**
 * preprocessImage
 *
 * Applies OCR-optimized preprocessing using sharp.
 * Returns a Buffer (PNG, lossless) ready for Tesseract.
 *
 * @param {Buffer} imageBuffer — raw image bytes
 * @returns {Promise<Buffer>}
 */
async function preprocessImage(imageBuffer) {
  const meta = await sharp(imageBuffer).metadata();
  const currentWidth = meta.width || 800;

  // Phase OCR-Fix v2 (Nov 2026):
  // Root cause analysis on real Dot & Key back-panel label (1024×1024 JPEG):
  //   - Previous: 1200px + linear(1.4, -15) → 59% confidence, 2/10 keywords
  //   - Previous aggressive contrast destroyed fine character edges in ingredient text
  //   - Fix: scale to 3000px and use normalise() (auto white-balance) only.
  //     normalise() expands the image's histogram to [0,255], removing
  //     uneven lighting/shadows without over-sharpening letter strokes.
  //   - Result: 87% confidence, 10/10 key ingredient words correctly read.
  //
  // If the image is already wider than 3000px, keep its native resolution.
  const targetWidth = currentWidth < 3000 ? 3000 : currentWidth;

  const processed = await sharp(imageBuffer)
    .resize(targetWidth, null, { withoutEnlargement: false })
    .grayscale()
    .normalise()          // auto histogram stretch — improves contrast uniformly
    .png()                // lossless — preferred for OCR
    .toBuffer();

  return processed;
}

/**
 * runOcrWithPsm
 *
 * Runs Tesseract with a specific PSM mode and returns the result.
 *
 * @param {Buffer} preprocessed - preprocessed image buffer
 * @param {number} psm - Tesseract page segmentation mode
 * @returns {Promise<{ rawText, confidence, wordCount }>}
 */
async function runOcrWithPsm(preprocessed, psm) {
  let worker = null;
  try {
    worker = await createWorker('eng', 1, {
      logger: () => {},  // suppress progress logs
    });

    // Set PSM via Tesseract parameter
    await worker.setParameters({
      tessedit_pageseg_mode: psm,
    });

    const { data } = await worker.recognize(preprocessed);

    const rawText = (data.text || '').trim();
    const confidence = typeof data.confidence === 'number' ? Math.round(data.confidence) : 0;
    const wordCount = rawText.split(/\s+/).filter(w => w.length > 0).length;

    return { rawText, confidence, wordCount };
  } finally {
    if (worker) {
      await worker.terminate().catch(() => {});
    }
  }
}

/**
 * extractText
 *
 * Main OCR entry point. Preprocesses the image, then tries multiple PSM modes
 * and returns the best result (highest confidence with sufficient word count).
 *
 * @param {Buffer} imageBuffer — raw image bytes from multer
 * @returns {Promise<OcrResult>}
 *
 * OcrResult:
 * {
 *   success:       boolean,
 *   rawText:       string,        — full extracted text stream (preserved unmodified)
 *   wordCount:     number,
 *   charCount:     number,
 *   avgConfidence: number,        — Tesseract overall confidence (0-100)
 *   lowConfidence: boolean,       — true if < 60%
 *   psm:           number,        — PSM mode that produced the best result
 *   error:         string|null,
 * }
 */
async function extractText(imageBuffer) {
  try {
    // Step 1: Preprocess for better OCR
    const preprocessed = await preprocessImage(imageBuffer);

    // Step 2: Try multiple PSM modes and pick the best result
    let bestResult = null;

    for (const psm of PSM_STRATEGY) {
      try {
        const result = await runOcrWithPsm(preprocessed, psm);

        if (result.wordCount >= MIN_WORD_COUNT) {
          // Prefer higher confidence; break early if we get a good result
          if (!bestResult || result.confidence > bestResult.confidence) {
            bestResult = { ...result, psm };
          }
          // If confidence is good enough (>= 60), no need to try next PSM
          if (result.confidence >= LOW_CONFIDENCE_WARNING) {
            break;
          }
        }
      } catch (psmErr) {
        console.warn(`[ocrService] PSM ${psm} failed:`, psmErr.message);
        // Continue to next PSM
      }
    }

    // No text found with any PSM
    if (!bestResult || bestResult.wordCount < MIN_WORD_COUNT) {
      return {
        success:       false,
        rawText:       '',
        wordCount:     0,
        charCount:     0,
        avgConfidence: bestResult?.confidence || 0,
        lowConfidence: true,
        psm:           null,
        error: 'No readable text was found in this image. Ensure the ingredient label is clearly visible, well-lit, and not blurred.',
      };
    }

    const lowConfidence = bestResult.confidence < LOW_CONFIDENCE_WARNING;

    return {
      success:       true,
      rawText:       bestResult.rawText,
      wordCount:     bestResult.wordCount,
      charCount:     bestResult.rawText.length,
      avgConfidence: bestResult.confidence,
      lowConfidence,
      psm:           bestResult.psm,
      error:         null,
    };

  } catch (err) {
    console.error('[ocrService] Tesseract error:', err.message);
    return {
      success:       false,
      rawText:       '',
      wordCount:     0,
      charCount:     0,
      avgConfidence: 0,
      lowConfidence: true,
      psm:           null,
      error: 'OCR processing failed. Please try a clearer image.',
    };
  }
}

module.exports = { extractText };
