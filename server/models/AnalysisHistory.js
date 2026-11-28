const mongoose = require('mongoose');

const analysisHistorySchema = new mongoose.Schema({
  history_id: { type: String, required: true, unique: true, index: true },
  session_id: { type: String, required: true, index: true },
  user_id: { type: String, required: true, index: true },
  report_id: { type: String, required: true, index: true },
  product_name: { type: String, required: true },
  brand: { type: String, default: '' },
  category: { type: String, default: 'unknown' },
  confidence_score: { type: Number, default: 0 },
  quality_label: { type: String, default: '' },
  flagged_ingredients_count: { type: Number, default: 0 },
  thumbnail_url: { type: String, default: null },
  analyzed_at: { type: Date, default: Date.now, index: true }
});

// Compound Indexes: session_id + analyzed_at
analysisHistorySchema.index({ session_id: 1, analyzed_at: -1 });
analysisHistorySchema.index({ user_id: 1, analyzed_at: -1 });

module.exports = mongoose.model('AnalysisHistory', analysisHistorySchema);
