const app = require('./app');
const env = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const { startRecurringScheduler, stopRecurringScheduler } = require('./services/recurringExpenseService');

async function startServer() {
  if (!env.jwtSecret) {
    console.error('FATAL: JWT_SECRET environment variable is required.');
    process.exit(1);
  }

  if (env.nodeEnv === 'production') {
    if (!process.env.MONGODB_URI || /localhost|127\.0\.0\.1/i.test(process.env.MONGODB_URI)) {
      console.error('FATAL: Production requires a valid external MONGODB_URI (e.g. MongoDB Atlas).');
      process.exit(1);
    }
    if (!process.env.CLIENT_ORIGIN) {
      console.error('FATAL: Production requires CLIENT_ORIGIN set to your deployed Vercel URL.');
      process.exit(1);
    }
    if (!process.env.JWT_REFRESH_SECRET) {
      console.warn('[Config] JWT_REFRESH_SECRET is not set; falling back to JWT_SECRET.');
    }
  }

  try {
    await connectDB();
    console.log('Connected to MongoDB');

    if (env.nodeEnv !== 'test') {
      startRecurringScheduler(60000);
    }

    const server = app.listen(env.port, () => {
      console.log(`Splitora backend listening on port ${env.port} (${env.nodeEnv})`);
    });

    async function shutdown(signal) {
      console.log(`[Server] Received ${signal}. Shutting down gracefully...`);
      stopRecurringScheduler();
      server.close(async () => {
        await disconnectDB();
        process.exit(0);
      });
    }

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
}

startServer();
