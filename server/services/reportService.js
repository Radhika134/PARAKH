/**
 * reportService.js — Phase 8 Report Persistence & History Management Service
 *
 * Responsibilities:
 *   1. Save verified AI transparency reports and summary history records to MongoDB.
 *   2. Enforce strict server-managed session ownership (zero client-trust).
 *   3. Enforce server-side verification: unverified or tampered reports cannot be saved.
 *   4. Require active MongoDB connectivity for permanent persistence (503 on DB offline).
 *   5. Atomic rollback on partial database failures to prevent orphan history records.
 *   6. Provide robust search, category filtering, and sorting for Analysis History.
 */

const Report = require('../models/Report');
const AnalysisHistory = require('../models/AnalysisHistory');
const db = require('../config/db');
const analysisVerificationService = require('./ai/analysisVerificationService');

class ReportService {
  /**
   * Generates a stable unique ID with a human-readable prefix.
   * @param {string} prefix
   * @returns {string}
   */
  generateId(prefix = 'REP') {
    const timestamp = Date.now();
    const randomSuffix = Math.random().toString(36).substring(2, 8).toUpperCase();
    return `${prefix}-${timestamp}-${randomSuffix}`;
  }

  /**
   * Normalizes incoming report payload to conform to Report schema.
   *
   * @param {Object} rawData
   * @param {string} sessionId
   * @returns {Object}
   */
  normalizeReportPayload(rawData, sessionId) {
    if (!rawData || typeof rawData !== 'object') {
      const err = new Error('Invalid report payload: report data object is required.');
      err.code = 'ERR_INVALID_REPORT_PAYLOAD';
      err.statusCode = 400;
      throw err;
    }

    if (!sessionId || typeof sessionId !== 'string' || !sessionId.trim()) {
      const err = new Error('Authentication/Session error: valid server-managed session required.');
      err.code = 'ERR_UNAUTHORIZED_SESSION';
      err.statusCode = 401;
      throw err;
    }

    // Unwrap if wrapped in Phase 7 response shape { success: true, analysis: {...} }
    const analysis = rawData.analysis || rawData;

    const prodSummary = analysis.product_summary || {};
    const productName = (prodSummary.product_name || analysis.product_name || rawData.product_name || 'Extracted Product').trim();
    const brand = prodSummary.brand || analysis.brand || rawData.brand || null;
    const category = (prodSummary.category || analysis.category || rawData.category || 'unknown').toLowerCase();
    const totalIngredients = prodSummary.total_ingredients || analysis.ingredient_breakdown?.all_ingredients?.length || 0;
    const verificationStatus = prodSummary.verification_status || 'LABEL_VERIFIED';

    const confidenceScore = typeof analysis.confidence_score === 'number'
      ? analysis.confidence_score
      : (typeof rawData.confidence_score === 'number' ? rawData.confidence_score : 75);

    const qualityIndicator = analysis.analysis_quality_indicator || {
      score: confidenceScore,
      label: confidenceScore >= 80 ? 'High Analysis Completeness' : confidenceScore >= 55 ? 'Moderate Analysis Completeness' : 'Limited Verification Coverage',
      description: 'Indicates analysis completeness and verification coverage (OCR quality, evidence retrieval, and label structure), not product safety or medical certainty.'
    };

    const summary = typeof analysis.summary === 'string' && analysis.summary.trim()
      ? analysis.summary.trim()
      : 'Evidence-grounded product intelligence report based on label information and cited health agency monographs.';

    const breakdown = analysis.ingredient_breakdown || {};
    const beneficial = Array.isArray(breakdown.beneficial) ? breakdown.beneficial : [];
    const sensitivities = Array.isArray(breakdown.sensitivities_allergens) ? breakdown.sensitivities_allergens : [];
    const additives = Array.isArray(breakdown.additives_preservatives) ? breakdown.additives_preservatives : [];
    const allIngredients = Array.isArray(breakdown.all_ingredients) ? breakdown.all_ingredients : [];

    const insights = Array.isArray(analysis.personalized_insights) ? analysis.personalized_insights : [];
    const citations = Array.isArray(analysis.evidence_citations) ? analysis.evidence_citations : [];

    const uncertainty = typeof analysis.uncertainty_declaration === 'string'
      ? analysis.uncertainty_declaration
      : 'No major uncertainties identified.';

    const disclaimer = analysis.disclaimer || 'PARAKH provides informational product intelligence based on available public guidelines. It is not a medical diagnosis or treatment system.';

    const reportId = rawData.report_id || analysis.report_id || this.generateId('REP');

    return {
      report_id: reportId,
      session_id: sessionId,
      user_id: sessionId,
      product_id: rawData.product_id || null,
      analysis_timestamp: rawData.analysis_timestamp ? new Date(rawData.analysis_timestamp) : new Date(),
      product_summary: {
        product_name: productName,
        brand,
        category,
        identity_confirmed: typeof prodSummary.identity_confirmed === 'boolean' ? prodSummary.identity_confirmed : true,
        total_ingredients: totalIngredients || allIngredients.length,
        verification_status: verificationStatus
      },
      metrics: {
        ingredients_detected_count: allIngredients.length || totalIngredients,
        confidence_score: confidenceScore,
        evidence_sources_count: citations.length,
        verification_status: verificationStatus
      },
      analysis_quality_indicator: qualityIndicator,
      confidence_score: confidenceScore,
      summary,
      personalized_assessment: analysis.personalized_assessment || null,
      preferences_snapshot: analysis.preferences_snapshot || rawData.preferences_snapshot || null,
      ingredient_breakdown: {
        beneficial,
        sensitivities_allergens: sensitivities,
        additives_preservatives: additives,
        all_ingredients: allIngredients
      },
      personalized_insights: insights,
      evidence_citations: citations,
      uncertainty_declaration: uncertainty,
      disclaimer,
      preferences_snapshot: rawData.preferences_snapshot || analysis.preferences_snapshot || null,
      metadata: rawData.metadata || analysis.metadata || {},
      image_url: rawData.image_url || null
    };
  }

  /**
   * Persists a verified report and its corresponding history summary.
   *
   * @param {Object} params
   * @param {Object} params.reportData - Report or analysis object
   * @param {string} params.sessionId - Validated server session ID
   * @param {string} [params.analysisId] - Server-issued analysis ID
   * @param {string} [params.verificationToken] - Server-issued HMAC verification token
   * @param {string} [params.imageUrl] - Optional product image URL
   * @param {Object} [params.preferencesSnapshot] - User preferences snapshot
   * @returns {Promise<Object>}
   */
  async saveReport({
    reportData,
    sessionId,
    analysisId = null,
    verificationToken = null,
    imageUrl = null,
    preferencesSnapshot = null
  }) {
    if (!sessionId) {
      const err = new Error('Authentication error: valid server-managed session required.');
      err.code = 'ERR_UNAUTHORIZED_SESSION';
      err.statusCode = 401;
      throw err;
    }

    // 1. Verify that database is connected for permanent persistence
    if (!db.isDbConnected()) {
      const err = new Error('Unable to save your report right now. Please try again when the database is available.');
      err.code = 'ERR_DATABASE_UNAVAILABLE';
      err.statusCode = 503;
      throw err;
    }

    // 2. Validate report authenticity via analysisVerificationService
    const verification = analysisVerificationService.verifyReportForSave({
      analysisId,
      verificationToken,
      sessionId,
      reportData
    });

    if (!verification.isValid) {
      const err = new Error(verification.reason || 'Report cannot be saved: unverified or tampered report data.');
      err.code = 'ERR_UNVERIFIED_REPORT';
      err.statusCode = 403;
      throw err;
    }

    // Use verified data from the server's verification record
    const verifiedPayload = verification.verifiedData || reportData;
    const normalized = this.normalizeReportPayload(verifiedPayload, sessionId);

    if (imageUrl) normalized.image_url = imageUrl;
    if (preferencesSnapshot) normalized.preferences_snapshot = preferencesSnapshot;
    if (analysisId) {
      normalized.metadata = normalized.metadata || {};
      normalized.metadata.analysis_id = analysisId;
    }

    // 3. Deduplication check: if already saved in this session, return existing
    let existing = await Report.findOne({ report_id: normalized.report_id }).lean();
    if (!existing && analysisId) {
      existing = await Report.findOne({
        $or: [
          { session_id: sessionId, 'metadata.analysis_id': analysisId },
          { user_id: sessionId, 'metadata.analysis_id': analysisId }
        ]
      }).lean();
    }

    if (existing) {
      // Check ownership
      const existingOwner = existing.session_id || existing.user_id;
      if (existingOwner && existingOwner !== sessionId) {
        const err = new Error('Access denied: report ID conflict with another session.');
        err.code = 'ERR_UNAUTHORIZED_ACCESS';
        err.statusCode = 403;
        throw err;
      }
      return {
        success: true,
        report_id: existing.report_id,
        isDuplicate: true,
        message: 'Report is already saved.',
        data: existing
      };
    }

    // 4. Construct lightweight history entry
    const flaggedCount = normalized.personalized_insights.filter(i => i.type === 'WARNING').length
      + normalized.ingredient_breakdown.all_ingredients.filter(i => Array.isArray(i.preferenceFlags) && i.preferenceFlags.length > 0).length;

    const historyRecord = {
      history_id: this.generateId('HIST'),
      session_id: sessionId,
      user_id: sessionId,
      report_id: normalized.report_id,
      product_name: normalized.product_summary.product_name,
      brand: normalized.product_summary.brand || '',
      category: normalized.product_summary.category || 'unknown',
      confidence_score: normalized.confidence_score,
      quality_label: normalized.analysis_quality_indicator?.label || '',
      flagged_ingredients_count: Math.max(0, flaggedCount),
      thumbnail_url: normalized.image_url,
      analyzed_at: normalized.analysis_timestamp
    };

    // 5. Persist Report & AnalysisHistory atomically with rollback protection
    let createdReport;
    try {
      createdReport = await Report.create(normalized);
    } catch (createErr) {
      if (createErr.code === 11000) {
        const dup = await Report.findOne({ report_id: normalized.report_id }).lean();
        if (dup) {
          return {
            success: true,
            report_id: dup.report_id,
            isDuplicate: true,
            message: 'Report was already saved concurrently.',
            data: dup
          };
        }
      }
      throw createErr;
    }

    try {
      await AnalysisHistory.create(historyRecord);
    } catch (histErr) {
      // Rollback Report if History fails, ensuring no partial/orphan state
      console.error('[ReportService] History creation failed, rolling back report:', histErr.message);
      await Report.deleteOne({ report_id: normalized.report_id });
      throw histErr;
    }

    return {
      success: true,
      report_id: normalized.report_id,
      isDuplicate: false,
      message: 'Report saved successfully.',
      data: createdReport.toObject ? createdReport.toObject() : normalized
    };
  }

  /**
   * Retrieves a report by report_id with strict session ownership.
   *
   * @param {string} reportId
   * @param {string} sessionId
   * @param {boolean} [enforceOwnership=true]
   * @returns {Promise<Object|null>}
   */
  async getReportById(reportId, sessionId, enforceOwnership = true) {
    if (!reportId || typeof reportId !== 'string') {
      const err = new Error('Invalid report ID provided.');
      err.code = 'ERR_INVALID_REPORT_ID';
      err.statusCode = 400;
      throw err;
    }

    if (!db.isDbConnected()) {
      const err = new Error('Database is currently unavailable. Unable to retrieve report.');
      err.code = 'ERR_DATABASE_UNAVAILABLE';
      err.statusCode = 503;
      throw err;
    }

    const report = await Report.findOne({ report_id: reportId }).lean();
    if (!report) return null;

    // Enforce session ownership
    if (enforceOwnership) {
      const reportOwner = report.session_id || report.user_id;
      if (reportOwner && sessionId && reportOwner !== sessionId) {
        const err = new Error('Access denied: You do not have permission to view this report.');
        err.code = 'ERR_UNAUTHORIZED_ACCESS';
        err.statusCode = 403;
        throw err;
      }
    }

    return report;
  }

  /**
   * Retrieves Analysis History records for the session.
   *
   * @param {Object} params
   * @param {string} params.sessionId
   * @param {string} [params.category]
   * @param {string} [params.search]
   * @param {string} [params.sortBy]
   * @returns {Promise<Array>}
   */
  async getHistory({ sessionId, category = 'all', search = '', sortBy = 'newest' } = {}) {
    if (!sessionId) {
      return [];
    }

    if (!db.isDbConnected()) {
      const err = new Error('Database is currently unavailable. Unable to retrieve history.');
      err.code = 'ERR_DATABASE_UNAVAILABLE';
      err.statusCode = 503;
      throw err;
    }

    const query = {
      $or: [
        { session_id: sessionId },
        { user_id: sessionId }
      ]
    };

    if (category && category.toLowerCase() !== 'all') {
      query.category = category.toLowerCase();
    }

    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      query.$and = [
        { $or: [{ product_name: regex }, { brand: regex }] }
      ];
    }

    const sortMap = {
      newest: { analyzed_at: -1 },
      oldest: { analyzed_at: 1 },
      az:     { product_name: 1 },
      conf:   { confidence_score: -1 }
    };
    const sortCriteria = sortMap[sortBy] || { analyzed_at: -1 };

    const items = await AnalysisHistory.find(query).sort(sortCriteria).lean();
    return items;
  }

  /**
   * Deletes a report and its corresponding history entry with strict ownership check.
   *
   * @param {string} reportId
   * @param {string} sessionId
   * @returns {Promise<Object>}
   */
  async deleteReport(reportId, sessionId) {
    if (!reportId) {
      const err = new Error('Report ID is required for deletion.');
      err.code = 'ERR_INVALID_REPORT_ID';
      err.statusCode = 400;
      throw err;
    }

    if (!db.isDbConnected()) {
      const err = new Error('Database is currently unavailable. Unable to delete report.');
      err.code = 'ERR_DATABASE_UNAVAILABLE';
      err.statusCode = 503;
      throw err;
    }

    // Lookup report with ownership validation
    const report = await this.getReportById(reportId, sessionId, true);
    if (!report) {
      const err = new Error(`Report "${reportId}" not found.`);
      err.code = 'ERR_REPORT_NOT_FOUND';
      err.statusCode = 404;
      throw err;
    }

    await Report.deleteOne({ report_id: reportId });
    await AnalysisHistory.deleteMany({ report_id: reportId });

    return {
      success: true,
      report_id: reportId,
      message: 'Report and history record deleted successfully.'
    };
  }
}

const reportService = new ReportService();
module.exports = reportService;
