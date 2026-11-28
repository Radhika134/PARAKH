/**
 * qualityService.js — Image Quality Audit for PARAKH
 *
 * Implements the 3-point quality audit defined in OCR_VISION_PIPELINE.md (Section 2)
 * using the `sharp` Node.js library (no Python required).
 *
 * Checks:
 *   1. Sharpness  — approximated via pixel variance (analogous to Laplacian variance)
 *   2. Lighting   — mean brightness, contrast (std dev), and glare analysis
 *   3. Framing    — checks image is large enough and not too small to contain a label
 *
 * Enhanced Quality Classification (Phase 8 Quality Fix):
 *   - Introduces three quality states:
 *       PASS:    Image suitable for OCR.
 *       WARNING: Minor recoverable issues (e.g. white background padding, slight shadow),
 *                OCR can still be attempted with pre-processing.
 *       FAIL:    Severely degraded image (unreadable blur, total darkness, blinding glare).
 *   - Region-Aware Lighting Evaluation:
 *       Detects white background margins (common in catalog/product photography) so
 *       surrounding white margins do NOT falsely trigger "reflective glare".
 *   - High average brightness alone is NEVER classified as glare if contrast and sharpness are high.
 */

const sharp = require('sharp');

// ── Quality Thresholds ────────────────────────────────────────────────────────
const BLUR_THRESHOLD_FAIL       = 80.0;    // variance below this → failed (unreadable blur)
const BLUR_THRESHOLD_ACCEPTABLE = 150.0;   // 80–150 → acceptable / warning; > 150 → sharp

const BRIGHTNESS_MIN_FAIL       = 30;      // below → under-exposed / pitch dark
const BRIGHTNESS_MIN_WARN       = 40;      // 30–40 → slightly dark (warning)

const CONTRAST_MIN_FAIL         = 20;      // std deviation below → flat / no text edges
const CONTRAST_MIN_WARN         = 35;      // 20–35 → moderate contrast (warning if sharp)

const MIN_IMAGE_DIMENSION       = 100;     // minimum width or height in pixels

// ── 1. Sharpness Check ─────────────────────────────────────────────────────────

/**
 * computeSharpness
 *
 * Evaluates image sharpness using pixel variance.
 *
 * @param {Buffer} rawPixels — grayscale raw pixel buffer
 * @param {number} width
 * @param {number} height
 * @returns {{ score: number, passed: boolean, status: 'PASSED'|'WARNING'|'FAILED', message: string }}
 */
function computeSharpness(rawPixels, width, height) {
  const pixelCount = width * height;

  let sum = 0;
  for (let i = 0; i < pixelCount; i++) sum += rawPixels[i];
  const mean = sum / pixelCount;

  let varianceSum = 0;
  for (let i = 0; i < pixelCount; i++) {
    const diff = rawPixels[i] - mean;
    varianceSum += diff * diff;
  }
  const variance = varianceSum / pixelCount;
  const score = Math.round(variance * 100) / 100;

  if (variance >= BLUR_THRESHOLD_ACCEPTABLE) {
    return {
      score,
      passed: true,
      status: 'PASSED',
      message: 'Image sharpness is excellent — clear text edges.',
    };
  }

  if (variance >= BLUR_THRESHOLD_FAIL) {
    return {
      score,
      passed: true,
      status: 'WARNING',
      message: 'Slight blur detected, but text edges appear recoverable for OCR.',
    };
  }

  return {
    score,
    passed: false,
    status: 'FAILED',
    message: 'Image is too blurry for reliable text recognition. Hold the camera steady and retake.',
  };
}

// ── 2. Lighting & Contrast Check (Region-Aware) ────────────────────────────────

/**
 * computeLighting
 *
 * Evaluates lighting, contrast, and true reflective glare.
 * Distinguishes white background margins from destructive specular glare.
 *
 * @param {Buffer} rawPixels — grayscale raw pixel buffer
 * @param {number} width
 * @param {number} height
 * @param {number} sharpnessScore
 * @returns {{ meanBrightness, stdDev, passed, status, message, details }}
 */
function computeLighting(rawPixels, width, height, sharpnessScore) {
  const pixelCount = width * height;

  // 1. Overall image mean & stdDev
  let sum = 0;
  for (let i = 0; i < pixelCount; i++) sum += rawPixels[i];
  const globalMean = sum / pixelCount;

  let varSum = 0;
  for (let i = 0; i < pixelCount; i++) {
    const d = rawPixels[i] - globalMean;
    varSum += d * d;
  }
  const globalStdDev = Math.sqrt(varSum / pixelCount);

  // 2. Border margin analysis (outer 12% perimeter)
  // Detects if the product is photographed against a white background/desk
  const bx0 = Math.floor(width * 0.12);
  const bx1 = Math.floor(width * 0.88);
  const by0 = Math.floor(height * 0.12);
  const by1 = Math.floor(height * 0.88);

  let borderWhiteCount = 0;
  let totalBorderCount = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x < bx0 || x > bx1 || y < by0 || y > by1) {
        totalBorderCount++;
        if (rawPixels[y * width + x] >= 240) borderWhiteCount++;
      }
    }
  }
  const borderWhiteRatio = totalBorderCount > 0 ? borderWhiteCount / totalBorderCount : 0;
  const hasWhiteBackgroundMargin = borderWhiteRatio > 0.40;

  // 3. Content (inner product) region metrics
  let contentSum = 0;
  let contentCount = 0;
  for (let y = by0; y < by1; y++) {
    for (let x = bx0; x < bx1; x++) {
      contentSum += rawPixels[y * width + x];
      contentCount++;
    }
  }
  const contentMean = contentCount > 0 ? contentSum / contentCount : globalMean;

  let contentVarSum = 0;
  for (let y = by0; y < by1; y++) {
    for (let x = bx0; x < bx1; x++) {
      const d = rawPixels[y * width + x] - contentMean;
      contentVarSum += d * d;
    }
  }
  const contentStdDev = contentCount > 0 ? Math.sqrt(contentVarSum / contentCount) : globalStdDev;

  // Saturated pixels in content area (> 252 indicates blown-out specular reflection)
  let saturatedCount = 0;
  for (let y = by0; y < by1; y++) {
    for (let x = bx0; x < bx1; x++) {
      if (rawPixels[y * width + x] >= 252) saturatedCount++;
    }
  }
  const saturationRatio = contentCount > 0 ? saturatedCount / contentCount : 0;

  // Effective metrics for decision: use content metrics if border is white background
  const effectiveMean   = hasWhiteBackgroundMargin ? contentMean : globalMean;
  const effectiveStdDev = hasWhiteBackgroundMargin ? contentStdDev : globalStdDev;

  let status = 'PASSED';
  let passed = true;
  let message = 'Lighting and contrast are good.';

  // ── Decision Tree ──

  // A. Too dark
  if (effectiveMean < BRIGHTNESS_MIN_FAIL) {
    status = 'FAILED';
    passed = false;
    message = 'Image is too dark to read label text. Move to a well-lit area or turn on lighting.';
  } else if (effectiveMean < BRIGHTNESS_MIN_WARN) {
    status = 'WARNING';
    passed = true;
    message = 'Image is somewhat dark. Contrast will be automatically adjusted for text extraction.';

  // B. Real reflective glare: localized washed-out blowout destroying contrast
  } else if (saturationRatio > 0.45 && effectiveStdDev < CONTRAST_MIN_FAIL) {
    status = 'FAILED';
    passed = false;
    message = 'Severe reflective glare detected. Direct light has washed out label text. Angle camera away from light.';

  // C. Extreme overexposure across the entire content area
  } else if (effectiveMean > 245 && effectiveStdDev < CONTRAST_MIN_FAIL) {
    status = 'FAILED';
    passed = false;
    message = 'Image is overexposed and washed out. Reduce lighting or increase distance.';

  // D. High brightness but with good contrast & sharpness (White background / light label)
  } else if (globalMean > 220 || effectiveMean > 220) {
    if (effectiveStdDev >= 30 && sharpnessScore >= 100) {
      status = 'PASSED';
      passed = true;
      message = hasWhiteBackgroundMargin
        ? 'Lighting is good (high brightness due to white background margin; label contrast is strong).'
        : 'Lighting and contrast are good.';
    } else if (effectiveStdDev >= 22) {
      status = 'WARNING';
      passed = true;
      message = 'High brightness detected. Text is legible, but review OCR output carefully.';
    } else {
      status = 'FAILED';
      passed = false;
      message = 'High brightness has reduced label contrast. Angle camera away from direct glare.';
    }

  // E. Low contrast
  } else if (effectiveStdDev < CONTRAST_MIN_FAIL) {
    status = 'FAILED';
    passed = false;
    message = 'Image has very low contrast. Text cannot be reliably separated from background.';
  } else if (effectiveStdDev < CONTRAST_MIN_WARN) {
    if (sharpnessScore >= 150) {
      status = 'WARNING';
      passed = true;
      message = 'Moderate contrast detected, but image is sharp. Text extraction can still proceed.';
    } else {
      status = 'FAILED';
      passed = false;
      message = 'Low contrast and soft edges. Retake with clearer direct lighting.';
    }
  }

  return {
    meanBrightness: Math.round(effectiveMean * 100) / 100,
    stdDev: Math.round(effectiveStdDev * 100) / 100,
    passed,
    status,
    message,
    details: {
      globalMean: Math.round(globalMean * 100) / 100,
      globalStdDev: Math.round(globalStdDev * 100) / 100,
      contentMean: Math.round(contentMean * 100) / 100,
      contentStdDev: Math.round(contentStdDev * 100) / 100,
      hasWhiteBackgroundMargin,
      borderWhiteRatio: Math.round(borderWhiteRatio * 1000) / 10,
      saturationRatio: Math.round(saturationRatio * 1000) / 10,
    }
  };
}

// ── 3. Framing Check ──────────────────────────────────────────────────────────

/**
 * computeFraming
 *
 * Verifies image dimensions.
 *
 * @param {number} width
 * @param {number} height
 * @returns {{ passed, status, width, height, message }}
 */
function computeFraming(width, height) {
  const passed = width >= MIN_IMAGE_DIMENSION && height >= MIN_IMAGE_DIMENSION;
  const isRecommended = width >= 600 && height >= 600;

  let status = 'PASSED';
  let message = 'Image dimensions are sufficient.';

  if (!passed) {
    status = 'FAILED';
    message = `Image is too small (${width}×${height}px). Minimum size is ${MIN_IMAGE_DIMENSION}×${MIN_IMAGE_DIMENSION}px.`;
  } else if (!isRecommended) {
    status = 'WARNING';
    message = `Image resolution is low (${width}×${height}px). Recommended size is at least 600×600px.`;
  }

  return {
    width,
    height,
    passed,
    status,
    message,
  };
}

// ── 4. Main Quality Audit ──────────────────────────────────────────────────────

/**
 * runQualityAudit
 *
 * Runs the enhanced 3-state quality audit on an image buffer.
 *
 * @param {Buffer} imageBuffer — raw image bytes
 * @returns {Promise<QualityAuditResult>}
 */
async function runQualityAudit(imageBuffer) {
  const image = sharp(imageBuffer);
  const metadata = await image.metadata();

  if (!metadata || !metadata.width || !metadata.height) {
    return {
      passed: false,
      overallStatus: 'FAIL',
      canProceedToOcr: false,
      hasWarning: false,
      qualityScore: 0,
      error: 'Could not read the image. The file may be corrupted or in an unsupported format.',
      failureReasons: ['Invalid or corrupted image file.'],
      warnings: [],
      suggestions: ['Please upload a valid JPG, PNG, or WEBP image.'],
      metrics: {},
    };
  }

  const { width, height } = metadata;

  // Convert to grayscale raw pixel buffer
  const rawPixels = await image
    .grayscale()
    .raw()
    .toBuffer();

  // Run checks
  const sharpness = computeSharpness(rawPixels, width, height);
  const lighting  = computeLighting(rawPixels, width, height, sharpness.score);
  const framing   = computeFraming(width, height);

  // ── Determine 3-state overall quality classification ──
  // PASS:    All checks PASSED
  // WARNING: At least one check has WARNING, and none FAILED
  // FAIL:    Any check FAILED
  const hasFail = sharpness.status === 'FAILED' || lighting.status === 'FAILED' || framing.status === 'FAILED';
  const hasWarn = sharpness.status === 'WARNING' || lighting.status === 'WARNING' || framing.status === 'WARNING';

  let overallStatus = 'PASS';
  if (hasFail) {
    overallStatus = 'FAIL';
  } else if (hasWarn) {
    overallStatus = 'WARNING';
  }

  const passed = overallStatus !== 'FAIL';
  const canProceedToOcr = passed; // Both PASS and WARNING can proceed to OCR

  // ── Score calculation (0–100) ──
  // Calibrated so that:
  //   PASS scores 85–100%
  //   WARNING scores 60–84%
  //   FAIL scores 0–59%
  const sharpnessNorm = Math.min(sharpness.score / BLUR_THRESHOLD_ACCEPTABLE, 1.0);
  const lightingNorm  = lighting.status === 'PASSED' ? 1.0 : (lighting.status === 'WARNING' ? 0.75 : 0.3);
  const framingNorm   = framing.status === 'PASSED' ? 1.0 : (framing.status === 'WARNING' ? 0.75 : 0.0);

  let rawScore = Math.round((sharpnessNorm * 0.45 + lightingNorm * 0.35 + framingNorm * 0.20) * 100);

  if (overallStatus === 'PASS') {
    rawScore = Math.max(85, Math.min(100, rawScore));
  } else if (overallStatus === 'WARNING') {
    rawScore = Math.max(65, Math.min(84, rawScore));
  } else {
    rawScore = Math.min(55, rawScore);
  }

  // Collect failure reasons & warnings
  const failureReasons = [];
  const warnings = [];

  if (sharpness.status === 'FAILED') failureReasons.push(sharpness.message);
  else if (sharpness.status === 'WARNING') warnings.push(sharpness.message);

  if (lighting.status === 'FAILED') failureReasons.push(lighting.message);
  else if (lighting.status === 'WARNING') warnings.push(lighting.message);

  if (framing.status === 'FAILED') failureReasons.push(framing.message);
  else if (framing.status === 'WARNING') warnings.push(framing.message);

  // Suggestions based on state
  const suggestions = [];
  if (overallStatus === 'WARNING') {
    suggestions.push('You can proceed to OCR — PARAKH will automatically enhance text edges and contrast.');
    suggestions.push('If results contain errors, you can edit them or crop the ingredient section.');
    suggestions.push('Alternatively, enter ingredients manually on the Paste tab.');
  } else if (overallStatus === 'FAIL') {
    if (sharpness.status === 'FAILED') suggestions.push('Hold the camera steady or rest the phone on a surface.');
    if (lighting.status === 'FAILED') suggestions.push('Angle the camera away from overhead lights to avoid reflective glare.');
    suggestions.push('You can also paste the ingredients manually on the Paste tab.');
  }

  return {
    passed,
    overallStatus,            // 'PASS' | 'WARNING' | 'FAIL'
    canProceedToOcr,          // true for PASS and WARNING
    hasWarning: hasWarn && !hasFail,
    qualityScore: rawScore,
    failureReasons,
    warnings,
    suggestions,
    imageWidth: width,
    imageHeight: height,
    metrics: {
      textClarity: {
        status:        sharpness.status, // 'PASSED' | 'WARNING' | 'FAILED'
        laplacianScore: sharpness.score,
        passed:        sharpness.status !== 'FAILED',
        message:       sharpness.message,
      },
      lightingContrast: {
        status:          lighting.status, // 'PASSED' | 'WARNING' | 'FAILED'
        meanBrightness:  lighting.meanBrightness,
        stdDev:          lighting.stdDev,
        passed:          lighting.status !== 'FAILED',
        message:         lighting.message,
        details:         lighting.details,
      },
      labelFraming: {
        status:  framing.status, // 'PASSED' | 'WARNING' | 'FAILED'
        width:   framing.width,
        height:  framing.height,
        passed:  framing.status !== 'FAILED',
        message: framing.message,
      },
    },
  };
}

module.exports = {
  runQualityAudit,
  computeSharpness,
  computeLighting,
  computeFraming,
};
