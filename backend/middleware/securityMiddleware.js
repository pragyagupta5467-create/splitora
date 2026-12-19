const AppError = require('../utils/appError');

function isPlainObject(val) {
  return val !== null && typeof val === 'object' && !Array.isArray(val) && !(val instanceof Date);
}

function sanitizeObjectInPlace(target, depth = 0) {
  if (!target || typeof target !== 'object' || depth > 8) return target;
  if (Array.isArray(target)) {
    for (const item of target) {
      sanitizeObjectInPlace(item, depth + 1);
    }
    return target;
  }

  for (const key of Object.keys(target)) {
    if (key.startsWith('$') || key === '__proto__' || key === 'constructor' || key === 'prototype') {
      delete target[key];
      continue;
    }
    if (isPlainObject(target[key]) || Array.isArray(target[key])) {
      sanitizeObjectInPlace(target[key], depth + 1);
    }
  }
  return target;
}

/**
 * Sets baseline HTTP security headers without altering API contracts.
 */
function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
}

/**
 * Strips MongoDB $-operator keys and prototype pollution keys from request inputs.
 */
function sanitizeInputs(req, res, next) {
  if (req.body && typeof req.body === 'object') {
    sanitizeObjectInPlace(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    sanitizeObjectInPlace(req.query);
  }
  next();
}

/**
 * Lightweight fixed-window rate limiter keyed by client IP.
 * Disabled in `NODE_ENV=test` so automated test suites run without artificial throttling.
 */
function createRateLimiter({ windowMs = 60000, max = 30, message = 'Too many requests' } = {}) {
  const buckets = new Map();

  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of buckets.entries()) {
      if (now >= entry.resetAt) {
        buckets.delete(key);
      }
    }
  }, windowMs);
  if (typeof cleanupTimer.unref === 'function') {
    cleanupTimer.unref();
  }

  return function rateLimiter(req, res, next) {
    if (process.env.NODE_ENV === 'test') {
      return next();
    }

    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    const existing = buckets.get(key);

    if (!existing || now >= existing.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    existing.count += 1;
    if (existing.count > max) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return next(new AppError(message, 429));
    }

    return next();
  };
}

module.exports = {
  securityHeaders,
  sanitizeInputs,
  createRateLimiter,
};

