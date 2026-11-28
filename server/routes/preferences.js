/**
 * preferences.js — Per-Account User Preferences Routes for PARAKH
 *
 * Endpoints:
 *   GET /api/v1/preferences — Load preferences for current authenticated user/session
 *   PUT /api/v1/preferences — Save preferences for current authenticated user/session
 */

const express = require('express');
const router = express.Router();

const Preference = require('../models/Preference');
const { isDbConnected } = require('../config/db');

function cleanStringArray(arr) {
  if (!Array.isArray(arr)) return [];
  return Array.from(new Set(
    arr.filter(x => typeof x === 'string' && x.trim().length > 0).map(x => x.trim())
  ));
}

// GET /api/v1/preferences
router.get('/', async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(200).json({ success: true, data: null, offline: true });
    }
    const ownerId = req.ownerId || req.sessionId;
    const pref = await Preference.findOne({ user_id: ownerId }).lean();
    return res.status(200).json({
      success: true,
      data: pref || null
    });
  } catch (err) {
    console.error('[preferences] GET error:', err.message);
    return res.status(500).json({ error: true, message: 'Failed to load preferences.' });
  }
});

// PUT /api/v1/preferences
router.put('/', async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({
        error: true,
        code: 'ERR_DATABASE_UNAVAILABLE',
        message: 'Unable to save preferences right now. Database is unavailable.'
      });
    }

    const ownerId = req.ownerId || req.sessionId;
    const body = req.body || {};

    const update = {
      user_id: ownerId,
      skin_type: typeof body.skin_type === 'string' ? body.skin_type.trim() : '',
      skin_concerns: cleanStringArray(body.skin_concerns),
      sensitivities: cleanStringArray(body.sensitivities),
      dietary_preferences: cleanStringArray(body.dietary_preferences),
      allergies: cleanStringArray(body.allergies),
      avoid_ingredients: cleanStringArray(body.avoid_ingredients),
      health_goals: cleanStringArray(body.health_goals),
      updated_at: new Date()
    };

    const saved = await Preference.findOneAndUpdate(
      { user_id: ownerId },
      { $set: update },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).lean();

    return res.status(200).json({
      success: true,
      data: saved
    });
  } catch (err) {
    console.error('[preferences] PUT error:', err.message);
    return res.status(500).json({ error: true, message: 'Failed to save preferences.' });
  }
});

module.exports = router;
