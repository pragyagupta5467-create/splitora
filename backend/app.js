const express = require('express');
const cors = require('cors');
const env = require('./config/env');
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const groupRoutes = require('./routes/groupRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const invitationRoutes = require('./routes/invitationRoutes');
const { handleRazorpayWebhook } = require('./controllers/paymentController');
const { notFoundHandler, errorHandler } = require('./middleware/errorMiddleware');

const app = express();

const allowedOrigins = env.clientOrigin
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

function isLocalDevOrigin(origin) {
  return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(origin);
}

app.use(
  cors({
    origin(origin, callback) {
      if (
        !origin ||
        allowedOrigins.includes(origin) ||
        (env.nodeEnv !== 'production' && isLocalDevOrigin(origin))
      ) {
        return callback(null, true);
      }
      return callback(new Error('CORS origin not allowed'));
    },
    credentials: true,
  })
);

// Raw body parser exclusively for cryptographic webhook signature verification
app.post(
  '/payments/webhooks/razorpay',
  express.raw({ type: 'application/json' }),
  handleRazorpayWebhook
);

app.use(express.json());

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'splitora-backend' });
});

app.use('/auth', authRoutes);
app.use('/users', userRoutes);
app.use('/groups', groupRoutes);
app.use('/payments', paymentRoutes);
app.use('/invitations', invitationRoutes);
app.use('/', analyticsRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
