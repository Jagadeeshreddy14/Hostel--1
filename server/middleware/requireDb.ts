import type { NextFunction, Request, Response } from 'express';
import { connectMongoDB, isMongoConfigured, isMongoConnected } from '../db/connection.ts';

export async function requireDatabase(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (isMongoConnected()) {
    next();
    return;
  }

  if (!isMongoConfigured()) {
    res.status(503).json({
      error:
        'MongoDB is not configured. Set MONGODB_URI in your backend environment variables to connect the cloud database.',
      code: 'DB_NOT_CONFIGURED',
    });
    return;
  }

  const ok = await connectMongoDB();
  if (!ok) {
    res.status(503).json({
      error: 'Unable to reach MongoDB server. Verify MONGODB_URI and network access.',
      code: 'DB_UNAVAILABLE',
    });
    return;
  }

  next();
}
