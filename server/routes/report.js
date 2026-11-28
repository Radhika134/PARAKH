/**
 * report.js — Express router for Report endpoints.
 *
 * Mounted at: /api/v1/reports
 */

const express = require('express');
const router = express.Router();
const {
  postSaveReport,
  getReport,
  getHistoryList,
  deleteReportHandler
} = require('../controllers/reportController');

// POST /api/v1/reports — Save verified report
router.post('/', postSaveReport);

// GET /api/v1/reports — Retrieve report history list
router.get('/', getHistoryList);

// GET /api/v1/reports/:id — Retrieve saved report by ID
router.get('/:id', getReport);

// DELETE /api/v1/reports/:id — Delete report and history entry
router.delete('/:id', deleteReportHandler);

module.exports = router;
