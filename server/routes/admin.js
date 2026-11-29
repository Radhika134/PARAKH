/**
 * admin.js — Read-Only Admin Dashboard API Routes for PARAKH
 *
 * All endpoints require authenticated ADMIN role via requireAdmin middleware.
 * Never exposes password hashes, tokens, private preferences, or sensitive report contents.
 *
 * Endpoints:
 *   GET /api/v1/admin/overview — Aggregated counts, 14-day registration trends, categories, recent users
 *   GET /api/v1/admin/users    — Searchable, paginated registered users with saved report counts
 *   GET /api/v1/admin/reports  — Searchable, category-filtered report metadata (non-sensitive summary only)
 */

const express = require('express');
const router = express.Router();

const User = require('../models/User');
const Report = require('../models/Report');
const { requireAdmin } = require('../middleware/adminMiddleware');

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

router.use(requireAdmin);

// GET /api/v1/admin/overview
router.get('/overview', async (req, res) => {
  try {
    const registeredFilter = { is_anonymous: false };

    const [totalUsers, totalReports, recentUsers, categoryAgg] = await Promise.all([
      User.countDocuments(registeredFilter),
      Report.countDocuments({}),
      User.find(registeredFilter)
        .select('user_id name email role created_at')
        .sort({ created_at: -1 })
        .limit(5)
        .lean(),
      Report.aggregate([
        {
          $group: {
            _id: { $toLower: { $ifNull: ['$product_summary.category', 'unknown'] } },
            count: { $sum: 1 }
          }
        },
        { $sort: { count: -1 } }
      ])
    ]);

    // 14-day registration trend (UTC dates)
    const today = new Date();
    today.setUTCHours(23, 59, 59, 999);
    const startDate = new Date(today);
    startDate.setUTCDate(startDate.getUTCDate() - 13);
    startDate.setUTCHours(0, 0, 0, 0);

    const trendAgg = await User.aggregate([
      {
        $match: {
          ...registeredFilter,
          created_at: { $gte: startDate, $lte: today }
        }
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$created_at' } },
          count: { $sum: 1 }
        }
      }
    ]);

    const trendMap = new Map(trendAgg.map(item => [item._id, item.count]));
    const registrationTrends = [];
    for (let i = 0; i < 14; i++) {
      const d = new Date(startDate);
      d.setUTCDate(startDate.getUTCDate() + i);
      const isoDate = d.toISOString().slice(0, 10);
      registrationTrends.push({
        date: isoDate,
        label: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }),
        count: trendMap.get(isoDate) || 0
      });
    }

    const categoryBreakdown = ['skincare', 'food', 'supplements', 'unknown'].map(cat => {
      const found = categoryAgg.find(c => c._id === cat);
      return { category: cat, count: found ? found.count : 0 };
    });

    return res.status(200).json({
      success: true,
      data: {
        totalUsers,
        totalReports,
        recentSignups14d: registrationTrends.reduce((sum, d) => sum + d.count, 0),
        recentUsers: recentUsers.map(u => ({
          user_id: u.user_id,
          name: u.name || 'Unnamed User',
          email: u.email,
          role: u.role || 'USER',
          created_at: u.created_at
        })),
        registrationTrends,
        categoryBreakdown
      }
    });
  } catch (err) {
    console.error('[admin] overview error:', err.message);
    return res.status(500).json({ error: true, message: 'Failed to load admin overview.' });
  }
});

// GET /api/v1/admin/users?search=&page=1&limit=10
router.get('/users', async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const query = { is_anonymous: false };
    if (search) {
      const safeRegex = { $regex: escapeRegex(search), $options: 'i' };
      query.$or = [{ name: safeRegex }, { email: safeRegex }];
    }

    const [total, users] = await Promise.all([
      User.countDocuments(query),
      User.find(query)
        .select('user_id name email role created_at last_active')
        .sort({ created_at: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
    ]);

    const userIds = users.map(u => u.user_id);
    const reportCounts = userIds.length > 0
      ? await Report.aggregate([
          { $match: { user_id: { $in: userIds } } },
          { $group: { _id: '$user_id', count: { $sum: 1 } } }
        ])
      : [];

    const countMap = new Map(reportCounts.map(r => [r._id, r.count]));
    const data = users.map(u => ({
      user_id: u.user_id,
      name: u.name || 'Unnamed User',
      email: u.email,
      role: u.role || 'USER',
      created_at: u.created_at,
      last_active: u.last_active,
      report_count: countMap.get(u.user_id) || 0
    }));

    return res.status(200).json({
      success: true,
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit))
      }
    });
  } catch (err) {
    console.error('[admin] users error:', err.message);
    return res.status(500).json({ error: true, message: 'Failed to load registered users.' });
  }
});

// GET /api/v1/admin/reports?search=&category=all&page=1&limit=10
router.get('/reports', async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim().toLowerCase() : 'all';

    const query = {};
    if (category && category !== 'all') {
      query['product_summary.category'] = category;
    }
    if (search) {
      const safeRegex = { $regex: escapeRegex(search), $options: 'i' };
      query.$or = [
        { 'product_summary.product_name': safeRegex },
        { 'product_summary.brand': safeRegex }
      ];
    }

    const [total, reports] = await Promise.all([
      Report.countDocuments(query),
      Report.find(query)
        .select('report_id product_summary.product_name product_summary.brand product_summary.category product_summary.total_ingredients analysis_timestamp')
        .sort({ analysis_timestamp: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
    ]);

    const data = reports.map(r => ({
      report_id: r.report_id,
      product_name: r.product_summary?.product_name || 'Unidentified Product',
      brand: r.product_summary?.brand || null,
      category: r.product_summary?.category || 'unknown',
      total_ingredients: r.product_summary?.total_ingredients || 0,
      created_at: r.analysis_timestamp
    }));

    return res.status(200).json({
      success: true,
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit))
      }
    });
  } catch (err) {
    console.error('[admin] reports error:', err.message);
    return res.status(500).json({ error: true, message: 'Failed to load reports.' });
  }
});

module.exports = router;
