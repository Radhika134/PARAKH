/**
 * PARAKH — OCR Preprocessing Optimization Test
 * Tests multiple Sharp preprocessing strategies on the real back-panel image
 * to find the configuration that yields highest Tesseract confidence and accuracy.
 */

require('dotenv').config();
const { createWorker } = require('tesseract.js');
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const BACK_LABEL_IMAGE = 'C:/Users/HP/.gemini/antigravity/brain/b3fe9cc3-2d8a-434a-97b0-822141eb48ed/.user_uploaded/media_1795165944546_9aa1fbc0.jpg';

// Key ground truth words to check presence in OCR output
const KEY_WORDS = ['aqua', 'glycerin', 'ceramide', 'phenoxyethanol', 'hyaluronate', 'cyclopentasiloxane', 'dimethicone', 'stearate', 'tocopheryl', 'xanthan'];

function scoreOcr(text) {
  const lower = text.toLowerCase();
  let found = 0;
  for (const w of KEY_WORDS) {
    if (lower.includes(w)) found++;
  }
  return { keywordScore: found, total: KEY_WORDS.length };
}

async function runOcrWithPreprocess(label, preprocessBuffer, psm = 6) {
  const worker = await createWorker('eng', 1, { logger: () => {} });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: psm });
    const { data } = await worker.recognize(preprocessBuffer);
    const text = (data.text || '').trim();
    const confidence = Math.round(data.confidence || 0);
    const wordCount = text.split(/\s+/).filter(w => w.length > 0).length;
    const score = scoreOcr(text);
    console.log(`\n[${label}] PSM=${psm} | Conf=${confidence}% | Words=${wordCount} | Keywords=${score.keywordScore}/${score.total}`);
    console.log(`  Snippet: ${text.slice(0, 200).replace(/\n/g, ' ')}`);
    return { label, confidence, wordCount, keywordScore: score.keywordScore, text };
  } finally {
    await worker.terminate().catch(() => {});
  }
}

async function main() {
  console.log('╔══════════════════════════════════════════════════════════╗');
  console.log('║   PARAKH — OCR PREPROCESSING OPTIMIZATION TEST           ║');
  console.log('╚══════════════════════════════════════════════════════════╝\n');

  const imgBuf = fs.readFileSync(BACK_LABEL_IMAGE);
  const meta = await sharp(imgBuf).metadata();
  console.log(`Image dimensions: ${meta.width}x${meta.height}, format: ${meta.format}`);

  const results = [];

  // Strategy 1: Current approach (baseline)
  const s1 = await sharp(imgBuf)
    .resize(1200, null)
    .grayscale()
    .linear(1.4, -15)
    .sharpen({ sigma: 1.2 })
    .png()
    .toBuffer();
  results.push(await runOcrWithPreprocess('Current (baseline)', s1, 6));

  // Strategy 2: Higher resolution (2400px), less aggressive contrast
  const s2 = await sharp(imgBuf)
    .resize(2400, null)
    .grayscale()
    .linear(1.2, -8)
    .sharpen({ sigma: 0.8 })
    .png()
    .toBuffer();
  results.push(await runOcrWithPreprocess('2400px mild contrast', s2, 6));

  // Strategy 3: Native resolution, normalize, threshold (binarize)
  const s3 = await sharp(imgBuf)
    .grayscale()
    .normalise()
    .threshold(140)
    .png()
    .toBuffer();
  results.push(await runOcrWithPreprocess('Native res + threshold', s3, 6));

  // Strategy 4: 2400px + normalize + threshold
  const s4 = await sharp(imgBuf)
    .resize(2400, null)
    .grayscale()
    .normalise()
    .threshold(150)
    .png()
    .toBuffer();
  results.push(await runOcrWithPreprocess('2400px + threshold 150', s4, 6));

  // Strategy 5: 3000px + normalise + negate (white text on black background)
  const s5 = await sharp(imgBuf)
    .resize(3000, null)
    .grayscale()
    .normalise()
    .png()
    .toBuffer();
  results.push(await runOcrWithPreprocess('3000px + normalise only', s5, 6));

  // Strategy 6: 3000px + PSM 4 (single column variable text)
  results.push(await runOcrWithPreprocess('3000px PSM=4', s5, 4));

  // Strategy 7: Try PSM 11 (sparse text) on best so far
  results.push(await runOcrWithPreprocess('3000px PSM=11', s5, 11));

  // Strategy 8: 2400px with gamma
  const s8 = await sharp(imgBuf)
    .resize(2400, null)
    .grayscale()
    .gamma(2.2)
    .sharpen({ sigma: 1.5 })
    .png()
    .toBuffer();
  results.push(await runOcrWithPreprocess('2400px gamma+sharpen', s8, 6));

  // ── Summary ──────────────────────────────────────────────────────────────
  console.log('\n' + '='.repeat(60));
  console.log(' RESULTS SUMMARY (sorted by keyword score)');
  console.log('='.repeat(60));
  results.sort((a, b) => b.keywordScore - a.keywordScore || b.confidence - a.confidence);
  results.forEach((r, i) => {
    console.log(`  ${i + 1}. ${r.label}: Keywords=${r.keywordScore}/10, Conf=${r.confidence}%, Words=${r.wordCount}`);
  });

  const best = results[0];
  console.log(`\n✅ BEST STRATEGY: "${best.label}" — Keywords=${best.keywordScore}/10, Conf=${best.confidence}%`);
  console.log('\nFull best-strategy OCR output (first 1000 chars):');
  console.log(best.text.slice(0, 1000));

  // Save for reference
  fs.writeFileSync(
    path.join(__dirname, '../tests/ocrPreprocessResults.json'),
    JSON.stringify(results.map(r => ({ label: r.label, confidence: r.confidence, wordCount: r.wordCount, keywordScore: r.keywordScore, textSnippet: r.text.slice(0, 400) })), null, 2)
  );
  console.log('\n[OUTPUT] Results saved to tests/ocrPreprocessResults.json');
}

main().catch(console.error);
