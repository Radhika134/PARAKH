# PARAKH — Security & Privacy Specification

**Stack:** MERN (MongoDB, Express, React, Node.js)
**Last Updated:** Phase 8 Audit — November 2026

---

## 1. Secrets & API Key Management

1. **Zero Client Secret Exposure:** All credentials (Gemini API key, MongoDB URI, session HMAC secret) are loaded exclusively from server-side environment variables using `dotenv`. They are never exposed in client code, frontend bundles, or committed to version control.
2. **Environment Variable Isolation:** Managed via `server/.env`:

```ini
GEMINI_API_KEY=AIzaSyD...
MONGO_URI=mongodb://localhost:27017/parakh_db
SESSION_SECRET=<cryptographically-strong-random-secret>
PORT=5001
NODE_ENV=development
```

3. **`.env` in `.gitignore`:** The `.env` file must never be committed. A `.env.example` file documents required variables without real values.
4. **API Key Never Printed:** The analysis service never logs or returns the `GEMINI_API_KEY`. Verification tokens are HMAC-signed server-side and never expose the secret key.

---

## 2. Session Management (Phase 8 — Implemented)

PARAKH uses a **server-managed, HMAC-SHA256 signed, anonymous session** approach. There is no user registration or login.

### 2.1 Session Cookie Mechanism

| Property | Value |
|----------|-------|
| Cookie name | `parakh_session` |
| Format | `<session_id>.<hmac_sha256>` |
| Signing | HMAC-SHA256 keyed with `SESSION_SECRET` |
| Verification | `crypto.timingSafeEqual` (constant-time, prevents timing attacks) |
| Session ID generation | `crypto.randomBytes(16).toString('hex')` → prefixed `sess_<32-hex-chars>` |
| Cookie flags | `HttpOnly`, `SameSite=Lax`, `Path=/` |
| Secure flag | Added only in `NODE_ENV=production` (requires HTTPS) |
| Max age | 30 days |
| Tampered/missing cookie | A fresh session is issued automatically |

**Implementation:** `server/middleware/sessionMiddleware.js`

### 2.2 Session Identity Enforcement

- `req.sessionId` is set **exclusively** from the validated server-side cookie — never from client-supplied headers (`x-user-id`), request body, or query parameters.
- All report ownership operations (save, fetch, delete) derive ownership from `req.sessionId` only.
- MongoDB `Report` and `AnalysisHistory` documents store `session_id` (indexed). Ownership checks compare `report.session_id === req.sessionId`.

### 2.3 CSRF Origin Protection

On all state-changing HTTP methods (`POST`, `PUT`, `DELETE`, `PATCH`), if an `Origin` header is present, the middleware validates it against an allowlist:
- `http://localhost:5173`
- `http://127.0.0.1:5173`
- `http://localhost:5001`
- `process.env.CLIENT_URL` (for production deployment)

Requests from unlisted origins are rejected with **403 ERR_CSRF_FORBIDDEN**.

### 2.4 Known Limitations

| Limitation | Status |
|------------|--------|
| Sessions are **anonymous** — no user accounts or passwords | By design (college-level scope) |
| Session cookie does **not persist across server restarts** without a persistent session store | Acceptable: session regenerates transparently; existing reports remain in MongoDB owned by the old session ID |
| Old reports saved before Phase 8 may lack `session_id` | Those records are skipped by ownership checks (safe — cannot be accessed by any new session) |

---

## 3. Analysis Verification Service (Phase 8 — Implemented)

**Implementation:** `server/services/ai/analysisVerificationService.js`

PARAKH prevents clients from saving fabricated or tampered reports by using a server-side verification service:

1. When the AI analysis completes, `registerVerifiedAnalysis()` issues a unique `analysis_id` (e.g., `ANL-<timestamp>-<random>`) and an HMAC-signed `verification_token`.
2. These are returned to the frontend alongside the analysis response.
3. When saving a report (`POST /api/v1/reports`), the client must supply the original `analysis_id` and `verification_token`.
4. The server calls `verifyReportForSave()`, which:
   - Looks up the in-memory registry for the `analysis_id`.
   - Recomputes and compares the HMAC token using `timingSafeEqual`.
   - Rejects unverified or tampered data with **403 ERR_UNVERIFIED_REPORT**.
5. Only verified analysis payloads from the current server session are accepted.

**Test mode:** `NODE_ENV=test` bypasses token checking so unit tests can mock data freely.

---

## 4. Database Availability & Error Handling

- All database operations check `db.isDbConnected()` before proceeding.
- If MongoDB is unavailable, the API returns **503 ERR_DATABASE_UNAVAILABLE** with a user-friendly message.
- There is **no silent in-memory fallback** — a 503 response is returned honestly, so the user knows the report was not persisted.
- **Atomic rollback:** If `AnalysisHistory.create` fails after `Report.create` succeeds, the report is rolled back via `Report.deleteOne` to prevent orphan records.

---

## 5. Report Ownership & Cross-Session Security

- Users can only view, fetch, or delete reports belonging to their own session.
- Attempting to access another session's report returns **403 ERR_UNAUTHORIZED_ACCESS**.
- Cross-session security is verified in the Phase 8 live integration test (steps 7 & 8), which confirm that a rogue/different session receives 403 when trying to read or delete Session A's report.
- Deduplication uses `analysis_id` (server-issued) as a stable key — a client cannot trigger duplicate saves by replaying the same request.

---

## 6. Image Data Privacy & Transient Cleanup

1. **EXIF Metadata Stripping:** Sharp preprocessing removes EXIF data (GPS, camera metadata) during image quality enhancement.
2. **Transient Storage:** Uploaded images are processed in memory or temporary paths; they are not permanently stored on the server.
3. **No PII Retained:** Product labels do not typically contain PII; no user identity is linked to uploads.
4. **Thumbnails:** Only small label thumbnails (< 200 KB) may be referenced in reports via `image_url` for history display.

---

## 7. User Privacy & Non-Medical Boundaries

1. **Anonymous Usage:** Users do not provide names, emails, or passwords. Sessions are entirely anonymous.
2. **Non-Medical Boundary:** The Gemini system prompt explicitly prohibits medical diagnoses, prescriptions, or absolute safety claims.
3. **Analysis Quality Indicator:** The confidence metric is labelled as *"Analysis Completeness"* — a measure of OCR quality, evidence retrieval coverage, and label structure — not a measure of product safety or medical certainty.
4. **Mandatory Disclaimer:** Every report and ingredient view includes:
   > *"PARAKH provides informational product intelligence based on available public guidelines (FSSAI, WHO, FDA, PubMed). It is not a medical diagnosis or treatment system."*

---

## 8. CORS Configuration

CORS is configured in `server/index.js` via the `cors` npm package:

```js
app.use(cors({
  origin: ['http://localhost:5173', 'http://127.0.0.1:5173'],
  credentials: true,  // Required for HttpOnly cookie forwarding
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
```

Frontend Axios is configured with `withCredentials: true` to include session cookies in all API calls.

---

## 9. Frontend Security

1. **No hardcoded secrets:** React frontend contains no API keys or secrets.
2. **Citation URL validation:** Report page validates all citation URLs with `/^https?:\/\//i` before rendering as links — prevents `javascript:` injection.
3. **XSS mitigation:** React's default JSX escaping handles user-originated content. No `dangerouslySetInnerHTML` is used for analysis data.
4. **`withCredentials: true`:** Axios instance is configured to send session cookies with every request, enabling session continuity through Vite's dev proxy.
