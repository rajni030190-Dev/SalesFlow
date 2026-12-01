import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from './authenticate';
import { AppError } from './errorHandler';

export function authorize(allowedRoles: string[]) {
  return (req: any, _res: Response, next: NextFunction): void => {
    const user = req.user;
    if (!user) {
      return next(new AppError('Unauthorized', 401, 'UNAUTHORIZED'));
    }

    if (!allowedRoles.includes(user.role)) {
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
