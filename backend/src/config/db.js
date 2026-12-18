const fs = require('fs');
const os = require('os');
const path = require('path');
const mongoose = require('mongoose');
const { MONGO_URI, NODE_ENV } = require('./env');

let cached = global.mongoose;
if (!cached) {
  cached = global.mongoose = { conn: null, promise: null, memoryServer: null };
}

const isLocalhostUri = (uri) => /^mongodb:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(uri);

const stopMemoryServer = async () => {
  if (!cached.memoryServer) return;
  const instance = cached.memoryServer;
  cached.memoryServer = null;
  await instance.stop().catch(() => {});
};

// Stop the embedded dev MongoDB when the process exits or mongoose disconnects
// (e.g. after running CLI scripts like seeder.js).
const registerShutdownHooks = () => {
  if (global.__hsDbHooksRegistered) return;
  global.__hsDbHooksRegistered = true;

  mongoose.connection.on('disconnected', () => {
    stopMemoryServer();
  });

  for (const signal of ['SIGINT', 'SIGTERM', 'SIGUSR2']) {
    process.once(signal, async () => {
      await mongoose.disconnect().catch(() => {});
      await stopMemoryServer();
      process.exit(0);
    });
  }
};

const startDevMemoryMongo = async () => {
  const { MongoMemoryServer } = require('mongodb-memory-server');
  const dbPath = path.join(os.tmpdir(), 'healthsphere-dev-mongo');
  fs.mkdirSync(dbPath, { recursive: true });

  try {
    cached.memoryServer = await MongoMemoryServer.create({
      instance: {
        port: 27017,
        dbName: 'healthsphere',
        dbPath,
        storageEngine: 'wiredTiger',
      },
    });
  } catch {
    // Fall back to an ephemeral instance if port 27017 or the persistent dir is locked.
    cached.memoryServer = await MongoMemoryServer.create({
      instance: { dbName: 'healthsphere' },
    });
  }

  registerShutdownHooks();
  return cached.memoryServer.getUri('healthsphere');
};

const connectDB = async () => {
  if (NODE_ENV === 'test') {
    return mongoose.connection;
  }

  if (cached.conn && mongoose.connection.readyState >= 1) {
    return cached.conn;
  }

  if (!cached.promise) {
    const canFallbackToMemory = NODE_ENV === 'development' && isLocalhostUri(MONGO_URI);
    const opts = {
      bufferCommands: false,
      serverSelectionTimeoutMS: canFallbackToMemory ? 3000 : 10000,
    };

    cached.promise = mongoose
      .connect(MONGO_URI, opts)
      .then((mongooseInstance) => {
        console.log(`✅ MongoDB Connected: ${mongooseInstance.connection.host}`);
        return mongooseInstance;
      })
      .catch(async (err) => {
        if (!canFallbackToMemory) throw err;

        let fallbackUri;
        try {
          fallbackUri = await startDevMemoryMongo();
        } catch {
          throw err;
        }

        console.warn(
          '⚠️  Local MongoDB not running on localhost:27017 — started embedded dev MongoDB via mongodb-memory-server.'
        );
        const mongooseInstance = await mongoose.connect(fallbackUri, { bufferCommands: false });
        console.log(`✅ MongoDB Connected (dev embedded): ${mongooseInstance.connection.host}`);
        return mongooseInstance;
      });
  }

  try {
    cached.conn = await cached.promise;
    return cached.conn;
  } catch (error) {
    cached.promise = null;
    console.error(`❌ MongoDB Connection Error: ${error.message}`);
    if (NODE_ENV !== 'test' && !process.env.VERCEL) {
      process.exit(1);
    }
    throw error;
  }
};

module.exports = connectDB;
