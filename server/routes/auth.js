/**
 * auth.js — Account Authentication Routes for PARAKH
 *
 * Endpoints:
 *   POST /api/v1/auth/signup  — Create account, hash password, set auth cookie
 *   POST /api/v1/auth/signin  — Verify password, set auth cookie
 *   POST /api/v1/auth/logout  — Clear auth cookie and rotate anonymous session
 *   GET  /api/v1/auth/me      — Return current authenticated user (or null)
 */

const express = require('express');
const crypto = require('crypto');
const router = express.Router();

const User = require('../models/User');
const { isDbConnected } = require('../config/db');
const {
  buildAuthCookieHeader,
  clearAuthCookieHeader,
  buildCookieHeader,
  signSessionId,
  generateSessionId
} = require('../middleware/sessionMiddleware');

const COMMON_WEAK_PASSWORDS = new Set([
  'password', 'password1', 'password123', '12345678', '123456789', '1234567890',
  'qwerty12', 'qwerty123', 'abc12345', 'admin123', 'welcome1', 'letmein1',
  'iloveyou1', 'parakh123', '00000000', '11111111', 'aaaaaaaa'
]);

function validateRegistrationPassword(password) {
  if (!password || typeof password !== 'string') {
    return 'Password is required.';
  }
  if (password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must include at least one letter and one number.';
  }
  const lower = password.toLowerCase();
  if (COMMON_WEAK_PASSWORDS.has(lower)) {
    return 'This password is too common. Please choose a more unique password.';
  }
  if (/^(.)\1+$/.test(password)) {
    return 'Password cannot consist of a single repeated character.';
  }
  if (/(?:012345|123456|234567|345678|456789|abcdef|qwerty)/i.test(password) && password.length < 12) {
    return 'Avoid predictable sequences like "123456" or "abcdef" in short passwords.';
  }
  return null;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, key] = storedHash.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function formatUser(user) {
  return {
    user_id: user.user_id,
    name: user.name,
    email: user.email,
    role: user.role || 'USER',
    created_at: user.created_at
  };
}

// POST /api/v1/auth/signup
router.post('/signup', async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({
        error: true,
        code: 'ERR_DATABASE_UNAVAILABLE',
        message: 'Account service is temporarily unavailable. Please try again later.'
      });
    }

    const { name, email, password } = req.body || {};
    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (!cleanName || cleanName.length < 2) {
      return res.status(400).json({ error: true, message: 'Please enter your name (at least 2 characters).' });
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: true, message: 'Please enter a valid email address.' });
    }
    const passwordError = validateRegistrationPassword(password);
    if (passwordError) {
      return res.status(400).json({ error: true, message: passwordError });
    }

    const existing = await User.findOne({ email: cleanEmail }).lean();
    if (existing) {
      return res.status(409).json({ error: true, message: 'An account with this email already exists. Please sign in.' });
    }

    const userId = `usr_${crypto.randomBytes(12).toString('hex')}`;
    const user = await User.create({
      user_id: userId,
      name: cleanName,
      email: cleanEmail,
      password_hash: hashPassword(password),
      role: 'USER',
      is_anonymous: false,
      last_active: new Date()
    });

    res.append('Set-Cookie', buildAuthCookieHeader(user.user_id));

    return res.status(201).json({
      success: true,
      user: formatUser(user)
    });
  } catch (err) {
    console.error('[auth] signup error:', err.message);
    return res.status(500).json({ error: true, message: 'Failed to create account. Please try again.' });
  }
});

// POST /api/v1/auth/signin
router.post('/signin', async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({
        error: true,
        code: 'ERR_DATABASE_UNAVAILABLE',
        message: 'Account service is temporarily unavailable. Please try again later.'
      });
    }

    const { email, password } = req.body || {};
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (!cleanEmail || !password) {
      return res.status(400).json({ error: true, message: 'Email and password are required.' });
    }

    const user = await User.findOne({ email: cleanEmail }).select('+password_hash');
    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: true, message: 'Invalid email or password.' });
    }

    user.last_active = new Date();
    await user.save();

    res.append('Set-Cookie', buildAuthCookieHeader(user.user_id));

    return res.status(200).json({
      success: true,
      user: formatUser(user)
    });
  } catch (err) {
    console.error('[auth] signin error:', err.message);
    return res.status(500).json({ error: true, message: 'Sign in failed. Please try again.' });
  }
});

// POST /api/v1/auth/logout
router.post('/logout', (req, res) => {
  // Clear auth cookie and rotate session cookie so previous account data is isolated
  const freshSession = signSessionId(generateSessionId());
  res.setHeader('Set-Cookie', [
    clearAuthCookieHeader(),
    buildCookieHeader(freshSession)
  ]);
  return res.status(200).json({ success: true });
});

// GET /api/v1/auth/me
router.get('/me', async (req, res) => {
  try {
    if (!req.authUserId || !isDbConnected()) {
      return res.status(200).json({ authenticated: false, user: null });
    }
    const user = await User.findOne({ user_id: req.authUserId }).lean();
    if (!user) {
      return res.status(200).json({ authenticated: false, user: null });
    }
    return res.status(200).json({
      authenticated: true,
      user: formatUser(user)
    });
  } catch (err) {
    console.error('[auth] me error:', err.message);
    return res.status(200).json({ authenticated: false, user: null });
  }
});

module.exports = router;
