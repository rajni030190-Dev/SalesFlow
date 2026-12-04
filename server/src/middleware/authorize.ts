import { Response, NextFunction } from 'express';
import { AppError } from './errorHandler';
import { logger } from '../utils/logger';

export function authorize(allowedRoles: string[]) {
  return (req: any, _res: Response, next: NextFunction): void => {
    const user = req.user;
    if (!user) {
      logger.warn('Authorization failed: unauthenticated request', {
        requestId: req.id,
        ip: req.ip,
        method: req.method,
        url: req.originalUrl || req.url,
        code: 'UNAUTHORIZED',
      });
      return next(new AppError('Unauthorized', 401, 'UNAUTHORIZED'));
    }

    if (!allowedRoles.includes(user.role)) {
      logger.warn('Authorization failed: insufficient role permissions', {
        requestId: req.id,
        userId: user.userId,
        organizationId: user.organizationId,
        role: user.role,
        requiredRoles: allowedRoles,
        method: req.method,
        url: req.originalUrl || req.url,
        code: 'FORBIDDEN',
      });
      return next(
        new AppError(
          `Access forbidden: Role '${user.role}' lacks permission for this action`,
          403,
          'FORBIDDEN'
        )
      );
    }

    next();
  };
}
