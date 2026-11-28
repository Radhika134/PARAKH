require('dotenv').config();
const { extractText } = require('../services/ocrService');
const { isolateIngredientSection, extractProductAndIngredients } = require('../services/extractionService');
const fs = require('fs');

const BACK_LABEL_IMAGE = 'C:/Users/HP/.gemini/antigravity/brain/b3fe9cc3-2d8a-434a-97b0-822141eb48ed/.user_uploaded/media_1795165944546_9aa1fbc0.jpg';

(async () => {
  const imgBuf = fs.readFileSync(BACK_LABEL_IMAGE);
  const ocrResult = await extractText(imgBuf);

  console.log('=== FULL OCR TEXT ===');
  console.log(ocrResult.rawText);
  console.log('\n\n=== INGREDIENT SECTION ISOLATED ===');
  const section = isolateIngredientSection(ocrResult.rawText);
  console.log(section);

  console.log('\n\n=== FULL EXTRACTION ===');
  const result = extractProductAndIngredients(ocrResult);
  console.log('ingredientsDetected:', result.ingredientsDetected);
  console.log('count:', result.ingredients?.length);
  result.ingredients?.forEach((ing, i) => {
    console.log(`  ${i+1}. [${ing.status}] ${ing.name}`);
  });
})().catch(console.error);
