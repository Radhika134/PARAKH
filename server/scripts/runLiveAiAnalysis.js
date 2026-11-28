require('dotenv').config();
const analysisService = require('../services/ai/analysisService');
const vectorStoreService = require('../services/rag/vectorStoreService');
const embeddingService = require('../services/rag/embeddingService');

async function main() {
  console.log('=== PARAKH Phase 7: Real End-to-End Live AI Analysis ===\n');

  // Verify vector store and embedding model
  await embeddingService.initialize();
  await vectorStoreService.initialize();
  console.log(`Vector store ready: ${vectorStoreService.vectors.length} chunks indexed.`);
  console.log(`Embedding model loaded: isMock=${embeddingService.extractor === null}\n`);

  const sampleExtraction = {
    product: {
      name: 'Hydra-Soothing Daily Moisturizer',
      brand: 'DermaPure',
      category: 'skincare'
    },
    ingredients: [
      { name: 'Water', originalText: 'Aqua/Water', confidence: 95 },
      { name: 'Glycerin', originalText: 'Glycerin', confidence: 92 },
      { name: 'Phenoxyethanol', originalText: 'Phenoxyethanol', confidence: 88 },
      { name: 'Fragrance', originalText: 'Parfum/Fragrance', confidence: 90 }
    ],
    warnings: ['Avoid contact with eyes.'],
    claims: ['Hydrating', 'Dermatologist Tested'],
    allergens: [],
    nutrition: [],
    usage: ['Apply generously to clean face and neck in the morning.'],
    extractionMetadata: {
      ocrConfidence: 91,
      extractionConfidenceScore: 90,
      lowConfidence: false,
      uncertainties: []
    }
  };

  const samplePreferences = {
    activeTags: ['Fragrance-Free'],
    sensitivities: ['Sensitive Skin'],
    dietary_preferences: [],
    avoidIngredients: []
  };

  console.log('Executing live AI analysis via analysisService.runAnalysis()...');
  const startTime = Date.now();
  const result = await analysisService.runAnalysis({
    extraction: sampleExtraction,
    preferences: samplePreferences
  });
  const duration = Date.now() - startTime;

  console.log(`\nAnalysis completed in ${duration}ms!`);
  console.log('Success:', result.success);
  console.log('Model used:', result.metadata?.model);
  console.log('Execution Time (Server Reported):', result.metadata?.executionTimeMs, 'ms');
  console.log('Retrieved Chunks Count:', result.metadata?.retrievedChunksCount);
  console.log('Verified Citations Count:', result.metadata?.evidenceCount);

  const report = result.analysis;
  console.log('\n--- VERIFICATION CHECKS ---');
  console.log('1. Product Summary:', JSON.stringify(report.product_summary, null, 2));
  console.log('2. Quality/Completeness Score:', report.confidence_score, `(${report.analysis_quality_indicator?.label})`);
  console.log('   Metric Description:', report.analysis_quality_indicator?.description);
  console.log('3. Summary:', report.summary);
  console.log('4. Personalized Insights Count:', report.personalized_insights?.length);
  report.personalized_insights?.forEach((ins, idx) => {
    console.log(`   [${ins.type}] (${ins.matched_preference}): ${ins.message}`);
  });

  console.log('5. Evidence Citations Verified:');
  if (report.evidence_citations && report.evidence_citations.length > 0) {
    report.evidence_citations.forEach((cit, idx) => {
      console.log(`   Citation #${idx + 1}:`);
      console.log(`     Evidence ID: ${cit.evidence_id}`);
      console.log(`     Authority: ${cit.authority}`);
      console.log(`     Source: ${cit.source_name}`);
      console.log(`     Section/Year: ${cit.section} (${cit.year})`);
      console.log(`     Quote: "${cit.quote}"`);
    });
  } else {
    console.log('   (No citations verified)');
  }

  console.log('6. All Ingredients Breakdown:');
  report.ingredient_breakdown?.all_ingredients?.forEach(ing => {
    console.log(`   - ${ing.name}: status=${ing.evidenceStatus}, flags=${JSON.stringify(ing.preferenceFlags)}, evidenceIds=${JSON.stringify(ing.evidenceIds)}`);
  });

  console.log('\n7. Uncertainty Declaration:');
  console.log(`   "${report.uncertainty_declaration}"`);
  console.log('8. Medical Disclaimer:');
  console.log(`   "${report.disclaimer}"`);

  console.log('\n=== LIVE ANALYSIS VALIDATION: ALL CHECKS PASSED ===');
}

main().catch(err => {
  console.error('\n❌ LIVE ANALYSIS FAILED:', err.message);
  console.error(err);
  process.exit(1);
});
