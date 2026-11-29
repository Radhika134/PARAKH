const mongoose = require('mongoose');

const reportSchema = new mongoose.Schema({
  report_id: { type: String, required: true, unique: true, index: true },
  session_id: { type: String, required: true, index: true },
  user_id: { type: String, required: true, index: true },
  product_id: { type: String, default: null },
  analysis_timestamp: { type: Date, default: Date.now, index: true },
  product_summary: {
    product_name: { type: String, default: 'Unidentified Product' },
    brand: { type: String, default: null },
    category: { type: String, default: 'unknown' },
    identity_confirmed: { type: Boolean, default: true },
    total_ingredients: { type: Number, default: 0 },
    verification_status: { type: String, default: 'LABEL_VERIFIED' }
  },
  metrics: {
    ingredients_detected_count: { type: Number, default: 0 },
    confidence_score: { type: Number, default: 0 },
    evidence_sources_count: { type: Number, default: 0 },
    verification_status: { type: String, default: 'LABEL_VERIFIED' }
  },
  analysis_quality_indicator: {
    score: { type: Number, default: 0 },
    label: { type: String, default: 'Moderate Analysis Completeness' },
    description: { type: String, default: '' }
  },
  summary: { type: String, default: '' },
  personalized_assessment: {
    alignment_status: { type: String, default: 'GENERAL' },
    personalization_status: { type: String, default: 'GENERAL' },
    preferences_considered: [{ type: String }],
    headline: { type: String, default: '' },
    suitability_explanation: { type: String, default: '' },
    key_benefits: [{ type: String }],
    key_considerations: [{ type: String }]
  },
  ingredient_breakdown: {
    beneficial: [{ name: String, function: String, evidence_tag: String, evidenceIds: [String] }],
    sensitivities_allergens: [{ name: String, concern: String, evidence_tag: String, evidenceIds: [String] }],
    additives_preservatives: [{ name: String, purpose: String, evidence_tag: String, evidenceIds: [String], regulatory_limit: String }],
    all_ingredients: [{
      name: String,
      originalText: String,
      role: String,
      explanation: String,
      benefits: String,
      concerns: String,
      preference_relation: String,
      evidenceStatus: String,
      evidenceIds: [String],
      preferenceFlags: [String],
      uncertainties: [String]
    }]
  },
  personalized_insights: [{
    type: { type: String },
    matched_preference: { type: String },
    message: { type: String }
  }],
  evidence_citations: [{
    evidence_id: { type: String },
    authority: { type: String },
    source_name: { type: String },
    section: { type: String },
    year: { type: mongoose.Schema.Types.Mixed },
    url: { type: String, default: '' },
    quote: { type: String }
  }],
  uncertainty_declaration: { type: String, default: '' },
  disclaimer: {
    type: String,
    default: 'PARAKH provides informational product intelligence based on available public guidelines. It is not a medical diagnosis or treatment system.'
  },
  preferences_snapshot: { type: mongoose.Schema.Types.Mixed, default: null },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  image_url: { type: String, default: null }
});

// Compound Indexes: session_id + analysis_timestamp
reportSchema.index({ session_id: 1, analysis_timestamp: -1 });
reportSchema.index({ user_id: 1, analysis_timestamp: -1 });

module.exports = mongoose.model('Report', reportSchema);
