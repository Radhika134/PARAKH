/**
 * history.js — Express router for History endpoints.
 *
 * Mounted at: /api/v1/history
 */

const express = require('express');
const router = express.Router();
const {
  getHistoryList,
  deleteReportHandler
} = require('../controllers/reportController');

// GET /api/v1/history — Retrieve analysis history list
router.get('/', getHistoryList);

// DELETE /api/v1/history/:id — Delete history entry and associated report
router.delete('/:id', deleteReportHandler);

module.exports = router;
