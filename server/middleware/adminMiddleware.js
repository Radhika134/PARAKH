/**
 * adminMiddleware.js — Server-Side Role Authorization for PARAKH Admin APIs
 *
 * Strictly derives identity from the HMAC-SHA256 signed HttpOnly auth cookie
 * (req.authUserId set by sessionMiddleware) and verifies role === 'ADMIN' in MongoDB.
 */

const User = require('../models/User');
const { isDbConnected } = require('../config/db');

async function requireAdmin(req, res, next) {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({
        error: true,
        code: 'ERR_DATABASE_UNAVAILABLE',
        message: 'Admin service unavailable while database is offline.'
      });
    }

    if (!req.authUserId) {
      return res.status(401).json({
        error: true,
        code: 'ERR_UNAUTHORIZED',
        message: 'Authentication required.'
      });
    }

    const user = await User.findOne({ user_id: req.authUserId })
      .select('user_id name email role is_anonymous')
      .lean();

    if (!user || user.is_anonymous || user.role !== 'ADMIN') {
      return res.status(403).json({
        error: true,
        code: 'ERR_FORBIDDEN',
        message: 'Administrator privileges are required to access this resource.'
      });
    }

    req.adminUser = user;
    return next();
  } catch (err) {
    console.error('[adminMiddleware] Authorization check failed:', err.message);
    return res.status(500).json({
      error: true,
      code: 'ERR_ADMIN_AUTH_FAILED',
      message: 'Failed to verify administrator privileges.'
    });
  }
}

module.exports = { requireAdmin };
