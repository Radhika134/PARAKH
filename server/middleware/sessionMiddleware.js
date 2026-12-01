/**
 * sessionMiddleware.js — Server-Managed Session & Origin Protection Middleware
 *
 * Implements:
 *   1. Cryptographically random session ID generation using Node.js crypto.
 *   2. HMAC SHA-256 signed HttpOnly session cookie ('parakh_session').
 *   3. Strict derivation of user identity exclusively from the validated session cookie.
 *   4. Origin validation on state-changing requests (POST, PUT, DELETE) for CSRF defense.
 *   5. Zero external dependencies (uses native Node.js crypto and HTTP headers).
 */

const crypto = require('crypto');

const COOKIE_NAME = 'parakh_session';
const AUTH_COOKIE_NAME = 'parakh_auth';
const IS_PROD = process.env.NODE_ENV === 'production';
const RAW_SECRET = (process.env.SESSION_SECRET || '').trim();

if (IS_PROD && (!RAW_SECRET || RAW_SECRET.length < 32 || RAW_SECRET.includes('replace_with'))) {
  throw new Error('[SECURITY] Strong SESSION_SECRET (>= 32 characters) is required when NODE_ENV=production.');
}

const SESSION_SECRET = RAW_SECRET || 'parakh-session-hmac-salt-key-2026';
const MAX_AGE_SECONDS = 30 * 24 * 60 * 60; // 30 days

/**
 * Parses cookies from HTTP Cookie header string.
 * @param {string|undefined} cookieHeader
 * @returns {Record<string, string>}
 */
function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;

  const pairs = cookieHeader.split(';');
  for (let i = 0; i < pairs.length; i++) {
    const pair = pairs[i].trim();
    if (!pair) continue;
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) continue;
    const key = pair.slice(0, eqIdx).trim();
    const val = pair.slice(eqIdx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

/**
 * Signs a session ID with HMAC-SHA256.
 * Format: `<sessionId>.<hmac>`
 * @param {string} sessionId
 * @returns {string}
 */
function signSessionId(sessionId) {
  const hmac = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(sessionId)
    .digest('hex');
  return `${sessionId}.${hmac}`;
}

/**
 * Validates a signed session cookie value.
 * @param {string} signedValue
 * @returns {string|null} The verified sessionId or null if invalid/tampered
 */
function verifySignedSessionId(signedValue) {
  if (!signedValue || typeof signedValue !== 'string') return null;
  const dotIndex = signedValue.lastIndexOf('.');
  if (dotIndex === -1) return null;

  const sessionId = signedValue.slice(0, dotIndex);
  const providedHmac = signedValue.slice(dotIndex + 1);

  if (!sessionId || !providedHmac) return null;

  const expectedHmac = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(sessionId)
    .digest('hex');

  // Constant-time comparison to prevent timing attacks
  const providedBuf = Buffer.from(providedHmac);
  const expectedBuf = Buffer.from(expectedHmac);

  if (providedBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

  return sessionId;
}

/**
 * Generates a new cryptographically secure session ID.
 * @returns {string}
 */
function generateSessionId() {
  return `sess_${crypto.randomBytes(16).toString('hex')}`;
}

/**
 * Formats a Set-Cookie header string with security flags.
 * @param {string} signedValue
 * @returns {string}
 */
function buildCookieHeader(signedValue, cookieName = COOKIE_NAME, maxAge = MAX_AGE_SECONDS) {
  const isProd = process.env.NODE_ENV === 'production';
  const useCrossOrigin = isProd && (process.env.COOKIE_SAMESITE || '').toLowerCase() === 'none';
  const sameSite = useCrossOrigin ? 'SameSite=None' : 'SameSite=Lax';
  const parts = [
    `${cookieName}=${encodeURIComponent(signedValue)}`,
    'Path=/',
    'HttpOnly',
    sameSite,
    `Max-Age=${maxAge}`
  ];
  if (isProd) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

function buildAuthCookieHeader(userId) {
  return buildCookieHeader(signSessionId(userId), AUTH_COOKIE_NAME, MAX_AGE_SECONDS);
}

function clearAuthCookieHeader() {
  return buildCookieHeader('', AUTH_COOKIE_NAME, 0);
}

/**
 * Express middleware to attach and enforce server-managed sessions.
 */
function sessionMiddleware(req, res, next) {
  const cookies = parseCookies(req.headers.cookie);
  const rawCookie = cookies[COOKIE_NAME];
  let sessionId = verifySignedSessionId(rawCookie);

  // If cookie is missing, expired, or tampered, issue a fresh session
  if (!sessionId) {
    sessionId = generateSessionId();
    const signed = signSessionId(sessionId);
    res.setHeader('Set-Cookie', buildCookieHeader(signed));
  }

  // Check authenticated user cookie if present
  const rawAuthCookie = cookies[AUTH_COOKIE_NAME];
  const authUserId = rawAuthCookie ? verifySignedSessionId(rawAuthCookie) : null;

  // Attach verified session ID and account ID to request
  req.sessionId = sessionId;
  req.authUserId = authUserId || null;
  req.ownerId = req.authUserId || req.sessionId;

  // Origin / CSRF check on state-changing methods if Origin header is sent
  const origin = req.headers.origin;
  if (origin && ['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method)) {
    const allowed = ['http://localhost:5173', 'http://127.0.0.1:5173', `http://localhost:${process.env.PORT || 5001}`];
    if (process.env.VERCEL_URL) {
      const vercelOrigin = `https://${process.env.VERCEL_URL.trim()}`;
      if (!allowed.includes(vercelOrigin)) allowed.push(vercelOrigin);
    }
    // In production, allowed can be extended via env
    if (process.env.CLIENT_URL) {
      process.env.CLIENT_URL.split(',').map(u => u.trim()).filter(Boolean).forEach(u => {
        if (!allowed.includes(u)) allowed.push(u);
      });
    }

    // If origin is not allowed, reject state-changing request
    if (!allowed.includes(origin)) {
      return res.status(403).json({
        error: true,
        code: 'ERR_CSRF_FORBIDDEN',
        message: 'Cross-origin request blocked.',
        suggestion: 'Requests must originate from the verified application frontend.'
      });
    }
  }

  next();
}

module.exports = {
  sessionMiddleware,
  signSessionId,
  verifySignedSessionId,
  generateSessionId,
  buildCookieHeader,
  buildAuthCookieHeader,
  clearAuthCookieHeader,
  COOKIE_NAME,
  AUTH_COOKIE_NAME
};
