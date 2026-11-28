const sharp = require('sharp');
const fs = require('fs');

const BACK_LABEL_IMAGE = 'C:/Users/HP/.gemini/antigravity/brain/b3fe9cc3-2d8a-434a-97b0-822141eb48ed/.user_uploaded/media_1795165944546_9aa1fbc0.jpg';

function evaluateLightingImproved(rawPixels, width, height, sharpnessScore) {
  const pixelCount = width * height;

  // 1. Global mean & stdDev
  let sum = 0;
  for (let i = 0; i < pixelCount; i++) sum += rawPixels[i];
  const globalMean = sum / pixelCount;

  let varSum = 0;
  for (let i = 0; i < pixelCount; i++) {
    const d = rawPixels[i] - globalMean;
    varSum += d * d;
  }
  const globalStdDev = Math.sqrt(varSum / pixelCount);

  // 2. Border analysis (outer 12% margin) to detect white padding/background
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

  // 3. Content (inner) region metrics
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

  // Saturated pixels in content area (> 252)
  let saturatedCount = 0;
  for (let y = by0; y < by1; y++) {
    for (let x = bx0; x < bx1; x++) {
      if (rawPixels[y * width + x] >= 252) saturatedCount++;
    }
  }
  const saturationRatio = contentCount > 0 ? saturatedCount / contentCount : 0;

  // Select effective metrics: if border is white background, use content metrics
  const effectiveMean   = hasWhiteBackgroundMargin ? contentMean : globalMean;
  const effectiveStdDev = hasWhiteBackgroundMargin ? contentStdDev : globalStdDev;

  let status = 'PASSED';
  let passed = true;
  let hasWarning = false;
  let message = 'Lighting and contrast are good.';

  // 4. Decision logic distinguishing white background from true glare
  if (effectiveMean < 30) {
    status = 'FAILED';
    passed = false;
    message = 'Image is too dark to read label text. Move to brighter lighting.';
  } else if (effectiveMean < 40) {
    status = 'WARNING';
    passed = true;
    hasWarning = true;
    message = 'Image is somewhat dark, but OCR will attempt contrast enhancement.';
  } else if (saturationRatio > 0.45 && effectiveStdDev < 25) {
    // True destructive glare: large washed out hotspot with flat contrast
    status = 'FAILED';
    passed = false;
    message = 'Severe reflective glare detected. Angle the camera away from direct light to avoid washed-out text.';
  } else if (effectiveMean > 240 && effectiveStdDev < 25) {
    // Overexposed and washed out
    status = 'FAILED';
    passed = false;
    message = 'Image is overexposed and washed out. Reduce lighting or move camera further away.';
  } else if (globalMean > 220 || effectiveMean > 225) {
    // High brightness, but contrast & sharpness are good -> White background or bright label
    if (effectiveStdDev >= 32 && sharpnessScore >= 100) {
      status = 'PASSED';
      passed = true;
      message = hasWhiteBackgroundMargin
        ? 'Lighting is good (high brightness due to white background margin; label contrast is strong).'
        : 'Lighting and contrast are good.';
    } else {
      status = 'WARNING';
      passed = true;
      hasWarning = true;
      message = 'High brightness detected. Text is readable, but review OCR output carefully.';
    }
  } else if (effectiveStdDev < 20) {
    status = 'FAILED';
    passed = false;
    message = 'Image has very low contrast. Text edges cannot be clearly distinguished.';
  } else if (effectiveStdDev < 35) {
    if (sharpnessScore >= 150) {
      status = 'WARNING';
      passed = true;
      hasWarning = true;
      message = 'Moderate contrast detected, but image is sharp. OCR can still be attempted.';
    } else {
      status = 'FAILED';
      passed = false;
      message = 'Low contrast and soft edges. Retake with better direct lighting.';
    }
  }

  return {
    globalMean: Math.round(globalMean * 100) / 100,
    globalStdDev: Math.round(globalStdDev * 100) / 100,
    contentMean: Math.round(contentMean * 100) / 100,
    contentStdDev: Math.round(contentStdDev * 100) / 100,
    effectiveMean: Math.round(effectiveMean * 100) / 100,
    effectiveStdDev: Math.round(effectiveStdDev * 100) / 100,
    hasWhiteBackgroundMargin,
    borderWhiteRatio: Math.round(borderWhiteRatio * 1000) / 10,
    saturationRatio: Math.round(saturationRatio * 1000) / 10,
    status,
    passed,
    hasWarning,
    message
  };
}

(async () => {
  const buf = fs.readFileSync(BACK_LABEL_IMAGE);
  const img = sharp(buf);
  const meta = await img.metadata();
  const raw = await img.grayscale().raw().toBuffer();

  const res = evaluateLightingImproved(raw, meta.width, meta.height, 948);
  console.log('Improved Lighting Result on Dot & Key Back Label:');
  console.log(JSON.stringify(res, null, 2));
})();
