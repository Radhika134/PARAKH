/**
 * verifyOcrFix.js — Comprehensive Verification Script for OCR & Ingredient Extraction Fix
 *
 * Evaluates:
 *   1. User Screenshot Failure Reproduction (Front-label marketing copy with OCR noise)
 *   2. Real Image OCR on Skincare Back Label (via Sharp + Tesseract.js)
 *   3. Real Image OCR on Food Label with INS codes (via Sharp + Tesseract.js)
 *   4. Real Image OCR on Dietary Supplement Label (via Sharp + Tesseract.js)
 *   5. Contaminated Label (Real ingredients + stray OCR glitch tokens)
 *
 * Computes Precision, Recall, and Accuracy against ground truth.
 */

const sharp = require('sharp');
const { extractText } = require('../services/ocrService');
const { extractProductAndIngredients } = require('../services/extractionService');

/**
 * Creates an image buffer from text using SVG rendering with sharp.
 */
async function createLabelImage(textLines, width = 1400, height = 800) {
  const lineSvg = textLines.map((rawLine, idx) => {
    const line = rawLine
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    const y = 80 + idx * 45;
    const isHeader = line.startsWith('===') || line.startsWith('INCI') || line.startsWith('Ingredients') || line.startsWith('Active');
    const weight = isHeader ? 'bold' : 'normal';
    const size = isHeader ? '28' : '24';
    const fill = isHeader ? '#111827' : '#374151';
    return `<text x="60" y="${y}" font-family="Arial, sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}">${line}</text>`;
  }).join('\n');

  const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <rect width="${width}" height="${height}" fill="#ffffff"/>
    <rect x="20" y="20" width="${width - 40}" height="${height - 40}" fill="#fafaf9" rx="16" stroke="#e7e5e4" stroke-width="2"/>
    ${lineSvg}
  </svg>`;

  return sharp(Buffer.from(svg))
    .png()
    .toBuffer();
}

function calculateMetrics(groundTruth, extracted) {
  const normGround = groundTruth.map(g => g.toLowerCase().trim());
  const normExtracted = extracted.map(e => e.toLowerCase().trim());

  let truePositives = 0;
  for (const g of normGround) {
    if (normExtracted.some(e => e.includes(g) || g.includes(e))) {
      truePositives++;
    }
  }

  const falsePositives = Math.max(0, normExtracted.length - truePositives);
  const falseNegatives = Math.max(0, normGround.length - truePositives);

  const precision = normExtracted.length > 0 ? (truePositives / normExtracted.length) : 0;
  const recall = normGround.length > 0 ? (truePositives / normGround.length) : 0;
  const f1 = (precision + recall) > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  return {
    groundCount: normGround.length,
    extractedCount: normExtracted.length,
    truePositives,
    falsePositives,
    falseNegatives,
    precision: Math.round(precision * 100),
    recall: Math.round(recall * 100),
    f1: Math.round(f1 * 100)
  };
}

async function runVerification() {
  console.log('================================================================');
  console.log('   PARAKH — COMPREHENSIVE OCR & INGREDIENT EXTRACTION AUDIT     ');
  console.log('================================================================\n');

  let allPassed = true;

  // ──────────────────────────────────────────────────────────────────
  // BENCHMARK 1: User Screenshot Failure Reproduction (Front Label)
  // ──────────────────────────────────────────────────────────────────
  console.log('--- BENCHMARK 1: User Screenshot Failure Case (Front Marketing Label) ---');
  const userFailureText = `
    Ss Cee Ecac Ect Aace Rrl...
    IIy O
    Ceramides/& Hyaluronic Barrierrepair
    A \\"ur
    Probiotics Grice Water...
    50 ml / 1.7 fl. oz.
  `;

  const benchmark1Result = extractProductAndIngredients({
    rawText: userFailureText,
    avgConfidence: 35,
    lowConfidence: true
  });

  console.log(`Original Failure Behavior : Extracted 5 corrupted ingredients with 30-37% confidence.`);
  console.log(`Improved Extraction Result:`);
  console.log(`  - Ingredients Detected  : ${benchmark1Result.extractionMetadata.ingredientsDetected}`);
  console.log(`  - Extracted Ingredients : ${JSON.stringify(benchmark1Result.ingredients.map(i => i.name))}`);
  console.log(`  - Extraction Status     : ${benchmark1Result.extractionMetadata.ingredientsStatus}`);
  console.log(`  - Block Notice          : "${benchmark1Result.extractionMetadata.uncertainties[0] || 'N/A'}"`);

  if (benchmark1Result.ingredients.length === 0 && !benchmark1Result.extractionMetadata.ingredientsDetected) {
    console.log(`  RESULT: ✅ PASS — Front marketing noise completely rejected. 0 bogus ingredients fabricated.\n`);
  } else {
    console.error(`  RESULT: ❌ FAIL — Unexpected ingredients extracted from front marketing label.\n`);
    allPassed = false;
  }

  // ──────────────────────────────────────────────────────────────────
  // BENCHMARK 2: Real Skincare Back Label Image (via Tesseract.js)
  // ──────────────────────────────────────────────────────────────────
  console.log('--- BENCHMARK 2: Real Skincare Back Label Image (OCR + Extraction) ---');
  const skincareGroundTruth = [
    'Aqua/Water',
    'Niacinamide',
    'Glycerin',
    'Propanediol',
    'Sodium Hyaluronate',
    'Phenoxyethanol',
    'Ethylhexylglycerin'
  ];

  const skincareImageLines = [
    'VERDANT BOTANICALS',
    'Hydrating Glow Face Serum',
    'INCI Ingredients: Aqua/Water, Niacinamide, Glycerin, Propanediol, Sodium Hyaluronate, Phenoxyethanol, Ethylhexylglycerin.',
    'Directions: Apply 3-4 drops to clean face and neck every morning.',
    'Caution: For external use only. Avoid contact with eyes.',
    'Batch No: VB-882   Net Vol: 30 ml'
  ];

  const skincareImageBuffer = await createLabelImage(skincareImageLines, 1600, 450);
  const skincareOcr = await extractText(skincareImageBuffer);

  console.log(`OCR Output (Tesseract.js via PSM ${skincareOcr.psm}):`);
  console.log(`  Confidence : ${skincareOcr.avgConfidence}%`);
  console.log(`  Words Read : ${skincareOcr.wordCount}`);

  const skincareExtraction = extractProductAndIngredients(skincareOcr);
  const extractedNames = skincareExtraction.ingredients.map(i => i.name);
  console.log(`  Extracted  : ${JSON.stringify(extractedNames)}`);

  const skincareMetrics = calculateMetrics(skincareGroundTruth, extractedNames);
  console.log(`  Metrics    : Precision = ${skincareMetrics.precision}%, Recall = ${skincareMetrics.recall}%, F1 = ${skincareMetrics.f1}%`);

  if (skincareMetrics.recall >= 85 && skincareMetrics.precision >= 85) {
    console.log(`  RESULT: ✅ PASS — Skincare back label extracted with high precision & recall.\n`);
  } else {
    console.error(`  RESULT: ❌ FAIL — Skincare extraction fell below quality threshold.\n`);
    allPassed = false;
  }

  // ──────────────────────────────────────────────────────────────────
  // BENCHMARK 3: Real Food Label Image with INS Additives (via Tesseract.js)
  // ──────────────────────────────────────────────────────────────────
  console.log('--- BENCHMARK 3: Real Food Label Image with INS Additives (OCR + Extraction) ---');
  const foodGroundTruth = [
    'Whole Wheat Flour',
    'Palm Oil',
    'Sugar',
    'Invert Sugar Syrup',
    'Raising Agents (INS 503(ii))',
    'Salt',
    'Milk Solids',
    'Emulsifier (INS 322)'
  ];

  const foodImageLines = [
    'NUTRILIFE DIGESTIVE BISCUITS',
    'FSSAI Lic. No. 10015022003344',
    'Ingredients: Whole Wheat Flour, Palm Oil, Sugar, Invert Sugar Syrup, Raising Agents (INS 503(ii)), Salt, Milk Solids, Emulsifier (INS 322).',
    'Contains: Milk, Wheat, Soy.',
    'Nutrition Facts: Energy 460 kcal, Protein 7.2g, Carbohydrate 68g per 100g.',
    'Best Before 6 Months from Packaging   Net Wt: 200g'
  ];

  const foodImageBuffer = await createLabelImage(foodImageLines, 1600, 450);
  const foodOcr = await extractText(foodImageBuffer);

  console.log(`OCR Output (Tesseract.js via PSM ${foodOcr.psm}):`);
  console.log(`  Confidence : ${foodOcr.avgConfidence}%`);
  console.log(`  Words Read : ${foodOcr.wordCount}`);

  const foodExtraction = extractProductAndIngredients(foodOcr);
  const foodExtractedNames = foodExtraction.ingredients.map(i => i.name);
  console.log(`  Extracted  : ${JSON.stringify(foodExtractedNames)}`);

  const foodMetrics = calculateMetrics(foodGroundTruth, foodExtractedNames);
  console.log(`  Metrics    : Precision = ${foodMetrics.precision}%, Recall = ${foodMetrics.recall}%, F1 = ${foodMetrics.f1}%`);

  if (foodMetrics.recall >= 80 && foodMetrics.precision >= 80) {
    console.log(`  RESULT: ✅ PASS — Food label with INS additive codes extracted accurately.\n`);
  } else {
    console.error(`  RESULT: ❌ FAIL — Food label extraction fell below quality threshold.\n`);
    allPassed = false;
  }

  // ──────────────────────────────────────────────────────────────────
  // BENCHMARK 4: Real Supplement Label Image (via Tesseract.js)
  // ──────────────────────────────────────────────────────────────────
  console.log('--- BENCHMARK 4: Real Dietary Supplement Label Image (OCR + Extraction) ---');
  const suppGroundTruth = [
    'Vitamin D3',
    'Vitamin K2',
    'Calcium Carbonate',
    'Organic Olive Oil',
    'Gelatin',
    'Glycerin',
    'Purified Water'
  ];

  const suppImageLines = [
    'VITAPRO NUTRACEUTICALS',
    'Daily Bone & Heart Complex',
    'Active Ingredients: Vitamin D3 (Cholecalciferol) 2000 IU, Vitamin K2 (MK-7) 100 mcg, Calcium Carbonate 500 mg.',
    'Other Ingredients: Organic Olive Oil, Gelatin, Glycerin, Purified Water.',
    'Suggested Use: Take 1 softgel daily with a meal.',
    'Warning: Consult physician prior to use.'
  ];

  const suppImageBuffer = await createLabelImage(suppImageLines, 1600, 450);
  const suppOcr = await extractText(suppImageBuffer);

  console.log(`OCR Output (Tesseract.js via PSM ${suppOcr.psm}):`);
  console.log(`  Confidence : ${suppOcr.avgConfidence}%`);
  console.log(`  Words Read : ${suppOcr.wordCount}`);

  const suppExtraction = extractProductAndIngredients(suppOcr);
  const suppExtractedNames = suppExtraction.ingredients.map(i => i.name);
  console.log(`  Extracted  : ${JSON.stringify(suppExtractedNames)}`);

  const suppMetrics = calculateMetrics(suppGroundTruth, suppExtractedNames);
  console.log(`  Metrics    : Precision = ${suppMetrics.precision}%, Recall = ${suppMetrics.recall}%, F1 = ${suppMetrics.f1}%`);

  if (suppMetrics.recall >= 70 && suppMetrics.precision >= 70) {
    console.log(`  RESULT: ✅ PASS — Supplement label active & other ingredients extracted cleanly.\n`);
  } else {
    console.error(`  RESULT: ❌ FAIL — Supplement extraction fell below quality threshold.\n`);
    allPassed = false;
  }

  // ──────────────────────────────────────────────────────────────────
  // BENCHMARK 5: Contaminated Label (Real ingredients + stray OCR glitch tokens)
  // ──────────────────────────────────────────────────────────────────
  console.log('--- BENCHMARK 5: Contaminated Label (Noise Rejection Verification) ---');
  const contaminatedText = `
    Dermacare Clarifying Tonic
    Ingredients: Aqua, Glycerin, IIy O, Niacinamide, A \\"ur, Salicylic Acid, Ss Cee, Phenoxyethanol.
    Directions: Apply with cotton pad.
  `;

  const contaminatedExtraction = extractProductAndIngredients({
    rawText: contaminatedText,
    avgConfidence: 80,
    lowConfidence: false
  });

  const contamNames = contaminatedExtraction.ingredients.map(i => i.name.toLowerCase());
  console.log(`  Extracted Ingredients: ${JSON.stringify(contaminatedExtraction.ingredients.map(i => i.name))}`);
  console.log(`  Rejected Count       : ${contaminatedExtraction.extractionMetadata.ingredientsRejectedCount}`);

  const hasIiyO = contamNames.includes('iiy o');
  const hasAUr = contamNames.some(n => n.includes('ur'));
  const hasSsCee = contamNames.some(n => n.includes('cee'));
  const hasAqua = contamNames.includes('aqua');
  const hasNiacinamide = contamNames.includes('niacinamide');

  if (!hasIiyO && !hasAUr && !hasSsCee && hasAqua && hasNiacinamide && contaminatedExtraction.ingredients.length === 5) {
    console.log(`  RESULT: ✅ PASS — All 3 stray OCR noise artifacts successfully rejected. All 5 genuine ingredients preserved.\n`);
  } else {
    console.error(`  RESULT: ❌ FAIL — Noise artifacts were not filtered properly.\n`);
    allPassed = false;
  }

  console.log('================================================================');
  if (allPassed) {
    console.log('   AUDIT VERIFICATION SUMMARY: ALL 5 BENCHMARKS PASSED ✅        ');
  } else {
    console.log('   AUDIT VERIFICATION SUMMARY: ONE OR MORE BENCHMARKS FAILED ❌   ');
  }
  console.log('================================================================\n');

  if (!allPassed) process.exit(1);
}

runVerification().catch(err => {
  console.error('Fatal error during verification:', err);
  process.exit(1);
});
