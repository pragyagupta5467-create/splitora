const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const AppError = require('../utils/appError');

const ACCESS_COOKIE_NAME = 'splitora_token';
const REFRESH_COOKIE_NAME = 'splitora_refresh_token';

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') {
    return cookies;
  }
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

function extractAuthToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[ACCESS_COOKIE_NAME] || null;
}

function extractRefreshToken(req) {
  const cookies = parseCookies(req.headers.cookie);
  return cookies[REFRESH_COOKIE_NAME] || req.body?.refreshToken || null;
}

/**
 * Verifies the short-lived access JWT from Bearer header or HttpOnly cookie.
 */
async function authenticate(req, res, next) {
  try {
    const token = extractAuthToken(req);
    if (!token) {
      return next(new AppError('Authentication required. Please log in.', 401));
    }

    const secret = process.env.JWT_SECRET || env.jwtSecret;
    if (!secret) {
      return next(new AppError('Server JWT configuration is missing', 500));
    }

    let decoded;
    try {
      decoded = jwt.verify(token, secret);
    } catch (err) {
      return next(new AppError('Session expired or invalid. Please sign in again.', 401));
    }

    if (decoded.type && decoded.type !== 'access') {
      return next(new AppError('Invalid token type', 401));
    }

    const user = await User.findById(decoded.sub).select('_id name email preferences upiDetails');
    if (!user) {
      return next(new AppError('Authenticated user no longer exists', 401));
    }

    req.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      preferences: {
        theme: user.preferences?.theme || 'light',
        compactMode: Boolean(user.preferences?.compactMode),
        showPaisePreview: user.preferences?.showPaisePreview !== false,
      },
      upiDetails: {
        upiId: user.upiDetails?.upiId || null,
        preferredApp: user.upiDetails?.preferredApp || 'gpay',
        verificationStatus: user.upiDetails?.verificationStatus || 'NOT_LINKED',
      },
    };

    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  AUTH_COOKIE_NAME: ACCESS_COOKIE_NAME,
  parseCookies,
  extractAuthToken,
  extractRefreshToken,
  authenticate,
};
