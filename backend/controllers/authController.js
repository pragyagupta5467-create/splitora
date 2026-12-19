const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const env = require('../config/env');
const AppError = require('../utils/appError');
const invitationService = require('../services/invitationService');
const {
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  extractRefreshToken,
} = require('../middleware/authMiddleware');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function getAccessSecret() {
  return process.env.JWT_SECRET || env.jwtSecret;
}

function getRefreshSecret() {
  return process.env.JWT_REFRESH_SECRET || env.jwtRefreshSecret || getAccessSecret();
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function formatAuthUser(user) {
  return {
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
}

function signAccessToken(user) {
  const secret = getAccessSecret();
  if (!secret) {
    throw new AppError('Server JWT configuration is missing', 500);
  }
  return jwt.sign(
    {
      sub: user._id.toString(),
      email: user.email,
      name: user.name,
      type: 'access',
    },
    secret,
    { expiresIn: env.jwtAccessExpiresIn }
  );
}

function signRefreshToken(user, jti) {
  const secret = getRefreshSecret();
  if (!secret) {
    throw new AppError('Server JWT configuration is missing', 500);
  }
  return jwt.sign(
    {
      sub: user._id.toString(),
      jti,
      type: 'refresh',
    },
    secret,
    { expiresIn: env.jwtRefreshExpiresIn }
  );
}

function isHttpsRequest(req) {
  const forwardedProto = String(req?.headers?.['x-forwarded-proto'] || '').toLowerCase();
  return (
    Boolean(req?.secure) ||
    forwardedProto.split(',').some((part) => part.trim() === 'https') ||
    env.nodeEnv === 'production' ||
    process.env.VERCEL === '1'
  );
}

function buildCookieOptions(req, { maxAgeMs } = {}) {
  const useCrossSiteSecure = isHttpsRequest(req);
  const options = {
    httpOnly: true,
    sameSite: useCrossSiteSecure ? 'none' : 'lax',
    secure: useCrossSiteSecure,
    path: '/',
  };
  if (typeof maxAgeMs === 'number') {
    options.maxAge = maxAgeMs;
  }
  return options;
}

async function issueSessionTokens(req, res, user, { persistent = true } = {}) {
  const accessToken = signAccessToken(user);
  const jti = crypto.randomBytes(16).toString('hex');
  const refreshToken = signRefreshToken(user, jti);
  const expiresAt = new Date(Date.now() + SEVEN_DAYS_MS);

  await RefreshToken.create({
    user: user._id,
    tokenHash: hashToken(refreshToken),
    persistent: Boolean(persistent),
    expiresAt,
  });

  res.cookie(
    ACCESS_COOKIE_NAME,
    accessToken,
    buildCookieOptions(req, { maxAgeMs: FIFTEEN_MINUTES_MS })
  );
  res.cookie(
    REFRESH_COOKIE_NAME,
    refreshToken,
    buildCookieOptions(req, persistent ? { maxAgeMs: SEVEN_DAYS_MS } : {})
  );

  return { accessToken, refreshToken };
}

function clearAuthCookies(req, res) {
  res.clearCookie(ACCESS_COOKIE_NAME, buildCookieOptions(req));
  res.clearCookie(REFRESH_COOKIE_NAME, buildCookieOptions(req));
}

/**
 * Registers a new user with validated fields, bcrypt hashing, and access/refresh cookies.
 */
async function register(req, res, next) {
  try {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const { name, email, password, inviteToken } = req.body || {};

    const trimmedName = typeof name === 'string' ? name.trim() : '';
    if (trimmedName.length < 2 || trimmedName.length > 80) {
      return next(new AppError('Full name must be between 2 and 80 characters', 400));
    }

    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!EMAIL_REGEX.test(normalizedEmail)) {
      return next(new AppError('Please provide a valid email address', 400));
    }

    if (typeof password !== 'string' || password.length < 8) {
      return next(new AppError('Password must be at least 8 characters long', 400));
    }
    if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      return next(
        new AppError('Password must contain at least one letter and one number', 400)
      );
    }

    const existing = await User.findOne({ email: normalizedEmail }).select('_id');
    if (existing) {
      return next(new AppError('This account already exists. Please sign in.', 409));
    }

    if (inviteToken) {
      await invitationService.assertAcceptableInvitation(inviteToken, normalizedEmail);
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const created = await User.create({
      name: trimmedName,
      email: normalizedEmail,
      password: hashedPassword,
    });

    let acceptedGroup = null;
    if (inviteToken) {
      const accepted = await invitationService.acceptInvitation(
        inviteToken,
        created._id.toString()
      );
      acceptedGroup = accepted.group;
    }

    const { accessToken } = await issueSessionTokens(req, res, created, { persistent: true });

    return res.status(201).json({
      token: accessToken,
      accessToken,
      user: formatAuthUser(created),
      acceptedGroup,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * Authenticates a registered user by email and password and issues access + refresh tokens.
 */
async function login(req, res, next) {
  try {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const { email, password, rememberMe = true } = req.body || {};

    if (!email || typeof email !== 'string' || !password || typeof password !== 'string') {
      return next(new AppError('Email and password are required', 400));
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(normalizedEmail)) {
      return next(new AppError('Please provide a valid email address', 400));
    }

    const user = await User.findOne({ email: normalizedEmail }).select('+password');
    if (!user) {
      return next(new AppError('No account found with this email address', 401));
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return next(new AppError('Incorrect password. Please try again.', 401));
    }

    const { accessToken } = await issueSessionTokens(req, res, user, {
      persistent: Boolean(rememberMe),
    });

    return res.json({
      token: accessToken,
      accessToken,
      user: formatAuthUser(user),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * Exchanges a valid HttpOnly refresh token cookie for a fresh short-lived access token
 * and rotates the refresh token in MongoDB.
 */
async function refresh(req, res, next) {
  try {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const rawRefresh = extractRefreshToken(req);
    if (!rawRefresh) {
      return next(new AppError('Refresh token missing. Please sign in again.', 401));
    }

    let decoded;
    try {
      decoded = jwt.verify(rawRefresh, getRefreshSecret());
    } catch {
      clearAuthCookies(req, res);
      return next(new AppError('Session expired. Please sign in again.', 401));
    }

    if (decoded.type !== 'refresh') {
      clearAuthCookies(req, res);
      return next(new AppError('Invalid refresh token', 401));
    }

    const tokenRecord = await RefreshToken.findOneAndUpdate(
      {
        tokenHash: hashToken(rawRefresh),
        revoked: false,
        expiresAt: { $gt: new Date() },
      },
      { $set: { revoked: true } },
      { new: false }
    );

    if (!tokenRecord) {
      clearAuthCookies(req, res);
      return next(new AppError('Refresh session is no longer valid. Please sign in again.', 401));
    }

    const user = await User.findById(decoded.sub);
    if (!user) {
      clearAuthCookies(req, res);
      return next(new AppError('Authenticated user no longer exists', 401));
    }

    const { accessToken } = await issueSessionTokens(req, res, user, {
      persistent: tokenRecord.persistent,
    });

    return res.json({
      token: accessToken,
      accessToken,
      user: formatAuthUser(user),
    });
  } catch (err) {
    return next(err);
  }
}

async function getCurrentUser(req, res) {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.json({ user: req.user });
}

async function logout(req, res, next) {
  try {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const rawRefresh = extractRefreshToken(req);
    if (rawRefresh) {
      await RefreshToken.updateOne(
        { tokenHash: hashToken(rawRefresh) },
        { $set: { revoked: true } }
      );
    }
    clearAuthCookies(req, res);
    res.json({ message: 'Signed out successfully' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  register,
  login,
  refresh,
  getCurrentUser,
  logout,
};
