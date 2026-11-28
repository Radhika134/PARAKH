/**
 * reportController.js — Express controller for Report and History endpoints.
 *
 * Handles:
 *   - POST   /api/v1/reports       — Save verified report (requires server verification & session)
 *   - GET    /api/v1/reports/:id   — Retrieve saved report (session-isolated)
 *   - GET    /api/v1/reports       — Retrieve user's report history
 *   - GET    /api/v1/history       — Retrieve user's report history (alias)
 *   - DELETE /api/v1/reports/:id   — Delete report (session-isolated)
 *   - DELETE /api/v1/history/:id   — Delete report (alias)
 */

const reportService = require('../services/reportService');

/**
 * POST /api/v1/reports
 * Saves a verified AI analysis report and creates its history record.
 */
async function postSaveReport(req, res) {
  try {
    const reportData = req.body?.report || req.body?.reportData || req.body;
    const sessionId = req.ownerId || req.sessionId;
    const analysisId = req.body?.analysis_id || req.body?.analysisId || reportData?.analysis_id;
    const verificationToken = req.body?.verification_token || req.body?.verificationToken || reportData?.verification_token;
    const imageUrl = req.body?.imageUrl || req.body?.imagePreviewUrl || null;
    const preferencesSnapshot = req.body?.preferencesSnapshot || req.body?.preferences || null;

    if (!reportData || typeof reportData !== 'object' || Object.keys(reportData).length === 0) {
      return res.status(400).json({
        error: true,
        code: 'ERR_MISSING_REPORT_DATA',
        message: 'Report data payload is required.',
        suggestion: 'Provide verified analysis report object in the request body.'
      });
    }

    if (!sessionId) {
      return res.status(401).json({
        error: true,
        code: 'ERR_NO_SESSION',
        message: 'Active session required to save a report.',
        suggestion: 'Ensure cookies are enabled in your browser.'
      });
    }

    const result = await reportService.saveReport({
      reportData,
      sessionId,
      analysisId,
      verificationToken,
      imageUrl,
      preferencesSnapshot
    });

    const statusCode = result.isDuplicate ? 200 : 201;
    return res.status(statusCode).json(result);

  } catch (err) {
    console.error('[reportController] postSaveReport error:', err.message);
    const statusCode = err.statusCode || 500;
    return res.status(statusCode).json({
      error: true,
      code: err.code || 'ERR_REPORT_SAVE_FAILED',
      message: err.message || 'Failed to save analysis report.',
      suggestion: err.code === 'ERR_DATABASE_UNAVAILABLE'
        ? 'Please try again when the database connection is restored.'
        : err.code === 'ERR_UNVERIFIED_REPORT'
        ? 'Only genuine, server-verified reports can be saved.'
        : 'Please verify the report data and try again.'
    });
  }
}

/**
 * GET /api/v1/reports/:id
 * Retrieves a single transparency report by its report_id.
 */
async function getReport(req, res) {
  try {
    const reportId = req.params.id;
    const sessionId = req.ownerId || req.sessionId;

    if (!reportId || reportId === 'undefined' || reportId === 'null') {
      return res.status(400).json({
        error: true,
        code: 'ERR_INVALID_REPORT_ID',
        message: 'A valid report ID is required in the path.',
        suggestion: 'Check the URL or return to history.'
      });
    }

    const report = await reportService.getReportById(reportId, sessionId, true);

    if (!report) {
      return res.status(404).json({
        error: true,
        code: 'ERR_REPORT_NOT_FOUND',
        message: `Report with ID "${reportId}" was not found.`,
        suggestion: 'The report may have been deleted or the ID may be invalid.'
      });
    }

    return res.status(200).json({
      success: true,
      data: report
    });

  } catch (err) {
    console.error('[reportController] getReport error:', err.message);
    const statusCode = err.statusCode || 500;
    return res.status(statusCode).json({
      error: true,
      code: err.code || 'ERR_REPORT_FETCH_FAILED',
      message: err.message || 'Failed to retrieve report.',
      suggestion: err.code === 'ERR_UNAUTHORIZED_ACCESS'
        ? 'You do not have permission to view this report.'
        : err.code === 'ERR_DATABASE_UNAVAILABLE'
        ? 'Database is temporarily unavailable. Please try again later.'
        : 'Please try again later.'
    });
  }
}

/**
 * GET /api/v1/history and GET /api/v1/reports
 * Retrieves analysis history summary cards for the active session.
 */
async function getHistoryList(req, res) {
  try {
    const sessionId = req.ownerId || req.sessionId;
    const category = req.query.category || 'all';
    const search = req.query.search || req.query.q || '';
    const sortBy = req.query.sortBy || req.query.sort || 'newest';

    const items = await reportService.getHistory({
      sessionId,
      category,
      search,
      sortBy
    });

    return res.status(200).json({
      success: true,
      count: items.length,
      data: items
    });

  } catch (err) {
    console.error('[reportController] getHistoryList error:', err.message);
    const statusCode = err.statusCode || 500;
    return res.status(statusCode).json({
      error: true,
      code: err.code || 'ERR_HISTORY_FETCH_FAILED',
      message: err.message || 'Failed to retrieve analysis history.',
      suggestion: err.code === 'ERR_DATABASE_UNAVAILABLE'
        ? 'Database is temporarily unavailable. Please try again later.'
        : 'Please try refreshing the page.'
    });
  }
}

/**
 * DELETE /api/v1/reports/:id and DELETE /api/v1/history/:id
 * Deletes a report and removes it from history with ownership check.
 */
async function deleteReportHandler(req, res) {
  try {
    const reportId = req.params.id;
    const sessionId = req.ownerId || req.sessionId;

    if (!reportId || reportId === 'undefined' || reportId === 'null') {
      return res.status(400).json({
        error: true,
        code: 'ERR_INVALID_REPORT_ID',
        message: 'A valid report ID is required for deletion.'
      });
    }

    const result = await reportService.deleteReport(reportId, sessionId);
    return res.status(200).json(result);

  } catch (err) {
    console.error('[reportController] deleteReportHandler error:', err.message);
    const statusCode = err.statusCode || 500;
    return res.status(statusCode).json({
      error: true,
      code: err.code || 'ERR_REPORT_DELETE_FAILED',
      message: err.message || 'Failed to delete report.',
      suggestion: err.code === 'ERR_UNAUTHORIZED_ACCESS'
        ? 'You do not have permission to delete this report.'
        : err.code === 'ERR_REPORT_NOT_FOUND'
        ? 'The report was already deleted or does not exist.'
        : 'Please verify permissions and try again.'
    });
  }
}

module.exports = {
  postSaveReport,
  getReport,
  getHistoryList,
  deleteReportHandler
};
