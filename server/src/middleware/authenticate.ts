import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, TokenPayload } from '../utils/jwt';
import { AppError } from './errorHandler';
import { prisma } from '../config/db';
import { logger } from '../utils/logger';

export interface AuthenticatedRequest extends Request {
  user: TokenPayload;
  organizationId: string;
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      logger.warn('Authentication failed: missing Bearer token', {
        requestId: req.id,
        ip: req.ip,
        method: req.method,
        url: req.originalUrl || req.url,
        code: 'UNAUTHORIZED',
      });
      throw new AppError('Authentication required. Missing Bearer token.', 401, 'UNAUTHORIZED');
    }

    const token = authHeader.split(' ')[1];
    let payload: TokenPayload;

    try {
      payload = verifyAccessToken(token);
    } catch (err: any) {
      const code = err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN';
      logger.warn('Authentication failed: token verification error', {
        requestId: req.id,
        ip: req.ip,
        method: req.method,
        url: req.originalUrl || req.url,
        code,
      });
      if (err.name === 'TokenExpiredError') {
        throw new AppError('Access token has expired', 401, 'TOKEN_EXPIRED');
      }
      throw new AppError('Invalid access token', 401, 'INVALID_TOKEN');
    }

    // Verify user and organization are still active in database
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        isActive: true,
        role: true,
        organizationId: true,
        teamId: true,
        organization: { select: { isActive: true } },
      },
    });

    if (!user || !user.isActive) {
      logger.warn('Authentication failed: inactive or missing user', {
        requestId: req.id,
        userId: payload.userId,
        ip: req.ip,
        method: req.method,
        url: req.originalUrl || req.url,
        code: 'USER_INACTIVE',
      });
      throw new AppError('User account is inactive or not found', 401, 'USER_INACTIVE');
    }

    if (!user.organization?.isActive) {
      logger.warn('Authentication failed: inactive organization', {
        requestId: req.id,
        userId: user.id,
        organizationId: user.organizationId,
        ip: req.ip,
        method: req.method,
        url: req.originalUrl || req.url,
        code: 'ORGANIZATION_INACTIVE',
      });
      throw new AppError('Organization workspace is inactive', 403, 'ORGANIZATION_INACTIVE');
    }

    (req as AuthenticatedRequest).user = {
      userId: user.id,
      email: payload.email,
      role: user.role,
      organizationId: user.organizationId,
      teamId: user.teamId,
    };
    (req as AuthenticatedRequest).organizationId = user.organizationId;

    next();
  } catch (error) {
    next(error);
  }
}
