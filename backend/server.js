const app = require('./app');
const env = require('./config/env');
const { connectDB } = require('./config/db');

async function startServer() {
  if (!env.jwtSecret) {
    console.error('FATAL: JWT_SECRET environment variable is required.');
    process.exit(1);
  }

  try {
    await connectDB();
    console.log('Connected to MongoDB');

    app.listen(env.port, () => {
      console.log(`Splitora backend listening on http://localhost:${env.port}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
}

startServer();

