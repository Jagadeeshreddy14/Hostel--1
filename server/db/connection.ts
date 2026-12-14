import mongoose, { type ClientSession } from 'mongoose';

let connectionPromise: Promise<typeof mongoose> | null = null;

export function getMongoUri(): string {
  return (process.env.MONGODB_URI ?? '').trim();
}

export function isMongoConfigured(): boolean {
  return getMongoUri().length > 0;
}

export function isMongoConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export async function connectMongoDB(): Promise<boolean> {
  const uri = getMongoUri();
  if (!uri) {
    return false;
  }

  if (mongoose.connection.readyState === 1) {
    return true;
  }

  if (!connectionPromise) {
    mongoose.set('strictQuery', true);
    connectionPromise = mongoose.connect(uri, {
      serverSelectionTimeoutMS: 8000,
      maxPoolSize: 20,
    });
  }

  try {
    await connectionPromise;
    return true;
  } catch (error) {
    connectionPromise = null;
    console.error('[MongoDB] Connection failed:', error instanceof Error ? error.message : 'Unknown error');
    return false;
  }
}

/**
 * Executes critical financial and bed allocation operations inside a MongoDB transaction
 * when connected to a replica set / Atlas cluster. Falls back gracefully if standalone mongod
 * does not support multi-document transactions.
 */
export async function runInTransaction<T>(
  work: (session: ClientSession | null) => Promise<T>
): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let result: T | undefined;
    try {
      await session.withTransaction(async () => {
        result = await work(session);
      });
      return result as T;
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      if (
        msg.includes('Transaction numbers are only allowed on a replica set member') ||
        msg.includes('does not support transactions')
      ) {
        return await work(null);
      }
      throw error;
    }
  } finally {
    await session.endSession();
  }
}
