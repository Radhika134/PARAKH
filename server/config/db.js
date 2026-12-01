const mongoose = require('mongoose');

let isConnected = false;
let connectPromise = null;
let listenersBound = false;

function bindConnectionListeners() {
  if (listenersBound) return;
  listenersBound = true;
  mongoose.connection.on('disconnected', () => {
    isConnected = false;
  });
  mongoose.connection.on('error', () => {
    isConnected = false;
  });
}

/**
 * connectDB
 * Connects to MongoDB using process.env.MONGO_URI.
 * Reuses active connections and in-flight connection promises across
 * serverless invocations while recovering cleanly after transient failures.
 */
const connectDB = async () => {
  bindConnectionListeners();

  if (mongoose.connection.readyState === 1) {
    isConnected = true;
    return mongoose.connection;
  }

  if (connectPromise) {
    return connectPromise;
  }

  isConnected = false;
  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/parakh_db';

  connectPromise = mongoose
    .connect(mongoUri, {
      serverSelectionTimeoutMS: 10000, // 10 second timeout for reliable cold-start connection
      family: 4,
    })
    .then((conn) => {
      isConnected = true;
      console.log(`[MongoDB] Connected successfully to host: ${conn.connection.host} / database: ${conn.connection.name}`);
      return conn.connection;
    })
    .catch((error) => {
      isConnected = false;
      console.warn(`[MongoDB Warning] Database connection failed: ${error.message}`);
      console.warn('[MongoDB Warning] Operating in degraded mode — Database persistence APIs will return offline status.');
      return null;
    })
    .finally(() => {
      connectPromise = null;
    });

  return connectPromise;
};

/**
 * isDbConnected
 * Returns current database connection status.
 */
const isDbConnected = () => {
  return (isConnected || mongoose.connection.readyState === 1) && mongoose.connection.readyState === 1;
};

module.exports = connectDB;
module.exports.isDbConnected = isDbConnected;
