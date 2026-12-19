const mongoose = require('mongoose');
const env = require('./env');

let listenersAttached = false;
let pendingConnection = null;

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

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!pendingConnection) {
    pendingConnection = mongoose
      .connect(uri, {
        serverSelectionTimeoutMS: 10000,
        socketTimeoutMS: 45000,
        maxPoolSize: 10,
      })
      .then(() => mongoose.connection)
      .finally(() => {
        pendingConnection = null;
      });
  }

  return pendingConnection;
}

async function ensureDbConnection(uri = env.mongodbUri) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }
  return connectDB(uri);
}

async function disconnectDB() {
  pendingConnection = null;
  await mongoose.disconnect();
}

module.exports = { connectDB, ensureDbConnection, disconnectDB };
