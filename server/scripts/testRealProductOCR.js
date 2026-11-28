/**
 * PARAKH — Real Product OCR & Extraction Test
 * Tests both front-label and back-panel images from Dot & Key moisturizer
 * and compares OCR output against manually verified ground truth.
 */

require('dotenv').config();
const path = require('path');
const fs = require('fs');
const { extractText } = require('../services/ocrService');
const { extractProductAndIngredients } = require('../services/extractionService');

// ─── Ground Truth ────────────────────────────────────────────────────────────
const GROUND_TRUTH_INGREDIENTS = [
  'Aqua',
  'Caprylic/Capric Triglyceride',
  'Glycerin',
  'Glyceryl Stearate',
  'PEG-100 Stearate',
  'Cetyl Alcohol',
  'Cetearyl Olivate',
  'Sorbitan Olivate',
  'Cyclopentasiloxane',
  'Dimethicone Crosspolymer',
  'Sodium Polyacrylate',
  'Dicaprylyl Carbonate',
  'Polyglyceryl-3 Caprate',
  'Dimethicone',
  'C14-22 Alcohols',
  'C12-20 Alkyl Glucoside',
  'Xylitylglucoside',
  'Anhydroxylitol',
  'Xylitol',
  'Stearic Acid',
  'Olea Europaea (Olive) Fruit Oil',
  'Simmondsia Chinensis (Jojoba) Seed Oil',
  'Laminaria Digitata Extract',
  'Hydrogenated Lecithin',
  'Cetyl-PG Hydroxyethyl Palmitamide',
  'Ceramide 1',
  'Ceramide 2',
  'Ceramide 3',
  'Ceramide 4',
  'Ceramide 6II',
  'Cholesterol',
  '1,2-hexanediol',
  'Sodium Hyaluronate',
  'Vaccinium Angustifolium (Blueberry) Fruit Extract',
  'Oryza Sativa (Rice) Extract',
  'Saccharomyces ferment lysate filtrate',
  'Citric acid',
  'Sodium Benzoate',
  'Potassium sorbate',
  'Polyglutamic Acid',
  'Lactobacillus',
  'Maltodextrin',
  'Tocopheryl Acetate',
  'Xanthan Gum',
  'Disodium EDTA',
  'Sodium Hydroxide',
  'BHT',
  'Phenoxyethanol',
  'Ethylhexylglycerin',
];

const FRONT_LABEL_IMAGE = 'C:/Users/HP/.gemini/antigravity/brain/b3fe9cc3-2d8a-434a-97b0-822141eb48ed/.user_uploaded/media_1795165955502_d3c870b0.jpg';
const BACK_LABEL_IMAGE  = 'C:/Users/HP/.gemini/antigravity/brain/b3fe9cc3-2d8a-434a-97b0-822141eb48ed/.user_uploaded/media_1795165944546_9aa1fbc0.jpg';

function normalize(str) {
  return str.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function calculateWER(reference, hypothesis) {
  const refWords = reference.toLowerCase().split(/\s+/);
  const hypWords = hypothesis.toLowerCase().split(/\s+/);
  // Simple WER: insertions + deletions + substitutions / total ref words
  let matches = 0;
  const refSet = new Set(refWords);
  for (const w of hypWords) {
    if (refSet.has(w)) matches++;
  }
  const errors = refWords.length - matches;
  return ((errors / refWords.length) * 100).toFixed(1);
}

function evaluateIngredientExtraction(detected, groundTruth) {
  const normalizedDetected = detected.map(d => normalize(d.name || d));
  const normalizedGT = groundTruth.map(normalize);

  let tp = 0, fp = 0, fn = 0;
  const matched = [];
  const missed = [];
  const extra = [];

  for (const gt of normalizedGT) {
    const found = normalizedDetected.some(d => d.includes(gt) || gt.includes(d));
    if (found) { tp++; matched.push(gt); }
    else { fn++; missed.push(gt); }
  }

  for (const det of normalizedDetected) {
    const valid = normalizedGT.some(gt => gt.includes(det) || det.includes(gt));
    if (!valid) { fp++; extra.push(det); }
  }

  const precision = tp / (tp + fp) || 0;
  const recall    = tp / (tp + fn) || 0;
  const f1        = precision + recall > 0
    ? (2 * precision * recall) / (precision + recall)
    : 0;

  return { tp, fp, fn, precision, recall, f1, matched, missed, extra };
}

async function readImageAsBuffer(imgPath) {
  return fs.readFileSync(imgPath);
}

async function runTest(label, imagePath, expectIngredients) {
  console.log(`\n${'='.repeat(60)}`);
  console.log(` TEST: ${label}`);
  console.log('='.repeat(60));

  const imageBuffer = await readImageAsBuffer(imagePath);

  console.log('\n[OCR] Running OCR with multi-PSM strategy...');
  const ocrResult = await extractText(imageBuffer);

  console.log(`[OCR] Success: ${ocrResult.success}`);
  console.log(`[OCR] Confidence: ${ocrResult.avgConfidence?.toFixed(1)}%`);
  console.log(`[OCR] PSM used: ${ocrResult.psm ?? 'N/A'}`);
  console.log(`[OCR] Word count: ${ocrResult.wordCount}`);
  if (ocrResult.error) console.log(`[OCR] Error: ${ocrResult.error}`);
  console.log(`[OCR] Raw text (first 600 chars):\n${ocrResult.rawText?.slice(0, 600)}...`);

  console.log('\n[EXTRACTION] Running extraction service...');
  const extracted = extractProductAndIngredients(ocrResult);

  console.log(`[EXTRACTION] Ingredients detected: ${extracted.ingredientsDetected}`);
  console.log(`[EXTRACTION] Status: ${extracted.ingredientsStatus}`);
  console.log(`[EXTRACTION] Ingredient count: ${extracted.ingredients?.length || 0}`);
  console.log(`[EXTRACTION] Product name: ${extracted.productName || 'N/A'}`);
  console.log(`[EXTRACTION] Brand: ${extracted.brand || 'N/A'}`);
  console.log(`[EXTRACTION] Category: ${extracted.category || 'N/A'}`);

  console.log(`[EXTRACTION] Ingredients detected: ${extracted.ingredientsDetected}`);
  console.log(`[EXTRACTION] Status: ${extracted.ingredientsStatus}`);
  console.log(`[EXTRACTION] Ingredient count: ${extracted.ingredients?.length || 0}`);
  console.log(`[EXTRACTION] Product name: ${extracted.productName || 'N/A'}`);
  console.log(`[EXTRACTION] Brand: ${extracted.brand || 'N/A'}`);
  console.log(`[EXTRACTION] Category: ${extracted.category || 'N/A'}`);

  if (extracted.ingredients?.length) {
    console.log('\n[EXTRACTION] Detected ingredients:');
    extracted.ingredients.forEach((ing, i) => {
      const name = ing.name || ing;
      const status = ing.status || 'unknown';
      const conf = ing.confidence ? `${(ing.confidence * 100).toFixed(0)}%` : 'N/A';
      console.log(`  ${i + 1}. ${name} [${status}] conf=${conf}`);
    });
  }

  if (expectIngredients) {
    console.log('\n[ACCURACY] Evaluating against ground truth...');
    const detectedNames = (extracted.ingredients || []).map(i => i.name || i);
    const eval_ = evaluateIngredientExtraction(detectedNames, GROUND_TRUTH_INGREDIENTS);

    console.log(`  True Positives:  ${eval_.tp} / ${GROUND_TRUTH_INGREDIENTS.length}`);
    console.log(`  False Positives: ${eval_.fp}`);
    console.log(`  False Negatives: ${eval_.fn}`);
    console.log(`  Precision:       ${(eval_.precision * 100).toFixed(1)}%`);
    console.log(`  Recall:          ${(eval_.recall * 100).toFixed(1)}%`);
    console.log(`  F1 Score:        ${(eval_.f1 * 100).toFixed(1)}%`);

    if (eval_.missed.length) {
      console.log(`\n  MISSED INGREDIENTS (${eval_.missed.length}):`);
      eval_.missed.forEach(m => console.log(`    ✗ ${m}`));
    }
    if (eval_.extra.length) {
      console.log(`\n  INCORRECTLY ADDED (${eval_.extra.length}):`);
      eval_.extra.forEach(e => console.log(`    + ${e}`));
    }

    // WER on raw OCR text vs ground truth text
    const gtText = GROUND_TRUTH_INGREDIENTS.join(' ');
    const wer = calculateWER(gtText, ocrResult.rawText || '');
    console.log(`\n  Word Error Rate (ingredient section): ~${wer}%`);

    return { ocrResult, extracted, accuracy: eval_ };
  }

  return { ocrResult, extracted };
}

async function main() {
  console.log('\n╔══════════════════════════════════════════════════════════╗');
  console.log('║   PARAKH — REAL PRODUCT OCR & EXTRACTION TEST            ║');
  console.log('║   Dot & Key Ceramides & Hyaluronic Barrier Repair         ║');
  console.log('╚══════════════════════════════════════════════════════════╝\n');

  let frontResult, backResult;

  try {
    // ── Test Case 1: Front Label ─────────────────────────────────────────────
    frontResult = await runTest(
      'TEST CASE 1 — FRONT LABEL (should NOT yield ingredient list)',
      FRONT_LABEL_IMAGE,
      false
    );

    const frontDetected = frontResult.extracted.extractionMetadata?.ingredientsDetected ??
                          frontResult.extracted.ingredientsDetected;
    const frontCount = frontResult.extracted.ingredients?.length || 0;
    const frontOk = !frontDetected || frontCount === 0;
    console.log(`\n[RESULT] Front label correctly handled: ${frontOk ? '✅ PASS' : '❌ FAIL'}`);
    if (!frontOk) {
      console.log('  FAIL: Front label yielded ingredients when it should not have.');
      console.log('  Ingredients wrongly extracted:', frontResult.extracted.ingredients?.map(i => i.name || i));
    }

  } catch (err) {
    console.error('[FRONT LABEL ERROR]', err.message);
  }

  try {
    // ── Test Case 2: Back Panel ──────────────────────────────────────────────
    backResult = await runTest(
      'TEST CASE 2 — BACK PANEL (should yield full ingredient list)',
      BACK_LABEL_IMAGE,
      true
    );

    const backDetected = backResult.extracted.extractionMetadata?.ingredientsDetected ??
                         backResult.extracted.ingredientsDetected;
    const backCount = backResult.extracted.ingredients?.length || 0;
    const backOk = backDetected && backCount >= 20;
    console.log(`\n[RESULT] Back panel extraction: ${backOk ? '✅ PASS' : '❌ FAIL'}`);
    if (!backOk) {
      console.log(`  FAIL: Only ${backCount} ingredients found (expected ≥20).`);
    }

  } catch (err) {
    console.error('[BACK PANEL ERROR]', err.message);
  }

  console.log('\n' + '='.repeat(60));
  console.log(' SUMMARY');
  console.log('='.repeat(60));
  const frontOk = !(frontResult?.extracted?.extractionMetadata?.ingredientsDetected ?? frontResult?.extracted?.ingredientsDetected) ||
                  (frontResult?.extracted?.ingredients?.length || 0) === 0;
  console.log('Front label — no-ingredient detection:', frontOk ? '✅ PASS' : '❌ FAIL');
  console.log('Back panel — ingredient count:', backResult?.extracted?.ingredients?.length || 0);
  if (backResult?.accuracy) {
    console.log('Back panel — Precision:', (backResult.accuracy.precision * 100).toFixed(1) + '%');
    console.log('Back panel — Recall:   ', (backResult.accuracy.recall * 100).toFixed(1) + '%');
    console.log('Back panel — F1:       ', (backResult.accuracy.f1 * 100).toFixed(1) + '%');
  }

  // Save full results to file for the audit report
  const outputPath = path.join(__dirname, '../tests/realProductOCRResults.json');
  fs.writeFileSync(outputPath, JSON.stringify({
    timestamp: new Date().toISOString(),
    frontLabel: {
      ocrConfidence: frontResult?.ocrResult?.avgConfidence,
      ingredientsDetected: frontResult?.extracted?.ingredientsDetected,
      ingredientCount: frontResult?.extracted?.ingredients?.length || 0,
      status: frontResult?.extracted?.ingredientsStatus,
      rawOcrSnippet: frontResult?.ocrResult?.rawText?.slice(0, 500),
    },
    backPanel: {
      ocrConfidence: backResult?.ocrResult?.avgConfidence,
      ingredientsDetected: backResult?.extracted?.ingredientsDetected,
      ingredientCount: backResult?.extracted?.ingredients?.length || 0,
      detectedIngredients: backResult?.extracted?.ingredients?.map(i => ({
        name: i.name || i,
        status: i.status,
        confidence: i.confidence,
      })),
      accuracy: backResult?.accuracy,
      rawOcrSnippet: backResult?.ocrResult?.rawText?.slice(0, 1000),
    },
    groundTruth: GROUND_TRUTH_INGREDIENTS,
  }, null, 2));
  console.log(`\n[OUTPUT] Full results saved to: ${outputPath}`);
}

main().catch(console.error);
