import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { logger } from '../utils/logger';

declare global {
  namespace Express {
    interface Request {
      id?: string;
      startTime?: bigint;
    }
  }
}

export function requestCorrelation(req: Request, res: Response, next: NextFunction) {
  const incomingId = req.headers['x-request-id'];
  const requestId = (typeof incomingId === 'string' && incomingId.trim()) ? incomingId.trim() : crypto.randomUUID();

  req.id = requestId;
  req.startTime = process.hrtime.bigint();
  res.setHeader('X-Request-Id', requestId);

  res.on('finish', () => {
    if (req.startTime) {
      const elapsedNs = process.hrtime.bigint() - req.startTime;
      const durationMs = Number(elapsedNs) / 1_000_000;

      const context = {
        requestId,
        method: req.method,
        url: req.originalUrl || req.url,
        statusCode: res.statusCode,
        durationMs: Math.round(durationMs * 100) / 100,
        organizationId: (req as any).organizationId,
        userId: (req as any).user?.userId,
      };

      if (res.statusCode >= 500) {
        logger.error(`HTTP ${req.method} ${context.url} finished with ${res.statusCode}`, undefined, context);
      } else if (res.statusCode >= 400) {
        logger.warn(`HTTP ${req.method} ${context.url} returned client error ${res.statusCode}`, context);
      } else {
        logger.info(`HTTP ${req.method} ${context.url} completed`, context);
      }
    }
  });

  next();
}
