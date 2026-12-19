const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const env = require('./config/env');
const { ensureDbConnection } = require('./config/db');
const AppError = require('./utils/appError');
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const groupRoutes = require('./routes/groupRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const invitationRoutes = require('./routes/invitationRoutes');
const recurringRoutes = require('./routes/recurringRoutes');
const { handleRazorpayWebhook } = require('./controllers/paymentController');
const { securityHeaders, sanitizeInputs } = require('./middleware/securityMiddleware');
const { notFoundHandler, errorHandler } = require('./middleware/errorMiddleware');

const app = express();

app.disable('x-powered-by');
app.use(securityHeaders);

// Trust reverse proxy headers (Render, Railway, Vercel, Nginx) for HTTPS cookies
app.set('trust proxy', 1);

function normalizeOrigin(origin) {
  return String(origin || '')
    .trim()
    .replace(/\/+$/, '');
}

const allowedOriginEntries = env.clientOrigin
  .split(',')
  .map(normalizeOrigin)
  .filter(Boolean);

function wildcardToRegex(pattern) {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]+');
  return new RegExp(`^${escaped}$`, 'i');
}

function isLocalDevOrigin(origin) {
  return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(origin);
}

function isVercelOrigin(origin) {
  return /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin);
}

function isOriginAllowed(origin) {
  const normalized = normalizeOrigin(origin);
  if (!normalized) return true;

  for (const entry of allowedOriginEntries) {
    if (entry.includes('*')) {
      if (wildcardToRegex(entry).test(normalized)) {
        return true;
      }
    } else if (entry === normalized) {
      return true;
    }
  }

  if (process.env.ALLOW_LOCAL_ORIGIN !== 'false' && isLocalDevOrigin(normalized)) {
    return true;
  }

  if (process.env.STRICT_CORS !== 'true' && isVercelOrigin(normalized)) {
    return true;
  }

  return false;
}

const corsOptions = {
  origin(origin, callback) {
    if (!origin || isOriginAllowed(origin)) {
      return callback(null, true);
    }
    if (env.nodeEnv !== 'test') {
      console.warn(`[CORS] Blocked request from origin: ${origin}`);
    }
    return callback(new AppError(`CORS origin not allowed: ${origin}`, 403));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  optionsSuccessStatus: 204,
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

// Raw body parser exclusively for cryptographic webhook signature verification
app.post(
  '/payments/webhooks/razorpay',
  express.raw({ type: 'application/json' }),
  handleRazorpayWebhook
);
app.post(
  '/api/payments/webhooks/razorpay',
  express.raw({ type: 'application/json' }),
  handleRazorpayWebhook
);

app.use(express.json({ limit: '100kb' }));
app.use(sanitizeInputs);

async function healthHandler(req, res) {
  if (process.env.NODE_ENV !== 'test' && mongoose.connection.readyState !== 1) {
    await ensureDbConnection().catch(() => {});
  }
  res.json({
    status: 'ok',
    service: 'splitora-backend',
    dbConnected: mongoose.connection.readyState === 1,
  });
}

app.get('/health', healthHandler);
app.get('/api/health', healthHandler);

// Ensure MongoDB is connected on cold-start/serverless requests or after transient drops
app.use(async (req, res, next) => {
  if (process.env.NODE_ENV === 'test' || mongoose.connection.readyState === 1) {
    return next();
  }
  try {
    await ensureDbConnection();
    return next();
  } catch (err) {
    console.error('[MongoDB] Connection unavailable during request:', err.message);
    return next(
      new AppError(
        'Database connection unavailable. Please verify MongoDB connectivity and try again.',
        503
      )
    );
  }
});

const apiRouter = express.Router();
apiRouter.use('/auth', authRoutes);
apiRouter.use('/users', userRoutes);
apiRouter.use('/groups', groupRoutes);
apiRouter.use('/payments', paymentRoutes);
apiRouter.use('/invitations', invitationRoutes);
apiRouter.use('/recurring-expenses', recurringRoutes);
apiRouter.use('/', analyticsRoutes);

// Mount at both `/` (direct backend URL / Vite rewritten `/api`) and `/api` (unstripped proxy URLs)
app.use('/api', apiRouter);
app.use('/', apiRouter);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
