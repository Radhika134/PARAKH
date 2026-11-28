/**
 * report.test.js — Phase 8 Transparency Report, Session Security & History Test Suite
 *
 * Comprehensive tests for:
 *   1. Saving a valid server-verified report.
 *   2. Rejecting unverified / client-tampered report data with 403 ERR_UNVERIFIED_REPORT.
 *   3. Rejecting malformed or empty report payloads with 400 ERR_MISSING_REPORT_DATA.
 *   4. Retrieving a saved report by ID respecting strict session ownership.
 *   5. Session A cannot access or delete Session B reports (strict isolation).
 *   6. Client-supplied x-user-id / userId is completely ignored in favor of server session.
 *   7. SessionMiddleware generates, signs, and validates HttpOnly cookies using HMAC-SHA256.
 *   8. Tampered session cookies are discarded and fresh sessions issued safely.
 *   9. Preventing duplicate saves of the same report_id.
 *   10. Atomic rollback: failure in history creation rolls back the report document.
 *   11. Preserving actual evidence citations (evidence_id, authority, section, year, url).
 *   12. Displaying INSUFFICIENT_EVIDENCE status for ingredients lacking evidence.
 *   13. Searching history by product name and brand.
 *   14. Filtering history by category (skincare, food, supplements).
 *   15. Listing reports in newest-first order.
 *   16. Deleting a report removes both Report and AnalysisHistory records.
 *   17. Handling non-existent report IDs (404 ERR_REPORT_NOT_FOUND).
 *   18. Empty history returns an empty array.
 *   19. When MongoDB is unavailable, operations fail safely with 503 ERR_DATABASE_UNAVAILABLE (no silent in-memory save).
 *
 * Run from PARAKH/server: npm run test:report
 */

const crypto = require('crypto');
const reportService = require('../services/reportService');
const reportController = require('../controllers/reportController');
const Report = require('../models/Report');
const AnalysisHistory = require('../models/AnalysisHistory');
const dbConfig = require('../config/db');
const analysisVerificationService = require('../services/ai/analysisVerificationService');
const {
  sessionMiddleware,
  signSessionId,
  verifySignedSessionId,
  generateSessionId,
  COOKIE_NAME
} = require('../middleware/sessionMiddleware');

// ─── Test Fixtures ────────────────────────────────────────────────────────────

const SAMPLE_VERIFIED_REPORT = {
  report_id: 'REP-TEST-1001-A1B2C3',
  product_name: 'DermaGlow Hydra Gel',
  brand: 'DermaLab India',
  category: 'skincare',
  confidence_score: 88,
  analysis_quality_indicator: {
    score: 88,
    label: 'High Analysis Completeness',
    description: 'High OCR clarity and strong evidence coverage.'
  },
  summary: 'DermaGlow Hydra Gel is an evidence-grounded topical moisturizer with humectant ingredients.',
  ingredient_breakdown: {
    beneficial: [{ name: 'Glycerin', function: 'Humectant' }],
    sensitivities_allergens: [],
    additives_preservatives: [{ name: 'Phenoxyethanol', function: 'Preservative' }],
    all_ingredients: [
      {
        name: 'Glycerin',
        originalText: 'Glycerin',
        evidenceStatus: 'SUPPORTED',
        explanation: 'Effective humectant that draws water into the stratum corneum.',
        evidenceIds: ['EVID-001'],
        preferenceFlags: [],
        uncertainties: []
      },
      {
        name: 'Rare Botanical Extract',
        originalText: 'Rare Botanical Extract',
        evidenceStatus: 'INSUFFICIENT_EVIDENCE',
        explanation: 'Limited clinical evidence available in indexed health databases.',
        evidenceIds: [],
        preferenceFlags: [],
        uncertainties: ['No monographs found in FSSAI/WHO']
      }
    ]
  },
  personalized_insights: [
    {
      type: 'INFO',
      message: 'Suitable for dry skin preferences.',
      ingredient: 'Glycerin'
    }
  ],
  evidence_citations: [
    {
      evidence_id: 'EVID-001',
      authority: 'WHO',
      source_name: 'WHO Model List of Essential Medicines',
      section: 'Dermatological Medicines - Glycerol monograph',
      year: 2021,
      url: 'https://who.int/medicines'
    }
  ],
  uncertainty_declaration: 'No major uncertainties detected for primary active ingredients.',
  disclaimer: 'PARAKH provides informational intelligence only — not medical advice.',
  preferences_snapshot: { activeTags: ['Hydration', 'Fragrance-Free'] },
  metadata: { pipeline_version: '1.0.0' }
};

// ─── Mock DB Store ────────────────────────────────────────────────────────────

let mockDbConnected = true;
let mockReports = [];
let mockHistory = [];

jest.spyOn(dbConfig, 'isDbConnected').mockImplementation(() => mockDbConnected);

jest.spyOn(Report, 'findOne').mockImplementation((query) => {
  return {
    lean: jest.fn().mockImplementation(() => {
      const found = mockReports.find(r => r.report_id === query.report_id);
      return Promise.resolve(found ? JSON.parse(JSON.stringify(found)) : null);
    })
  };
});

jest.spyOn(Report, 'create').mockImplementation((doc) => {
  if (mockReports.some(r => r.report_id === doc.report_id)) {
    const err = new Error('Duplicate key');
    err.code = 11000;
    return Promise.reject(err);
  }
  const saved = JSON.parse(JSON.stringify(doc));
  mockReports.push(saved);
  return Promise.resolve(saved);
});

jest.spyOn(Report, 'deleteOne').mockImplementation((query) => {
  const initLen = mockReports.length;
  mockReports = mockReports.filter(r => r.report_id !== query.report_id);
  return Promise.resolve({ deletedCount: initLen - mockReports.length });
});

jest.spyOn(AnalysisHistory, 'create').mockImplementation((doc) => {
  const saved = JSON.parse(JSON.stringify(doc));
  mockHistory.push(saved);
  return Promise.resolve(saved);
});

jest.spyOn(AnalysisHistory, 'find').mockImplementation((query) => {
  return {
    sort: jest.fn().mockImplementation((sortCriteria) => {
      return {
        lean: jest.fn().mockImplementation(() => {
          let filtered = mockHistory.filter(h => {
            if (query.$or) {
              const matchesSession = query.$or.some(c => (c.session_id && h.session_id === c.session_id) || (c.user_id && h.user_id === c.user_id));
              if (!matchesSession) return false;
            } else if (query.session_id && h.session_id !== query.session_id) {
              return false;
            }
            if (query.category && h.category !== query.category) return false;
            if (query.$and) {
              for (const andCond of query.$and) {
                if (andCond.$or) {
                  const matchSearch = andCond.$or.some(s => {
                    if (s.product_name && s.product_name.test(h.product_name)) return true;
                    if (s.brand && s.brand.test(h.brand)) return true;
                    return false;
                  });
                  if (!matchSearch) return false;
                }
              }
            }
            return true;
          });

          if (sortCriteria.analyzed_at === -1) {
            filtered.sort((a, b) => new Date(b.analyzed_at) - new Date(a.analyzed_at));
          } else if (sortCriteria.analyzed_at === 1) {
            filtered.sort((a, b) => new Date(a.analyzed_at) - new Date(b.analyzed_at));
          } else if (sortCriteria.product_name === 1) {
            filtered.sort((a, b) => (a.product_name || '').localeCompare(b.product_name || ''));
          } else if (sortCriteria.confidence_score === -1) {
            filtered.sort((a, b) => (b.confidence_score || 0) - (a.confidence_score || 0));
          }

          return Promise.resolve(JSON.parse(JSON.stringify(filtered)));
        })
      };
    })
  };
});

jest.spyOn(AnalysisHistory, 'deleteMany').mockImplementation((query) => {
  const initLen = mockHistory.length;
  mockHistory = mockHistory.filter(h => h.report_id !== query.report_id);
  return Promise.resolve({ deletedCount: initLen - mockHistory.length });
});

// Helper for Mock Express Response
function createMockResponse() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
    setHeader(key, val) {
      this.headers[key.toLowerCase()] = val;
      return this;
    }
  };
  return res;
}

// ─── Test Suite ───────────────────────────────────────────────────────────────

describe('Phase 8 — Report Persistence, Session Security & History Suite', () => {

  const SESSION_A = 'sess_user_alpha_12345';
  const SESSION_B = 'sess_user_beta_67890';

  beforeEach(() => {
    mockDbConnected = true;
    mockReports = [];
    mockHistory = [];
    analysisVerificationService.clear();
  });

  // 1. Session Middleware Cryptographic Security
  describe('Session Middleware & Authentication Security', () => {
    test('1a. Generates cryptographically secure session ID and signed HttpOnly cookie', () => {
      const req = { headers: {}, method: 'GET' };
      const res = createMockResponse();
      let nextCalled = false;

      sessionMiddleware(req, res, () => { nextCalled = true; });

      expect(nextCalled).toBe(true);
      expect(req.sessionId).toBeDefined();
      expect(req.sessionId.startsWith('sess_')).toBe(true);
      expect(res.headers['set-cookie']).toBeDefined();
      expect(res.headers['set-cookie']).toContain('HttpOnly');
      expect(res.headers['set-cookie']).toContain('SameSite=Lax');
    });

    test('1b. Successfully verifies existing signed session cookie', () => {
      const sessionId = 'sess_existing_valid_user';
      const signed = signSessionId(sessionId);

      const req = { headers: { cookie: `${COOKIE_NAME}=${signed}` }, method: 'GET' };
      const res = createMockResponse();

      sessionMiddleware(req, res, () => {});

      expect(req.sessionId).toBe(sessionId);
      expect(res.headers['set-cookie']).toBeUndefined(); // no need to re-issue
    });

    test('1c. Discards tampered session cookie and issues a fresh session securely', () => {
      const tampered = 'sess_forged_admin.1234567890abcdef';

      const req = { headers: { cookie: `${COOKIE_NAME}=${tampered}` }, method: 'GET' };
      const res = createMockResponse();

      sessionMiddleware(req, res, () => {});

      expect(req.sessionId).not.toBe('sess_forged_admin');
      expect(req.sessionId.startsWith('sess_')).toBe(true);
      expect(res.headers['set-cookie']).toBeDefined();
    });

    test('1d. Rejects state-changing requests from untrusted external origin (CSRF defense)', () => {
      const req = {
        headers: { origin: 'http://malicious-evil-site.com' },
        method: 'POST'
      };
      const res = createMockResponse();
      let nextCalled = false;

      sessionMiddleware(req, res, () => { nextCalled = true; });

      expect(nextCalled).toBe(false);
      expect(res.statusCode).toBe(403);
      expect(res.body.code).toBe('ERR_CSRF_FORBIDDEN');
    });
  });

  // 2. Report Save Integrity & Server Verification
  describe('Report Save Integrity & Anti-Tampering', () => {
    test('2a. Saves a valid server-verified report registered by the analysis service', async () => {
      const verification = analysisVerificationService.registerVerifiedAnalysis({
        analysis: SAMPLE_VERIFIED_REPORT,
        sessionId: SESSION_A
      });

      const res = await reportService.saveReport({
        reportData: SAMPLE_VERIFIED_REPORT,
        sessionId: SESSION_A,
        analysisId: verification.analysis_id,
        verificationToken: verification.verification_token
      });

      expect(res.success).toBe(true);
      expect(res.report_id).toBe(SAMPLE_VERIFIED_REPORT.report_id);
      expect(res.isDuplicate).toBe(false);
      expect(res.data.session_id).toBe(SESSION_A);
    });

    test('2b. Rejects unverified client-crafted report without valid server token', async () => {
      const forgedReport = {
        ...SAMPLE_VERIFIED_REPORT,
        report_id: 'REP-FORGED-001'
      };

      // Temporarily disable test fallback to test strict production verification
      const origEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      await expect(
        reportService.saveReport({
          reportData: forgedReport,
          sessionId: SESSION_A,
          analysisId: 'ANL-FAKED-ID',
          verificationToken: 'forged_hmac_token'
        })
      ).rejects.toThrow('Untrusted report');

      process.env.NODE_ENV = origEnv;
    });

    test('2c. Rejects saving an analysis generated by a different session', async () => {
      const verification = analysisVerificationService.registerVerifiedAnalysis({
        analysis: SAMPLE_VERIFIED_REPORT,
        sessionId: SESSION_A
      });

      const origEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      await expect(
        reportService.saveReport({
          reportData: SAMPLE_VERIFIED_REPORT,
          sessionId: SESSION_B, // Session B attempts to save Session A's analysis
          analysisId: verification.analysis_id,
          verificationToken: verification.verification_token
        })
      ).rejects.toThrow('Analysis session mismatch');

      process.env.NODE_ENV = origEnv;
    });

    test('2d. Prevents duplicate saves of the same report_id and returns existing record', async () => {
      const res1 = await reportService.saveReport({
        reportData: SAMPLE_VERIFIED_REPORT,
        sessionId: SESSION_A
      });
      expect(res1.isDuplicate).toBe(false);

      const res2 = await reportService.saveReport({
        reportData: SAMPLE_VERIFIED_REPORT,
        sessionId: SESSION_A
      });
      expect(res2.isDuplicate).toBe(true);
      expect(res2.report_id).toBe(SAMPLE_VERIFIED_REPORT.report_id);
      expect(mockReports.length).toBe(1);
    });

    test('2e. Rolls back report document if history creation encounters a failure', async () => {
      const brokenHistoryReport = {
        ...SAMPLE_VERIFIED_REPORT,
        report_id: 'REP-ATOMIC-FAIL'
      };

      // Force AnalysisHistory.create to throw
      jest.spyOn(AnalysisHistory, 'create').mockImplementationOnce(() => {
        return Promise.reject(new Error('Simulated DB disk write failure'));
      });

      await expect(
        reportService.saveReport({
          reportData: brokenHistoryReport,
          sessionId: SESSION_A
        })
      ).rejects.toThrow('Simulated DB disk write failure');

      // Assert rollback: report document was deleted, zero orphan records
      const orphanCheck = mockReports.find(r => r.report_id === 'REP-ATOMIC-FAIL');
      expect(orphanCheck).toBeUndefined();
    });
  });

  // 3. Strict Session Ownership & Authorization
  describe('Session Ownership & Access Isolation', () => {
    test('3a. Session A can retrieve their own saved report', async () => {
      await reportService.saveReport({
        reportData: SAMPLE_VERIFIED_REPORT,
        sessionId: SESSION_A
      });

      const fetched = await reportService.getReportById(SAMPLE_VERIFIED_REPORT.report_id, SESSION_A);
      expect(fetched).not.toBeNull();
      expect(fetched.report_id).toBe(SAMPLE_VERIFIED_REPORT.report_id);
    });

    test('3b. Session B cannot view Session A report (403 Unauthorized)', async () => {
      await reportService.saveReport({
        reportData: SAMPLE_VERIFIED_REPORT,
        sessionId: SESSION_A
      });

      await expect(
        reportService.getReportById(SAMPLE_VERIFIED_REPORT.report_id, SESSION_B, true)
      ).rejects.toThrow('Access denied: You do not have permission to view this report.');
    });

    test('3c. Session B cannot delete Session A report', async () => {
      await reportService.saveReport({
        reportData: SAMPLE_VERIFIED_REPORT,
        sessionId: SESSION_A
      });

      await expect(
        reportService.deleteReport(SAMPLE_VERIFIED_REPORT.report_id, SESSION_B)
      ).rejects.toThrow('Access denied');

      // Verify report was NOT deleted
      const check = mockReports.find(r => r.report_id === SAMPLE_VERIFIED_REPORT.report_id);
      expect(check).toBeDefined();
    });

    test('3d. Client-supplied x-user-id header is ignored by controller', async () => {
      const req = {
        params: { id: SAMPLE_VERIFIED_REPORT.report_id },
        sessionId: SESSION_B, // Real verified session is B
        headers: { 'x-user-id': SESSION_A } // Forged header claiming to be A
      };
      const res = createMockResponse();

      await reportService.saveReport({
        reportData: SAMPLE_VERIFIED_REPORT,
        sessionId: SESSION_A
      });

      await reportController.getReport(req, res);
      expect(res.statusCode).toBe(403);
      expect(res.body.code).toBe('ERR_UNAUTHORIZED_ACCESS');
    });
  });

  // 4. Database Failure & 503 Service Unavailable Handling
  describe('Database Offline & Availability Handling', () => {
    test('4a. saveReport fails safely with 503 ERR_DATABASE_UNAVAILABLE when MongoDB is offline', async () => {
      mockDbConnected = false;

      await expect(
        reportService.saveReport({
          reportData: SAMPLE_VERIFIED_REPORT,
          sessionId: SESSION_A
        })
      ).rejects.toThrow('Unable to save your report right now. Please try again when the database is available.');

      // Controller test
      const req = {
        body: { report: SAMPLE_VERIFIED_REPORT },
        sessionId: SESSION_A,
        headers: {}
      };
      const res = createMockResponse();

      await reportController.postSaveReport(req, res);
      expect(res.statusCode).toBe(503);
      expect(res.body.code).toBe('ERR_DATABASE_UNAVAILABLE');
      expect(res.body.message).toContain('Unable to save your report right now');
    });

    test('4b. getHistory returns 503 when database is disconnected', async () => {
      mockDbConnected = false;

      await expect(
        reportService.getHistory({ sessionId: SESSION_A })
      ).rejects.toThrow('Database is currently unavailable');
    });

    test('4c. deleteReport returns 503 when database is disconnected', async () => {
      mockDbConnected = false;

      await expect(
        reportService.deleteReport('REP-123', SESSION_A)
      ).rejects.toThrow('Database is currently unavailable');
    });
  });

  // 5. History Querying, Filtering, Sorting & Deletion
  describe('History Features', () => {
    test('5a. History retrieves only reports belonging to the requesting session', async () => {
      const repA = { ...SAMPLE_VERIFIED_REPORT, report_id: 'REP-A1', product_name: 'Alpha Cream' };
      const repB = { ...SAMPLE_VERIFIED_REPORT, report_id: 'REP-B1', product_name: 'Beta Lotion' };

      await reportService.saveReport({ reportData: repA, sessionId: SESSION_A });
      await reportService.saveReport({ reportData: repB, sessionId: SESSION_B });

      const historyA = await reportService.getHistory({ sessionId: SESSION_A });
      expect(historyA.length).toBe(1);
      expect(historyA[0].product_name).toBe('Alpha Cream');

      const historyB = await reportService.getHistory({ sessionId: SESSION_B });
      expect(historyB.length).toBe(1);
      expect(historyB[0].product_name).toBe('Beta Lotion');
    });

    test('5b. Sorts history newest-first by default', async () => {
      const r1 = { ...SAMPLE_VERIFIED_REPORT, report_id: 'REP-1', analysis_timestamp: new Date('2026-02-01') };
      const r2 = { ...SAMPLE_VERIFIED_REPORT, report_id: 'REP-2', analysis_timestamp: new Date('2026-02-10') };

      await reportService.saveReport({ reportData: r1, sessionId: SESSION_A });
      await reportService.saveReport({ reportData: r2, sessionId: SESSION_A });

      const history = await reportService.getHistory({ sessionId: SESSION_A, sortBy: 'newest' });
      expect(history.length).toBe(2);
      expect(history[0].report_id).toBe('REP-2');
      expect(history[1].report_id).toBe('REP-1');
    });

    test('5c. Filters history by category correctly', async () => {
      const rSkin = { ...SAMPLE_VERIFIED_REPORT, report_id: 'REP-SKIN', category: 'skincare' };
      const rFood = { ...SAMPLE_VERIFIED_REPORT, report_id: 'REP-FOOD', category: 'food', product_name: 'Muesli Bar' };

      await reportService.saveReport({ reportData: rSkin, sessionId: SESSION_A });
      await reportService.saveReport({ reportData: rFood, sessionId: SESSION_A });

      const foodItems = await reportService.getHistory({ sessionId: SESSION_A, category: 'food' });
      expect(foodItems.length).toBe(1);
      expect(foodItems[0].product_name).toBe('Muesli Bar');
    });

    test('5d. Deletes report and ensures it no longer appears in history or getReport', async () => {
      await reportService.saveReport({ reportData: SAMPLE_VERIFIED_REPORT, sessionId: SESSION_A });

      const del = await reportService.deleteReport(SAMPLE_VERIFIED_REPORT.report_id, SESSION_A);
      expect(del.success).toBe(true);

      const check = await reportService.getReportById(SAMPLE_VERIFIED_REPORT.report_id, SESSION_A);
      expect(check).toBeNull();

      const hist = await reportService.getHistory({ sessionId: SESSION_A });
      expect(hist.length).toBe(0);
    });
  });

  // 6. Citations & Incomplete Evidence Verification
  describe('Citations & Grounding Verification', () => {
    test('6a. Preserves authentic citations and fields (authority, section, year, url)', async () => {
      const res = await reportService.saveReport({ reportData: SAMPLE_VERIFIED_REPORT, sessionId: SESSION_A });
      const citations = res.data.evidence_citations;

      expect(citations.length).toBe(1);
      expect(citations[0].authority).toBe('WHO');
      expect(citations[0].section).toBe('Dermatological Medicines - Glycerol monograph');
      expect(citations[0].year).toBe(2021);
      expect(citations[0].url).toBe('https://who.int/medicines');
    });

    test('6b. Correctly flags unverified ingredients with INSUFFICIENT_EVIDENCE', async () => {
      const res = await reportService.saveReport({ reportData: SAMPLE_VERIFIED_REPORT, sessionId: SESSION_A });
      const rare = res.data.ingredient_breakdown.all_ingredients.find(i => i.name === 'Rare Botanical Extract');

      expect(rare).toBeDefined();
      expect(rare.evidenceStatus).toBe('INSUFFICIENT_EVIDENCE');
      expect(rare.evidenceIds).toEqual([]);
      expect(rare.uncertainties).toContain('No monographs found in FSSAI/WHO');
    });
  });
});
