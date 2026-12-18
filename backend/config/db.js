const mongoose = require('mongoose');
const env = require('./env');

let listenersAttached = false;

async function connectDB(uri = env.mongodbUri) {
  if (!uri) {
    throw new Error('MONGODB_URI is required to connect to MongoDB');
  }

  if (!listenersAttached && process.env.NODE_ENV !== 'test') {
    listenersAttached = true;
    mongoose.connection.on('error', (err) => {
      console.error('[MongoDB] Connection error:', err.message);
    });
    mongoose.connection.on('disconnected', () => {
      console.warn('[MongoDB] Disconnected. Mongoose will attempt to reconnect.');
    });
    mongoose.connection.on('reconnected', () => {
      console.log('[MongoDB] Reconnected successfully');
    });
  }

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000,
    maxPoolSize: 10,
  });
  return mongoose.connection;
}

async function disconnectDB() {
  await mongoose.disconnect();
}

module.exports = { connectDB, disconnectDB };
