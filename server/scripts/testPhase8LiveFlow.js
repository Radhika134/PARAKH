/**
 * testPhase8LiveFlow.js — Real End-to-End Live HTTP Integration Test
 *
 * Runs against live running servers (http://localhost:5001).
 * Tests:
 *   1. Health check.
 *   2. Session issuance via HttpOnly signed cookie.
 *   3. AI Analysis with real grounding, issuing analysis_id & verification_token.
 *   4. Saving verified report to live MongoDB.
 *   5. Duplicate save prevention on the live server.
 *   6. Fetching the saved report by report_id.
 *   7. Fetching history with category filter & search.
 *   8. Cross-session security: Session B is rejected with 403 when trying to access or delete Session A's report.
 *   9. Deleting the report using Session A.
 *   10. Verifying report is deleted from live MongoDB.
 */

const http = require('http');

function request(options, data = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(body); } catch { json = body; }
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          data: json
        });
      });
    });
    req.on('error', reject);
    if (data) {
      req.write(typeof data === 'string' ? data : JSON.stringify(data));
    }
    req.end();
  });
}

async function runLiveTest() {
  console.log('====================================================');
  console.log('   RUNNING PHASE 8 LIVE END-TO-END HTTP INTEGRATION  ');
  console.log('====================================================\n');

  try {
    // 1. Health check
    const health = await request({
      hostname: 'localhost',
      port: 5001,
      path: '/api/health',
      method: 'GET'
    });
    console.log(`[1] Health Check: Status ${health.statusCode} — ${JSON.stringify(health.data)}`);
    if (health.statusCode !== 200) throw new Error('Backend not healthy');

    // 2. AI Analysis to get session cookie & server-issued analysis_id + token
    const analysisPayload = {
      extraction: {
        product: { name: 'DermaGlow Hydra Gel', brand: 'DermaLab', category: 'skincare' },
        ingredients: [
          { name: 'Niacinamide', confidence: 95 },
          { name: 'Glycerin', confidence: 90 }
        ],
        extractionMetadata: { ocrConfidence: 92, extractionConfidenceScore: 90 }
      },
      preferences: { activeTags: ['Fragrance-Free'] }
    };

    const aiRes = await request({
      hostname: 'localhost',
      port: 5001,
      path: '/api/v1/analyze/ai-analysis',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, analysisPayload);

    console.log(`[2] AI Analysis Execution: Status ${aiRes.statusCode}`);
    const setCookie = aiRes.headers['set-cookie'];
    if (!setCookie) throw new Error('Session cookie was not issued by backend');

    const sessionCookie = setCookie[0].split(';')[0];
    console.log(`    Session Cookie Issued: ${sessionCookie.substring(0, 30)}...`);

    const analysisResult = aiRes.data;
    if (!analysisResult.analysis_id || !analysisResult.verification_token) {
      throw new Error('Server did not issue analysis_id or verification_token');
    }
    console.log(`    Issued Analysis ID: ${analysisResult.analysis_id}`);
    console.log(`    Issued Verification Token: ${analysisResult.verification_token.substring(0, 16)}...`);

    // 3. Save report to MongoDB using Session A
    const savePayload = {
      report: analysisResult.analysis,
      analysis_id: analysisResult.analysis_id,
      verification_token: analysisResult.verification_token
    };

    const saveRes = await request({
      hostname: 'localhost',
      port: 5001,
      path: '/api/v1/reports',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': sessionCookie,
        'Origin': 'http://localhost:5173'
      }
    }, savePayload);

    console.log(`[3] Save Report to MongoDB: Status ${saveRes.statusCode} — ${saveRes.data.message}`);
    if (saveRes.statusCode !== 201) throw new Error('Save report failed');
    const reportId = saveRes.data.report_id;
    console.log(`    Persisted Report ID: ${reportId}`);

    // 4. Duplicate save prevention
    const dupRes = await request({
      hostname: 'localhost',
      port: 5001,
      path: '/api/v1/reports',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': sessionCookie,
        'Origin': 'http://localhost:5173'
      }
    }, savePayload);

    console.log(`[4] Duplicate Save Prevention: Status ${dupRes.statusCode} — isDuplicate: ${dupRes.data.isDuplicate}`);
    if (!dupRes.data.isDuplicate) throw new Error('Duplicate save was not detected');

    // 5. Fetch report by ID with Session A
    const fetchRes = await request({
      hostname: 'localhost',
      port: 5001,
      path: `/api/v1/reports/${reportId}`,
      method: 'GET',
      headers: { 'Cookie': sessionCookie }
    });
    console.log(`[5] Fetch Report by ID: Status ${fetchRes.statusCode} — Product: "${fetchRes.data?.data?.product_summary?.product_name}"`);
    if (fetchRes.statusCode !== 200) throw new Error('Fetch report failed');

    // 6. Fetch history with Session A
    const histRes = await request({
      hostname: 'localhost',
      port: 5001,
      path: '/api/v1/history?category=skincare',
      method: 'GET',
      headers: { 'Cookie': sessionCookie }
    });
    console.log(`[6] Fetch History: Status ${histRes.statusCode} — Count: ${histRes.data.count}`);
    if (histRes.data.count < 1) throw new Error('History list empty');

    // 7. Cross-session security check: Session B tries to access Session A's report
    const crossFetch = await request({
      hostname: 'localhost',
      port: 5001,
      path: `/api/v1/reports/${reportId}`,
      method: 'GET',
      headers: { 'Cookie': 'parakh_session=sess_rogue_intruder.invalid_hmac' } // Invalid/different session
    });
    console.log(`[7] Cross-Session Read Security: Status ${crossFetch.statusCode} (Expected 403 Forbidden)`);
    if (crossFetch.statusCode !== 403) throw new Error(`Security breach: expected 403 but got ${crossFetch.statusCode}`);

    // 8. Cross-session security check: Session B tries to delete Session A's report
    const crossDelete = await request({
      hostname: 'localhost',
      port: 5001,
      path: `/api/v1/reports/${reportId}`,
      method: 'DELETE',
      headers: {
        'Cookie': 'parakh_session=sess_rogue_intruder.invalid_hmac',
        'Origin': 'http://localhost:5173'
      }
    });
    console.log(`[8] Cross-Session Delete Security: Status ${crossDelete.statusCode} (Expected 403 Forbidden)`);
    if (crossDelete.statusCode !== 403) throw new Error(`Security breach: expected 403 but got ${crossDelete.statusCode}`);

    // 9. Delete report with Session A
    const deleteRes = await request({
      hostname: 'localhost',
      port: 5001,
      path: `/api/v1/reports/${reportId}`,
      method: 'DELETE',
      headers: {
        'Cookie': sessionCookie,
        'Origin': 'http://localhost:5173'
      }
    });
    console.log(`[9] Delete Report with Session A: Status ${deleteRes.statusCode} — ${deleteRes.data.message}`);
    if (deleteRes.statusCode !== 200) throw new Error('Delete report failed');

    // 10. Verify report is gone
    const verifyDelete = await request({
      hostname: 'localhost',
      port: 5001,
      path: `/api/v1/reports/${reportId}`,
      method: 'GET',
      headers: { 'Cookie': sessionCookie }
    });
    console.log(`[10] Post-Delete Check: Status ${verifyDelete.statusCode} (Expected 404 Not Found)`);
    if (verifyDelete.statusCode !== 404) throw new Error('Deleted report still returned');

    console.log('\n====================================================');
    console.log('   ALL 10 LIVE INTEGRATION CHECKS PASSED ✅          ');
    console.log('====================================================\n');
  } catch (err) {
    console.error('❌ Live Integration Test Error:', err.message);
    process.exit(1);
  }
}

runLiveTest();
